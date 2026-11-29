-- Review and test in isolation before production. Run as the database owner.
BEGIN;
CREATE ROLE appcore_sona3_pulse NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE SCHEMA appcore_activity;
REVOKE ALL ON SCHEMA appcore_activity FROM PUBLIC;
CREATE TABLE appcore_activity.appcore_keepalive (
 id smallint PRIMARY KEY CHECK (id = 1),
 project_id text NOT NULL CHECK (project_id = 'sona3'),
 last_activity_at timestamptz,
 activity_count bigint NOT NULL DEFAULT 0 CHECK (activity_count >= 0),
 last_run_id uuid,
 last_run_sequence bigint NOT NULL DEFAULT 0 CHECK (last_run_sequence >= 0),
 engine_version text NOT NULL DEFAULT '1',
 created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
INSERT INTO appcore_activity.appcore_keepalive(id,project_id) VALUES (1,'sona3');
ALTER TABLE appcore_activity.appcore_keepalive ENABLE ROW LEVEL SECURITY;
CREATE POLICY pulse_read ON appcore_activity.appcore_keepalive FOR SELECT TO appcore_sona3_pulse USING (id = 1);
CREATE POLICY pulse_write ON appcore_activity.appcore_keepalive FOR UPDATE TO appcore_sona3_pulse USING (id = 1) WITH CHECK (id = 1);
GRANT USAGE ON SCHEMA public, appcore_activity TO appcore_sona3_pulse;
GRANT SELECT (id,last_activity_at,activity_count,last_run_id,last_run_sequence)
 ON appcore_activity.appcore_keepalive TO appcore_sona3_pulse;
GRANT UPDATE (last_activity_at,activity_count,last_run_id,last_run_sequence,engine_version)
 ON appcore_activity.appcore_keepalive TO appcore_sona3_pulse;
CREATE FUNCTION public.appcore_sona3_pulse_read()
RETURNS TABLE(last_activity_at timestamptz,activity_count bigint,last_run_id uuid,last_run_sequence bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
 SELECT t.last_activity_at,t.activity_count,t.last_run_id,t.last_run_sequence
 FROM appcore_activity.appcore_keepalive AS t WHERE t.id = 1
$$;
CREATE FUNCTION public.appcore_sona3_pulse_write(run_id uuid,run_sequence bigint,expected_count bigint)
RETURNS boolean LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = pg_catalog AS $$
 WITH written AS (
  UPDATE appcore_activity.appcore_keepalive
  SET last_activity_at = statement_timestamp(), activity_count = activity_count + 1,
      last_run_id = run_id, last_run_sequence = run_sequence, engine_version = '1'
  WHERE id = 1 AND last_run_sequence < run_sequence AND activity_count = expected_count
    AND last_run_id IS DISTINCT FROM run_id AND run_id IS NOT NULL
  RETURNING id
 )
 SELECT EXISTS (SELECT 1 FROM written)
$$;
REVOKE ALL ON FUNCTION public.appcore_sona3_pulse_read(), public.appcore_sona3_pulse_write(uuid,bigint,bigint)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.appcore_sona3_pulse_read(), public.appcore_sona3_pulse_write(uuid,bigint,bigint)
 TO appcore_sona3_pulse;
-- Do not grant membership to authenticator until the independent privilege audit passes.
COMMIT;
