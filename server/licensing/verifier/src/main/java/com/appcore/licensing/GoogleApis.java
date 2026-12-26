package com.appcore.licensing;

import com.google.gson.*;
import java.io.*;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;

/** Only fixed Google APIs; no arbitrary endpoint or user-controlled credentials. */
final class GoogleApis {
    private static final HttpClient HTTP=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
    private static volatile Set<String> revocations=null;
    private static volatile long fetchedAt=0;
    private static JsonObject json(HttpRequest req,int limit)throws Exception{
        var res=HTTP.send(req,HttpResponse.BodyHandlers.ofInputStream());
        try(InputStream in=res.body()){
            if(res.statusCode()!=200)throw new IOException("google_upstream_"+res.statusCode());
            byte[] bytes=in.readNBytes(limit+1);if(bytes.length>limit)throw new IOException("upstream_too_large");
            return JsonParser.parseString(new String(bytes,StandardCharsets.UTF_8)).getAsJsonObject();
        }
    }
    static Set<String> parseRevocations(JsonObject j){
        JsonElement e=j.get("entries");if(e==null||!e.isJsonObject())throw new IllegalArgumentException("invalid_revocations");
        Set<String> out=new HashSet<>();
        for(var entry:e.getAsJsonObject().entrySet()){
            if(!entry.getKey().matches("[a-fA-F0-9]{1,128}")||!entry.getValue().isJsonObject())throw new IllegalArgumentException("invalid_revocations");
            String status=entry.getValue().getAsJsonObject().get("status").getAsString();
            // Google list contains REVOKED and SUSPENDED. Deny every listed serial,
            // including future status labels instead of silently ignoring them.
            if(status.isBlank())throw new IllegalArgumentException("invalid_revocations");
            out.add(entry.getKey().toLowerCase(Locale.ROOT).replaceFirst("^0+(?!$)",""));
        }
        return Set.copyOf(out);
    }
    static synchronized Set<String> revocations(){
        long now=System.currentTimeMillis();if(revocations!=null&&now>=fetchedAt&&now-fetchedAt<300000)return revocations;
        try{
            JsonObject j=json(HttpRequest.newBuilder(URI.create("https://android.googleapis.com/attestation/status")).timeout(Duration.ofSeconds(10)).GET().build(),8*1024*1024);
            revocations=parseRevocations(j);fetchedAt=now;return revocations;
        }catch(Exception e){throw new IllegalStateException("revocation_unavailable");} // Never use stale data after error.
    }
    static JsonObject decodeIntegrity(String token)throws Exception{
        // Cloud Run workload identity; no service account key in this service.
        String metadata="http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fplayintegrity";
        JsonObject credentials=json(HttpRequest.newBuilder(URI.create(metadata)).header("Metadata-Flavor","Google").timeout(Duration.ofSeconds(5)).GET().build(),16384);
        String access=credentials.get("access_token").getAsString();
        if(access.isBlank())throw new IOException("integrity_auth_unavailable");
        JsonObject body=new JsonObject();body.addProperty("integrityToken",token);
        return json(HttpRequest.newBuilder(URI.create("https://playintegrity.googleapis.com/v1/com.cashtracker.app:decodeIntegrityToken"))
            .header("Authorization","Bearer "+access).header("Content-Type","application/json").timeout(Duration.ofSeconds(15))
            .POST(HttpRequest.BodyPublishers.ofString(body.toString())).build(),262144);
    }
}
