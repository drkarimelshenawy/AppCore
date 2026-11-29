-- Only removes the alternative transport; preserves pulse history and app data.
BEGIN;
DROP FUNCTION IF EXISTS public.appcore_sona3_pulse_gated_write(uuid,bigint,bigint);
DROP FUNCTION IF EXISTS public.appcore_sona3_pulse_gated_read();
DROP FUNCTION IF EXISTS appcore_activity.verify_pulse_key();
DROP TABLE IF EXISTS appcore_activity.pulse_key_digest;
COMMIT;
