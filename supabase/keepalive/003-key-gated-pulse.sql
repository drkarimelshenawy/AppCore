-- Optional alternative transport. Apply after 001, without granting authenticator
-- membership in appcore_sona3_pulse. Starts locked until a digest is provisioned.
BEGIN;
CREATE TABLE appcore_activity.pulse_key_digest (
 id smallint PRIMARY KEY CHECK (id = 1),
 digest bytea NOT NULL CHECK (octet_length(digest) = 32)
);
REVOKE ALL ON appcore_activity.pulse_key_digest FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT (id,digest) ON appcore_activity.pulse_key_digest TO appcore_sona3_pulse;

CREATE FUNCTION appcore_activity.verify_pulse_key() RETURNS void
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
 secret_text text := nullif(current_setting('request.headers',true),'')::jsonb->>'x-appcore-pulse-key';
 expected bytea;
 presented bytea;
 mismatch integer := 0;
BEGIN
 IF secret_text IS NULL OR secret_text !~ '^[0-9a-f]{64}$' THEN
   RAISE EXCEPTION 'pulse authorization required' USING ERRCODE='42501';
 END IF;
 SELECT digest INTO expected FROM appcore_activity.pulse_key_digest WHERE id=1;
 IF expected IS NULL THEN
   RAISE EXCEPTION 'pulse authorization required' USING ERRCODE='42501';
 END IF;
 presented := sha256(convert_to(secret_text,'UTF8'));
 FOR i IN 0..31 LOOP
  mismatch := mismatch | (get_byte(expected,i) # get_byte(presented,i));
 END LOOP;
 IF mismatch <> 0 THEN
   RAISE EXCEPTION 'pulse authorization required' USING ERRCODE='42501';
 END IF;
END;
$$;
REVOKE ALL ON FUNCTION appcore_activity.verify_pulse_key() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION appcore_activity.verify_pulse_key() TO appcore_sona3_pulse;

CREATE FUNCTION public.appcore_sona3_pulse_gated_read()
RETURNS TABLE(last_activity_at timestamptz,activity_count bigint,last_run_id uuid,last_run_sequence bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
 PERFORM appcore_activity.verify_pulse_key();
 RETURN QUERY SELECT r.last_activity_at,r.activity_count,r.last_run_id,r.last_run_sequence
 FROM public.appcore_sona3_pulse_read() AS r;
END;
$$;

CREATE FUNCTION public.appcore_sona3_pulse_gated_write(run_id uuid,run_sequence bigint,expected_count bigint)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
 PERFORM appcore_activity.verify_pulse_key();
 RETURN public.appcore_sona3_pulse_write(run_id,run_sequence,expected_count);
END;
$$;
REVOKE ALL ON FUNCTION public.appcore_sona3_pulse_gated_read(),
 public.appcore_sona3_pulse_gated_write(uuid,bigint,bigint) FROM PUBLIC, anon, authenticated, service_role;

-- Changing ownership requires CREATE on public for the new owner. The grant
-- is local to this transaction and is removed before any endpoint is usable.
GRANT CREATE ON SCHEMA public TO appcore_sona3_pulse;
ALTER FUNCTION public.appcore_sona3_pulse_gated_read() OWNER TO appcore_sona3_pulse;
ALTER FUNCTION public.appcore_sona3_pulse_gated_write(uuid,bigint,bigint) OWNER TO appcore_sona3_pulse;
REVOKE CREATE ON SCHEMA public FROM appcore_sona3_pulse;
GRANT EXECUTE ON FUNCTION public.appcore_sona3_pulse_gated_read(),
 public.appcore_sona3_pulse_gated_write(uuid,bigint,bigint) TO anon;
COMMIT;
