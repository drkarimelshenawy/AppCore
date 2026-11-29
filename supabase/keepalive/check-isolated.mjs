// Runs exclusively against an in-memory PostgreSQL instance. Never takes a database URL.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href);
const db=new PGlite();
const source=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
try{
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE TABLE public.synthetic_private_case (id int); INSERT INTO public.synthetic_private_case VALUES (1);`);
 await db.exec(source('001-sona3.sql'));
 assert.deepEqual((await db.query(source('002-access-audit.sql'))).rows,[]);
 for(const role of ['anon','authenticated','service_role']){
  await db.exec('SET ROLE '+role);
  await assert.rejects(db.query('SELECT * FROM public.appcore_sona3_pulse_read()'),/permission denied/);
  await db.exec('RESET ROLE');
 }
 await db.exec('SET ROLE appcore_sona3_pulse');
 const read=async()=>(await db.query('SELECT * FROM public.appcore_sona3_pulse_read()')).rows[0];
 const write=async(id,sequence,count)=>(await db.query('SELECT public.appcore_sona3_pulse_write($1,$2,$3) AS changed',[id,sequence,count])).rows[0].changed;
 assert.equal((await read()).activity_count,0);
 assert.equal(await write(a,42,0),true);
 assert.equal(await write(a,42,0),false);
 assert.equal(await write(a,43,1),false);
 assert.equal(await write(b,41,1),false);
 assert.equal(await write(b,43,0),false);
 assert.equal(await write(b,43,1),true);
 const verified=await read();
 assert.equal(verified.activity_count,2);
 assert.equal(verified.last_run_id,b);
 assert.equal(verified.last_run_sequence,43);
 assert.ok(verified.last_activity_at);
 await assert.rejects(db.query('SELECT id FROM public.synthetic_private_case'),/permission denied/);
 await assert.rejects(db.query('DELETE FROM appcore_activity.appcore_keepalive'),/permission denied/);
 await assert.rejects(db.query('INSERT INTO appcore_activity.appcore_keepalive(id,project_id) VALUES (2,\'sona3\')'),/permission denied/);
 await db.exec('RESET ROLE');
 await db.exec('CREATE FUNCTION public.synthetic_insecure() RETURNS int LANGUAGE sql SECURITY DEFINER AS $$ SELECT 1 $$');
 assert.ok((await db.query(source('002-access-audit.sql'))).rows.some(row=>row.object.includes('synthetic_insecure')));
 assert.equal((await db.query('SELECT count(*)::int AS n FROM appcore_activity.appcore_keepalive')).rows[0].n,1);
 console.log('PASS isolated PostgreSQL migration, grants, duplicate/stale rejection, read-back and PUBLIC grant detection');
}finally{await db.close();}
