# Smart Update Engine v2 — client contract

The current owner release editor stores an optional Android release record. This document specifies later central and client implementation; it does not enable new update policies.

1. Android obtains a trusted signed APK from an approved release source. The server derives package name, version name/code, size, SHA-256 and signer fingerprint, compares them to the app's approved identity and last version, then presents a preview. Owner approval creates the release. A client downloads with progress, checks digest and signature and invokes Android's installer only after user consent. No silent installation.
2. Policy states: optional (default), scheduled, optional-until-deadline, required for online services, stopped. A change is versioned and auditable. Required mode never blocks local data, export, restore or offline use.
3. Web publishing checks a deployed version marker from the approved host, then offers a safe reload only after local unsaved work is committed or deferred. The UI says «إصدار جديد متاح»، «تحديث سريع للتطبيق»، «جارٍ تحديث التطبيق...»، «تم تحديث التطبيق بنجاح» and «تعذر التحديث، حاول مرة أخرى».
4. Both clients report `download`, `verify`, `install/activate`, `success` or a redacted failure with an operation ID. The server distinguishes requested, published and client-confirmed adoption. No inferred delivery.

APK extraction, signer trust, Web host verification and client implementation are outstanding. Do not activate mandatory policy or distribution until these checks pass.

Phase 2: see [acceptance matrix](AppCore-SIMPLE-Phase2-Acceptance.md) for current implementation and unverified paths. Policy preview and device names are local only; no new production policy is active.
