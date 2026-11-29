# Capability matrix — verified source paths, not a live service audit

| Project | Android | Web | Test notification | Release control | Remote Config | Guardian |
| --- | --- | --- | --- | --- | --- | --- |
| ExMore | existing | unavailable | test topic queue | optional draft | revisioned draft | shared health |
| AlTabloh | existing | existing | Android test topic; Web single subscription | Android optional draft | revisioned draft | shared health |
| Sona3 | existing | existing | single installation on either platform | Android optional record with SHA-256 | pilot-only publication | existing Supabase guardian |

A row describes code available on the official branch. It does not prove current device adoption, a total installation count or provider uptime. General broadcast, APK extraction, Web refresh v2, owner device names and delivery receipts are not operational. The dashboard must never infer an unsupported capability from the existence of an app record or enabled module.

Phase 2: see [acceptance matrix](AppCore-SIMPLE-Phase2-Acceptance.md) for current implementation and unverified paths. Policy preview and device names are local only; no new production policy is active.
