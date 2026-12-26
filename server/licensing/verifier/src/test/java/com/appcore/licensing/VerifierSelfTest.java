package com.appcore.licensing;
import com.android.keyattestation.verifier.*;
import com.google.gson.*;
import com.google.protobuf.ByteString;
import java.math.BigInteger;
import java.security.*;
import java.security.cert.*;
import java.security.spec.ECGenParameterSpec;
import java.time.Instant;
import java.util.*;

public final class VerifierSelfTest {
    private static int count=0;
    private static final long NOW=1720000000000L;
    private static final String HASH="test-request-hash";
    static void pass(boolean condition,String label){if(!condition)throw new AssertionError(label);System.out.println("PASS "+(++count)+" "+label);}
    @FunctionalInterface interface Run {void run()throws Exception;}
    static void reject(Run run,String label)throws Exception{boolean rejected=false;try{run.run();}catch(AttestationVerifier.Rejected|IllegalArgumentException e){rejected=true;}pass(rejected,label);}
    static JsonObject verdict(String recognition,String[] values,long timestamp,String hash){
        JsonObject root=new JsonObject(),request=new JsonObject(),device=new JsonObject(),app=new JsonObject(),result=new JsonObject();
        request.addProperty("requestPackageName",AttestationVerifier.PACKAGE);request.addProperty("requestHash",hash);request.addProperty("timestampMillis",Long.toString(timestamp));
        JsonArray labels=new JsonArray();for(String v:values)labels.add(v);device.add("deviceRecognitionVerdict",labels);
        app.addProperty("appRecognitionVerdict",recognition);app.addProperty("packageName",AttestationVerifier.PACKAGE);app.addProperty("versionCode","10");
        JsonArray signer=new JsonArray();signer.add(Base64.getUrlEncoder().withoutPadding().encodeToString(HexFormat.of().parseHex(AttestationVerifier.SIGNER)));app.add("certificateSha256Digest",signer);
        root.add("requestDetails",request);root.add("deviceIntegrity",device);root.add("appIntegrity",app);result.add("tokenPayloadExternal",root);return result;
    }
    public static void main(String[] args)throws Exception{
        String[] valid={"MEETS_DEVICE_INTEGRITY"};
        AttestationVerifier.verifyVerdict(verdict("UNRECOGNIZED_VERSION",valid,NOW,HASH),HASH,10,NOW);pass(true,"sideload integrity accepted with hardware certificate checks separately required");
        AttestationVerifier.verifyVerdict(verdict("PLAY_RECOGNIZED",valid,NOW,HASH),HASH,10,NOW);pass(true,"Play-recognized expected signer and version");
        reject(()->AttestationVerifier.verifyVerdict(verdict("UNRECOGNIZED_VERSION",new String[]{"MEETS_BASIC_INTEGRITY"},NOW,HASH),HASH,10,NOW),"basic integrity rejected");
        reject(()->AttestationVerifier.verifyVerdict(verdict("UNRECOGNIZED_VERSION",new String[]{"MEETS_DEVICE_INTEGRITY","MEETS_VIRTUAL_INTEGRITY"},NOW,HASH),HASH,10,NOW),"virtual integrity rejected");
        reject(()->AttestationVerifier.verifyVerdict(verdict("UNEVALUATED",valid,NOW,HASH),HASH,10,NOW),"unevaluated app rejected");
        reject(()->AttestationVerifier.verifyVerdict(verdict("UNRECOGNIZED_VERSION",valid,NOW-120001,HASH),HASH,10,NOW),"stale integrity rejected");
        reject(()->AttestationVerifier.verifyVerdict(verdict("UNRECOGNIZED_VERSION",valid,NOW+5001,HASH),HASH,10,NOW),"future integrity rejected");
        reject(()->AttestationVerifier.verifyVerdict(verdict("UNRECOGNIZED_VERSION",valid,NOW,"wrong"),HASH,10,NOW),"request hash mismatch");
        reject(()->AttestationVerifier.verifyVerdict(verdict("PLAY_RECOGNIZED",valid,NOW,HASH),HASH,11,NOW),"wrong Play version");
        var bad=verdict("PLAY_RECOGNIZED",valid,NOW,HASH);bad.getAsJsonObject("tokenPayloadExternal").getAsJsonObject("appIntegrity").getAsJsonArray("certificateSha256Digest").set(0,new JsonPrimitive("AAAA"));
        reject(()->AttestationVerifier.verifyVerdict(bad,HASH,10,NOW),"wrong Play signer");
        var sign=ByteString.copyFrom(HexFormat.of().parseHex(AttestationVerifier.SIGNER));
        var app=new AttestationApplicationId(Set.of(new AttestationPackageInfo(AttestationVerifier.PACKAGE,BigInteger.TEN)),Set.of(sign));
        pass(AttestationVerifier.exactApplication(app,10,true),"exact attested app");
        pass(!AttestationVerifier.exactApplication(app,9,true),"fresh version must be exact, not merely minimum");
        var appended=new AttestationApplicationId(app.getPackages(),Set.of(sign,ByteString.copyFromUtf8("wrong")));
        pass(!AttestationVerifier.exactApplication(appended,10,true),"additional signer rejected");
        pass(!AttestationVerifier.exactApplication(new AttestationApplicationId(Set.of(new AttestationPackageInfo("other.app",BigInteger.TEN)),Set.of(sign)),10,true),"wrong attested package");
        Set<String> revoked=GoogleApis.parseRevocations(JsonParser.parseString("{\"entries\":{\"00AB\":{\"status\":\"SUSPENDED\"},\"cd\":{\"status\":\"REVOKED\"}}}").getAsJsonObject());
        pass(revoked.equals(Set.of("ab","cd")),"both suspended and revoked serials denied");
        reject(()->GoogleApis.parseRevocations(new JsonObject()),"missing revocation list denied");
        var gen=KeyPairGenerator.getInstance("EC");gen.initialize(new ECGenParameterSpec("secp256r1"));var key=gen.generateKeyPair();
        var sig=Signature.getInstance("SHA256withECDSAinP1363Format");byte[] bound="challenge:device".getBytes();sig.initSign(key.getPrivate());sig.update(bound);byte[] proof=sig.sign();
        AttestationVerifier.verifyP1363(key.getPublic(),proof,bound);pass(true,"fresh hardware proof crypto format");
        reject(()->AttestationVerifier.verifyP1363(key.getPublic(),proof,"changed".getBytes()),"fresh proof tampering");
        // Public Apache-2.0 fixture from Google's official v0.4 repo. Historical
        // verification date is test-only; production always uses the real clock.
        try(var in=VerifierSelfTest.class.getResourceAsStream("/google-tee-rkp.pem")){
            if(in==null)throw new AssertionError("fixture missing");
            List<X509Certificate> chain=new ArrayList<>();
            for(var cert:CertificateFactory.getInstance("X.509").generateCertificates(in))chain.add((X509Certificate)cert);
            Instant at=chain.stream().map(c->c.getNotBefore().toInstant()).max(Comparator.naturalOrder()).orElseThrow().plusSeconds(60);
            var v=new Verifier(GoogleTrustAnchors.INSTANCE,Set::of,()->at);
            var result=v.verify(chain);
            pass(result instanceof VerificationResult.Success,"official verifier validates Google hardware fixture");
            Set<String> revokedLeaf=Set.of(chain.get(0).getSerialNumber().toString(16));
            var rejected=new Verifier(GoogleTrustAnchors.INSTANCE,()->revokedLeaf,()->at).verify(chain);
            pass(!(rejected instanceof VerificationResult.Success),"official verifier rejects revoked leaf");
        }
        System.out.println("Total="+count);
    }
}
