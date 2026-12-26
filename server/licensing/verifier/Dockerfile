# Build only on an explicitly approved deployment; no automatic production rollout.
FROM gradle:8.13-jdk21 AS build
WORKDIR /src
COPY . .
RUN gradle --no-daemon securitySelfTest installDist
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /src/build/install/appcore-device-verifier/ ./
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/app/bin/appcore-device-verifier"]
