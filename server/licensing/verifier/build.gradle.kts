plugins { application }
repositories { google(); mavenCentral() }
dependencies {
    implementation("com.android.keyattestation:keyattestation:0.4")
    implementation("com.google.code.gson:gson:2.11.0")
}
java { toolchain { languageVersion.set(JavaLanguageVersion.of(21)) } }
application { mainClass.set("com.appcore.licensing.VerifierServer") }
tasks.register<JavaExec>("securitySelfTest") {
    dependsOn(tasks.testClasses)
    classpath = sourceSets.test.get().runtimeClasspath
    mainClass.set("com.appcore.licensing.VerifierSelfTest")
}
