package com.appcore.licensing;

import com.android.keyattestation.verifier.*;
import com.google.common.collect.ImmutableList;
import com.google.common.util.concurrent.Futures;
import com.google.gson.*;
import com.google.protobuf.ByteString;
import java.io.ByteArrayInputStream;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.cert.*;
import java.security.interfaces.ECPublicKey;
import java.time.Instant;
import java.util.*;
import java.util.function.Supplier;

/** Production policy is fail-closed. Certificate parsing/path validation is Google's
 * official Android Key Attestation Verifier v0.4, not custom ASN.1 code. */
public final class AttestationVerifier {
    public static final String PACKAGE="com.cashtracker.app";
    public static final String APP_ID="1:316863421809:android:606949df6ce237754f2ad0";
    public static final String SIGNER="ac23771d589349972ed73c37fe3793c5c22b57484d5d1dfbf3c18ab963827349";
    private static final byte[] SIGNER_BYTES=HexFormat.of().parseHex(SIGNER);
    @FunctionalInterface public interface Decoder { JsonObject decode(String token) throws Exception; }
    private final Supplier<Set<String>> revoked;
    private final Decoder decoder;
    public AttestationVerifier(Supplier<Set<String>> revoked, Decoder decoder){this.revoked=revoked;this.decoder=decoder;}
    public static final class Rejected extends Exception { Rejected(String msg){super(msg);} }
    private static void require(boolean condition,String code)throws Rejected{if(!condition)throw new Rejected(code);}
    private static String string(JsonObject j,String k)throws Rejected{
        JsonElement e=j.get(k);require(e!=null&&e.isJsonPrimitive()&&e.getAsJsonPrimitive().isString(),"invalid_"+k);return e.getAsString();
    }
    private static long longValue(JsonObject j,String k)throws Rejected{
        JsonElement e=j.get(k);require(e!=null&&e.isJsonPrimitive(),"invalid_"+k);
        try{String v=e.getAsString();require(v.matches("[0-9]{1,19}"),"invalid_"+k);return Long.parseLong(v);}
        catch(NumberFormatException err){throw new Rejected("invalid_"+k);}
    }
    private static JsonObject object(JsonObject j,String k)throws Rejected{
        JsonElement e=j.get(k);require(e!=null&&e.isJsonObject(),"invalid_"+k);return e.getAsJsonObject();
    }
    private static byte[] base64(String data,int max)throws Rejected{
        require(!data.isEmpty()&&data.length()<=max&&data.matches("[A-Za-z0-9_-]+"),"invalid_encoding");
        try{return Base64.getUrlDecoder().decode(data);}catch(IllegalArgumentException e){throw new Rejected("invalid_encoding");}
    }
    static byte[] hash(byte[] data)throws Exception{return MessageDigest.getInstance("SHA-256").digest(data);}
    static String requestHash(String challenge,String deviceId)throws Exception{
        return Base64.getUrlEncoder().withoutPadding().encodeToString(hash((challenge+":"+deviceId).getBytes(StandardCharsets.UTF_8)));
    }
    private static List<X509Certificate> chain(JsonObject evidence,String field)throws Exception{
        JsonElement raw=evidence.get(field);require(raw!=null&&raw.isJsonArray(),"invalid_chain");
        JsonArray array=raw.getAsJsonArray();require(array.size()>=2&&array.size()<=8,"invalid_chain");
        CertificateFactory factory=CertificateFactory.getInstance("X.509");List<X509Certificate> chain=new ArrayList<>();
        for(JsonElement item:array){
            require(item.isJsonPrimitive()&&item.getAsJsonPrimitive().isString(),"invalid_chain");
            byte[] der=base64(item.getAsString(),16384);
            ByteArrayInputStream in=new ByteArrayInputStream(der);
            X509Certificate cert;
            try{cert=(X509Certificate)factory.generateCertificate(in);}catch(CertificateException e){throw new Rejected("invalid_certificate");}
            require(in.available()==0&&Arrays.equals(der,cert.getEncoded()),"invalid_certificate");
            chain.add(cert);
        }
        return chain;
    }
    static boolean exactApplication(AttestationApplicationId a,long version,boolean fresh){
        if(a==null||a.getPackages().size()!=1||a.getSignatures().size()!=1)return false;
        AttestationPackageInfo p=a.getPackages().iterator().next();
        return PACKAGE.equals(p.getName())&&p.getVersion().signum()>0
            &&(!fresh||p.getVersion().equals(BigInteger.valueOf(version)))
            &&a.getSignatures().contains(ByteString.copyFrom(SIGNER_BYTES));
    }
    private static VerificationResult.Success verifyChain(List<X509Certificate> chain,Set<String> revoked,long version,byte[] expectedChallenge,boolean fresh)throws Exception{
        var additional=new AttributeConstraint.STRICT<Boolean>("exact_app_identity",true,
            description -> exactApplication(description.getSoftwareEnforced().getAttestationApplicationId(),version,fresh));
        var constraints=new ConstraintConfig(false,AttestationApplicationIdConstraint.STRICT.INSTANCE,
            null, null, null, ImmutableList.of(additional,SecurityLevelConstraint.MATCHES_CERTIFICATE.INSTANCE));
        var expected=new AttestationApplicationId(Set.of(new AttestationPackageInfo(PACKAGE,BigInteger.valueOf(fresh?version:1))),Set.of(ByteString.copyFrom(SIGNER_BYTES)));
        var verifier=new Verifier(GoogleTrustAnchors.INSTANCE,()->revoked,Instant::now,expected,constraints);
        // Persistent key can predate a renewal; the fresh chain must bind to the
        // exact current challenge and SHA-256 of the persistent SPKI.
        ChallengeChecker checker=challenge -> Futures.immediateFuture(expectedChallenge!=null?
            MessageDigest.isEqual(challenge.toByteArray(),expectedChallenge):challenge.size()==32);
        VerificationResult result=verifier.verify(chain,checker);
        require(result instanceof VerificationResult.Success,"attestation_rejected");
        var good=(VerificationResult.Success)result;
        require(good.getSecurityLevel()==SecurityLevel.TRUSTED_ENVIRONMENT||good.getSecurityLevel()==SecurityLevel.STRONG_BOX,"hardware_required");
        require(good.getVerifiedBootState()==VerifiedBootState.VERIFIED&&good.getDeviceLocked(),"boot_untrusted");
        require(good.getPublicKey() instanceof ECPublicKey&&((ECPublicKey)good.getPublicKey()).getParams().getCurve().getField().getFieldSize()==256,"invalid_device_key");
        return good;
    }
    static void verifyP1363(PublicKey key,byte[] signature,byte[] message)throws Exception{
        require(signature.length==64,"invalid_key_proof");
        Signature verifier=Signature.getInstance("SHA256withECDSAinP1363Format");
        verifier.initVerify(key);verifier.update(message);require(verifier.verify(signature),"invalid_key_proof");
    }
    /** Google decode response is trusted only after transport authentication;
     * sideload is allowed to be UNRECOGNIZED_VERSION, but device integrity is mandatory. */
    static void verifyVerdict(JsonObject answer,String expectedHash,long version,long now)throws Exception{
        JsonObject root=object(answer,"tokenPayloadExternal");
        JsonObject req=object(root,"requestDetails");
        require(PACKAGE.equals(string(req,"requestPackageName"))&&expectedHash.equals(string(req,"requestHash")),"integrity_request_mismatch");
        long timestamp=longValue(req,"timestampMillis");
        require(timestamp>=now-120000&&timestamp<=now+5000,"integrity_stale");
        JsonObject device=object(root,"deviceIntegrity");
        JsonElement verdict=device.get("deviceRecognitionVerdict");
        require(verdict!=null&&verdict.isJsonArray(),"device_untrusted");
        Set<String> values=new HashSet<>();for(JsonElement e:verdict.getAsJsonArray())if(e.isJsonPrimitive()&&e.getAsJsonPrimitive().isString())values.add(e.getAsString());
        require(values.contains("MEETS_DEVICE_INTEGRITY")&&!values.contains("MEETS_VIRTUAL_INTEGRITY"),"device_untrusted");
        JsonObject app=object(root,"appIntegrity");
        String recognition=string(app,"appRecognitionVerdict");
        require(recognition.equals("PLAY_RECOGNIZED")||recognition.equals("UNRECOGNIZED_VERSION"),"app_integrity_unevaluated");
        // When Google recognizes the release its declared signer and version must match too.
        // For sideload, exact app ID and signer/version are enforced by official key attestation.
        if(recognition.equals("PLAY_RECOGNIZED")){
            require(PACKAGE.equals(string(app,"packageName"))&&longValue(app,"versionCode")==version,"play_app_mismatch");
            JsonElement certs=app.get("certificateSha256Digest");
            require(certs!=null&&certs.isJsonArray()&&certs.getAsJsonArray().size()==1,"play_signer_mismatch");
            require(MessageDigest.isEqual(base64(certs.getAsJsonArray().get(0).getAsString(),128),SIGNER_BYTES),"play_signer_mismatch");
        }
    }
    public JsonObject verify(JsonObject request)throws Exception{
        require("cashtracker".equals(string(request,"app"))&&APP_ID.equals(string(request,"appId")),"wrong_app");
        String uid=string(request,"uid"),challenge=string(request,"challenge");long version=longValue(request,"version");
        require(uid.matches("[A-Za-z0-9_-]{1,128}")&&version>=1&&version<=2100000000,"invalid_identity");
        String prefix="appcore-licensing-v1:cashtracker:"+uid+":"+version+":";
        require(challenge.startsWith(prefix)&&challenge.substring(prefix.length()).matches("[A-Za-z0-9_-]{32}"),"invalid_challenge");
        byte[] spki=base64(string(request,"publicKey"),2048);
        String deviceId=HexFormat.of().formatHex(hash(spki));
        JsonObject evidence=object(request,"attestation");
        String integrityToken=string(evidence,"integrityToken");
        require(integrityToken.length()<=32768&&!integrityToken.isBlank(),"integrity_required");
        Set<String> revokedSerials=Objects.requireNonNull(revoked.get());
        var persistent=verifyChain(chain(evidence,"persistentChain"),revokedSerials,version,null,false);
        require(MessageDigest.isEqual(persistent.getPublicKey().getEncoded(),spki),"persistent_key_mismatch");
        byte[] bound=(challenge+":"+deviceId).getBytes(StandardCharsets.UTF_8);
        var fresh=verifyChain(chain(evidence,"freshChain"),revokedSerials,version,hash(bound),true);
        require(!MessageDigest.isEqual(fresh.getPublicKey().getEncoded(),spki),"fresh_key_required");
        verifyP1363(fresh.getPublicKey(),base64(string(evidence,"freshSignature"),256),bound);
        verifyVerdict(decoder.decode(integrityToken),requestHash(challenge,deviceId),version,System.currentTimeMillis());
        JsonObject out=new JsonObject();out.addProperty("verified",true);out.addProperty("challenge",challenge);out.addProperty("deviceId",deviceId);
        out.addProperty("appId",APP_ID);out.addProperty("version",version);out.addProperty("hardwareBacked",true);
        out.addProperty("deviceLocked",true);out.addProperty("verifiedBoot",true);out.addProperty("deviceIntegrity",true);
        return out;
    }
}
