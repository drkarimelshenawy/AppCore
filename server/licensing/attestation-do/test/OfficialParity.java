// Test-only differential oracle using the original Google v0.4 JVM library.
// Historical times and public fixture identities are NEVER production inputs.
import com.android.keyattestation.verifier.*;
import com.google.common.collect.ImmutableList;
import com.google.common.util.concurrent.Futures;
import com.google.protobuf.ByteString;
import java.math.BigInteger;
import java.nio.file.*;
import java.security.cert.*;
import java.time.Instant;
import java.util.*;
class OfficialParity {
 static int checks=0;
 static void expect(boolean want, VerificationResult result, String name){
  if((result instanceof VerificationResult.Success)!=want)throw new AssertionError(name+": "+result);
  System.out.println("PASS "+(++checks)+" "+name);
 }
 public static void main(String[] args)throws Exception{
  var factory=CertificateFactory.getInstance("X.509");
  var signer=ByteString.copyFrom(HexFormat.of().parseHex("103938ee4537e59e8ee792f654504fb8346fc6b346d0bbc4415fc339fcfc8ec1"));
  var exactId=new AttestationApplicationId(Set.of(new AttestationPackageInfo("com.google.android.attestation",BigInteger.ZERO)),Set.of(signer));
  var constraints=new ConstraintConfig(false,AttestationApplicationIdConstraint.STRICT.INSTANCE,null,null,null,ImmutableList.of(SecurityLevelConstraint.MATCHES_CERTIFICATE.INSTANCE));
  for(int i=0;i<2;i++){
   List<X509Certificate> chain=new ArrayList<>();
   try(var in=Files.newInputStream(Path.of(args[0],"google-chain-"+i+".pem"))){for(var c:factory.generateCertificates(in))chain.add((X509Certificate)c);}
   Instant at=chain.stream().map(c->c.getNotBefore().toInstant()).max(Comparator.naturalOrder()).orElseThrow().plusSeconds(60);
   var challenge=ByteString.copyFrom(HexFormat.of().parseHex(i==0?"64363838643736332d363131382d346361362d393462322d653663643965643765346534":"36343137663932632d646165662d346363312d383832382d356262333933333866666435"));
   var v=new Verifier(GoogleTrustAnchors.INSTANCE,Set::of,()->at,exactId,constraints);
   ChallengeChecker match=c->Futures.immediateFuture(c.equals(challenge));
   expect(true,v.verify(chain,match),"trusted-"+i);
   expect(false,v.verify(chain,c->Futures.immediateFuture(false)),"wrong-challenge-"+i);
   var revoked=new Verifier(GoogleTrustAnchors.INSTANCE,()->Set.of(chain.get(0).getSerialNumber().toString(16)),()->at,exactId,constraints);
   expect(false,revoked.verify(chain,match),"revoked-"+i);
   var wrongId=new AttestationApplicationId(Set.of(new AttestationPackageInfo("com.cashtracker.app",BigInteger.ONE)),Set.of(signer));
   expect(false,new Verifier(GoogleTrustAnchors.INSTANCE,Set::of,()->at,wrongId,constraints).verify(chain,match),"wrong-app-"+i);
   expect(false,new Verifier(GoogleTrustAnchors.INSTANCE,Set::of,()->Instant.parse("2026-12-26T00:00:00Z"),exactId,constraints).verify(chain,match),"expired-"+i);
   List<X509Certificate> shortChain=new ArrayList<>(chain);shortChain.remove(1);
   expect(false,v.verify(shortChain,match),"missing-intermediate-"+i);
  }
  System.out.println("Total="+checks);
 }
}
