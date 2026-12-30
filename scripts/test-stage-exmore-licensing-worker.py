"""Mock management API only; verifies no traffic deployment or binding changes."""
import base64
import copy
import importlib.util
from pathlib import Path
from unittest import TestCase, main
from unittest.mock import patch

spec=importlib.util.spec_from_file_location('stage_tool',Path(__file__).with_name('stage-exmore-licensing-worker.py'))
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
OLD='1'*8+'-'+'1'*4+'-'+'1'*4+'-'+'1'*4+'-'+'1'*12
NEW='2'*8+'-'+'2'*4+'-'+'2'*4+'-'+'2'*4+'-'+'2'*12
OLD_CODE=b'old code'; NEW_CODE=b'new code'
def version(code):
    return {'main_module':'index.mjs','compatibility_date':'2026-12-23',
        'modules':[{'name':'index.mjs','content_base64':base64.b64encode(code).decode()}],
        'bindings':[dict(name=k,type=t,**({'text':'true'} if k in ('LICENSING_ENABLED','LICENSING_STATUS_ENABLED') else
              {'class_name':'CashTrackerLicenses'} if k=='LICENSING_DATABASE' else {})) for k,t in s.EXPECTED.items()]}
class Fake:
    def __init__(self):
        self.old=version(OLD_CODE);self.new=version(NEW_CODE);self.latest=OLD;self.writes=[]
    def __call__(self,method,route,body=None):
        if method=='PATCH':
            self.writes.append((route,body))
            assert route==s.VERSIONS+'/latest?deploy=false'
            assert 'bindings' not in body and 'env' not in body
            return {'id':NEW}
        assert method=='GET'
        if route==s.DEPLOYMENTS: return {'deployments':[{'versions':[{'version_id':OLD,'percentage':100}]}]}
        if route==s.VERSIONS+'/latest': return {'id':self.latest}
        if route==s.VERSIONS+'/'+OLD+'?include=modules': return copy.deepcopy(self.old)
        if route==s.VERSIONS+'/'+NEW+'?include=modules': return copy.deepcopy(self.new)
        raise AssertionError(route)
class Guard(TestCase):
    def run_stage(self,f,code=NEW_CODE):
        with patch.object(s,'BASELINE_SHA',s.sha(OLD_CODE)),patch.object(s,'CANDIDATE_SHA',s.sha(NEW_CODE)):
            return s.stage(f,code)
    def test_upload_is_inactive_only(self):
        f=Fake();self.assertEqual((OLD,NEW),self.run_stage(f));self.assertEqual(1,len(f.writes))
    def test_wrong_bundle_no_write(self):
        f=Fake()
        with self.assertRaisesRegex(RuntimeError,'checksum'): self.run_stage(f,b'wrong')
        self.assertFalse(f.writes)
    def test_existing_candidate_no_write(self):
        f=Fake();f.latest=NEW
        with self.assertRaisesRegex(RuntimeError,'Inactive newer'): self.run_stage(f)
        self.assertFalse(f.writes)
    def test_changed_live_code_no_write(self):
        f=Fake();f.old=version(b'other')
        with self.assertRaisesRegex(RuntimeError,'pinned baseline'): self.run_stage(f)
        self.assertFalse(f.writes)
    def test_binding_changes_stop(self):
        f=Fake();f.old['bindings'].pop()
        with self.assertRaisesRegex(RuntimeError,'binding'): self.run_stage(f)
        self.assertFalse(f.writes)
    def test_candidate_changed_bindings_fails_without_deployment(self):
        f=Fake();f.new['bindings'].pop()
        with self.assertRaisesRegex(RuntimeError,'binding'): self.run_stage(f)
        self.assertEqual(1,len(f.writes))
    def test_candidate_runtime_change_fails_without_deployment(self):
        f=Fake();f.new['compatibility_date']='2026-12-24'
        with self.assertRaisesRegex(RuntimeError,'runtime'): self.run_stage(f)
        self.assertEqual(1,len(f.writes))
    def test_inspect_no_write(self):
        f=Fake();self.assertEqual(OLD,s.inspect(f)[0]);self.assertFalse(f.writes)
if __name__=='__main__': main()
