package com.appcore.licensing;
import com.google.gson.*;
import com.sun.net.httpserver.*;
import java.io.*;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.Executors;

/** Private Cloud Run service. IAM no-unauthenticated plus independent service secret. */
public final class VerifierServer {
    public static void main(String[] args)throws Exception{
        String secret=System.getenv("APPCORE_INTERNAL_SECRET");
        if(secret==null||!secret.matches("[A-Za-z0-9_-]{43,128}"))throw new IllegalStateException("internal_auth_unconfigured");
        if(!"true".equals(System.getenv("ATTESTATION_ENABLED")))throw new IllegalStateException("attestation_disabled");
        int port=Integer.parseInt(System.getenv().getOrDefault("PORT","8080"));
        HttpServer server=HttpServer.create(new InetSocketAddress("0.0.0.0",port),16);
        AttestationVerifier verifier=new AttestationVerifier(GoogleApis::revocations,GoogleApis::decodeIntegrity);
        server.createContext("/verify",ex->{
            try{
                String provided=ex.getRequestHeaders().getFirst("X-AppCore-Internal");
                if(provided==null||!MessageDigest.isEqual(secret.getBytes(StandardCharsets.UTF_8),provided.getBytes(StandardCharsets.UTF_8))){reply(ex,403,"{\"error\":\"internal_auth_required\"}");return;}
                if(!"POST".equals(ex.getRequestMethod())||!"/verify".equals(ex.getRequestURI().getRawPath())){reply(ex,404,"{\"error\":\"not_found\"}");return;}
                byte[] body=ex.getRequestBody().readNBytes(65537);
                if(body.length>65536){reply(ex,413,"{\"error\":\"body_too_large\"}");return;}
                JsonObject request=JsonParser.parseString(new String(body,StandardCharsets.UTF_8)).getAsJsonObject();
                reply(ex,200,verifier.verify(request).toString());
            }catch(AttestationVerifier.Rejected|JsonParseException|IllegalArgumentException e){reply(ex,403,"{\"error\":\"device_untrusted\"}");}
            catch(Exception e){reply(ex,503,"{\"error\":\"verification_unavailable\"}");}
            finally{ex.close();}
        });
        server.setExecutor(Executors.newFixedThreadPool(8));server.start();
    }
    private static void reply(HttpExchange ex,int status,String json)throws IOException{
        byte[] bytes=json.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type","application/json");ex.getResponseHeaders().set("Cache-Control","no-store");
        ex.sendResponseHeaders(status,bytes.length);ex.getResponseBody().write(bytes);
    }
}
