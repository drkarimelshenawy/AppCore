-- Run as owner, after migration and before granting authenticator membership.
-- Every returned row blocks activation. Inventory PUBLIC grants as well.
WITH pulse AS (SELECT 'appcore_sona3_pulse'::name AS role)
SELECT 'relation access' AS finding, c.oid::regclass::text AS object
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN pulse
WHERE n.nspname NOT IN ('pg_catalog','information_schema','appcore_activity')
  AND c.relkind IN ('r','p','v','m','f')
  AND has_schema_privilege(pulse.role,n.oid,'USAGE')
  AND (has_table_privilege(pulse.role,c.oid,'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
       OR has_any_column_privilege(pulse.role,c.oid,'SELECT, INSERT, UPDATE, REFERENCES'))
UNION ALL
SELECT 'function execute', p.oid::regprocedure::text
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN pulse
WHERE n.nspname NOT IN ('pg_catalog','information_schema')
  AND has_schema_privilege(pulse.role,n.oid,'USAGE')
  AND has_function_privilege(pulse.role,p.oid,'EXECUTE')
  AND p.oid NOT IN ('public.appcore_sona3_pulse_read()'::regprocedure,
                    'public.appcore_sona3_pulse_write(uuid,bigint,bigint)'::regprocedure)
UNION ALL
SELECT 'schema create', n.nspname FROM pg_namespace n CROSS JOIN pulse
WHERE has_schema_privilege(pulse.role,n.oid,'CREATE')
UNION ALL
SELECT 'role membership', member.rolname FROM pg_roles member CROSS JOIN pulse
WHERE member.rolname <> pulse.role AND pg_has_role(pulse.role,member.oid,'MEMBER');
