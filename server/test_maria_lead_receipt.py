"""Synthetic local inbox tests. Never creates real customer/manager records."""
import hashlib
import json
import os
import pathlib
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from maria_lead_receipt import LeadInbox, Rejected

LEAD="L-"+"1"*32
NONCE="2"*32
TOKEN="fixture-manager-only-"+"3"*32
SECRET=b"synthetic-test-key-not-production-"*2
ORIGIN="http://127.0.0.1:8766"

def quote(rev=1,phone="+70000000000",extra=""):
    return "Запрос тестовой среды\nПол: TEST 600x600\nСтены: TEST 1200x600\n"+extra+"\nКонтакт: QA fixture\nТелефон: "+phone+"\n\nНомер запроса: "+LEAD+"\nРедакция запроса: "+str(rev)

class TestLeadInbox(unittest.TestCase):
    def setUp(self):
        self.d=tempfile.TemporaryDirectory()
        self.addCleanup(self.d.cleanup)
        self.path=pathlib.Path(self.d.name)/"private.sqlite"
        self.now=1798719000
        self.b=self.new()
    def new(self):
        return LeadInbox(enabled=True,db=self.path,origin=ORIGIN,secret=SECRET,manager_token=TOKEN,clock=lambda:self.now,local_fixture=True)
    def session(self,consent=True,nonce=NONCE):
        return self.b.session({"lead_id":LEAD,"nonce":nonce,"consent":consent})
    def payload(self,rev=1,token=None,consent=True,text=None):
        return {"lead_id":LEAD,"revision":rev,"session_token":token or self.session()["session_token"],"consent":consent,"quote_text":text if text is not None else quote(rev)}
    def code(self,fn,status,code):
        with self.assertRaises(Rejected) as e:fn()
        self.assertEqual((e.exception.status,e.exception.code),(status,code))
    def rowcount(self):
        with self.b.connect() as c:return c.execute("SELECT count(*) FROM leads").fetchone()[0]
    def getstatus(self,receipt,token):
        return self.b.status({"lead_id":LEAD,"revision":receipt["revision"],"session_token":token,"receipt_id":receipt["receipt_id"]})
    def test_disabled_creates_no_storage(self):
        p=self.path.parent/"disabled.sqlite";x=LeadInbox(db=p)
        self.code(lambda:x.session({}),503,"LEAD_ROUTE_DISABLED");self.assertFalse(p.exists())
    def test_private_db_permissions_and_symlink(self):
        self.assertEqual(self.path.stat().st_mode&0o777,0o600)
        link=self.path.parent/"symlink.sqlite";link.symlink_to(self.path)
        with self.assertRaises(ValueError):LeadInbox(enabled=True,db=link,origin=ORIGIN,secret=SECRET,manager_token=TOKEN,local_fixture=True)
    def test_origin_and_no_public_manager_route(self):
        data=json.dumps({"lead_id":LEAD,"nonce":NONCE,"consent":True}).encode()
        self.code(lambda:self.b.route("/api/maria/lead/session","https://elsewhere.invalid","cross-site","application/json",data),403,"ORIGIN_NOT_ALLOWED")
        self.code(lambda:self.b.route("/api/maria/lead/manager",ORIGIN,"same-origin","application/json",data),404,"NOT_FOUND")
        self.code(lambda:self.b.route("/api/maria/lead/session",ORIGIN,"same-origin","text/plain",data),400,"INVALID_REQUEST")
        self.code(lambda:self.b.route("/api/maria/lead/session",ORIGIN,"same-origin","application/json",b'{"lead_id":"a","lead_id":"b"}'),400,"DUPLICATE_FIELD")
        self.assertEqual(self.rowcount(),0)
    def test_explicit_consent(self):
        self.code(lambda:self.session(False),400,"CONSENT_OR_REFERENCE_INVALID")
        self.code(lambda:self.b.submit(self.payload(consent=False)),400,"CONSENT_REQUIRED")
        self.assertEqual(self.rowcount(),0)
    def test_session_idempotency_binding_and_expiry(self):
        old=self.session();self.assertEqual(old,self.session())
        self.code(lambda:self.session(nonce="a"*32),409,"SESSION_ALREADY_BOUND_OR_EXPIRED")
        self.now+=1801
        self.code(lambda:self.b.submit(self.payload(token=old["session_token"])),403,"SESSION_NOT_VALID")
    def test_receipt_not_manager_before_ack(self):
        p=self.payload();r=self.b.submit(p)
        self.assertEqual(r["state"],"received_local");self.assertIsNone(r["accepted_at"])
        self.assertNotIn("QA fixture",json.dumps(r));self.assertNotIn("70000000000",json.dumps(r))
        self.assertEqual(self.getstatus(r,p["session_token"]),r)
        self.assertEqual(self.b.submit(p),r);self.assertEqual(self.rowcount(),1)
    def test_changed_same_revision_conflicts(self):
        p=self.payload();self.b.submit(p)
        self.code(lambda:self.b.submit(dict(p,quote_text=quote(phone="+70000000001"))),409,"REVISION_CONFLICT")
        self.assertEqual(self.rowcount(),1)
    def test_revision_order_and_prior_replay(self):
        p3=self.payload(3);r3=self.b.submit(p3)
        self.code(lambda:self.b.submit(self.payload(2)),409,"STALE_REVISION")
        p4=self.payload(4);r4=self.b.submit(p4)
        self.assertNotEqual(r3["receipt_id"],r4["receipt_id"]);self.assertEqual(self.b.submit(p3),r3)
        self.assertEqual(self.rowcount(),2)
    def test_forged_reference_and_bad_contact(self):
        p=self.payload()
        self.code(lambda:self.b.submit(dict(p,quote_text=quote(2))),400,"REFERENCE_MISMATCH")
        self.code(lambda:self.b.submit(dict(p,quote_text=quote(extra="Номер запроса: фальшивый"))),400,"DUPLICATE_REFERENCE")
        self.code(lambda:self.b.submit(dict(p,quote_text=quote(phone="123"))),400,"INVALID_CONTACT")
        self.code(lambda:self.b.submit(dict(p,quote_text=quote().replace("Пол: TEST","Ничего: TEST").replace("Стены: TEST","Ничего: TEST"))),400,"MATERIAL_REQUIRED")
        self.assertEqual(self.rowcount(),0)
    def test_wrong_token_or_receipt_id(self):
        p=self.payload();r=self.b.submit(p)
        self.code(lambda:self.getstatus(r,"0"*64),403,"SESSION_NOT_VALID")
        self.code(lambda:self.b.status({"lead_id":LEAD,"revision":1,"session_token":p["session_token"],"receipt_id":"R-"+"0"*32}),404,"RECEIPT_NOT_FOUND")
    def test_manager_read_ack_is_exact_and_idempotent(self):
        p=self.payload();r=self.b.submit(p)
        self.code(lambda:self.b.manager_read("bad",LEAD,1),403,"MANAGER_NOT_AUTHORIZED")
        rd=self.b.manager_read(TOKEN,LEAD,1)
        self.assertEqual(rd["quote_text"],p["quote_text"])
        ack={k:rd[k] for k in ("lead_id","revision","read_expires","read_token")}
        self.code(lambda:self.b.manager_ack(TOKEN,dict(ack,read_token="0"*64)),403,"MANAGER_READ_NOT_VALID")
        self.assertEqual(self.getstatus(r,p["session_token"]),r)
        self.now+=1;a=self.b.manager_ack(TOKEN,ack)
        self.assertEqual(a["state"],"manager_accepted");self.assertEqual(a["receipt_id"],r["receipt_id"])
        self.assertNotEqual(a["receipt_mac"],r["receipt_mac"]);self.assertEqual(self.b.manager_ack(TOKEN,ack),a)
        self.assertEqual(self.getstatus(r,p["session_token"]),a)
    def test_manager_old_read_cannot_ack_new_revision(self):
        self.b.submit(self.payload());rd=self.b.manager_read(TOKEN,LEAD,1)
        self.b.submit(self.payload(2))
        ack={k:rd[k] for k in ("lead_id","revision","read_expires","read_token")}
        self.code(lambda:self.b.manager_ack(TOKEN,ack),409,"MANAGER_STALE_OR_MISSING")
        self.code(lambda:self.b.manager_read(TOKEN,LEAD,1),409,"MANAGER_STALE_OR_MISSING")
    def test_manager_read_token_expires(self):
        self.b.submit(self.payload());rd=self.b.manager_read(TOKEN,LEAD,1)
        self.now+=301
        ack={k:rd[k] for k in ("lead_id","revision","read_expires","read_token")}
        self.code(lambda:self.b.manager_ack(TOKEN,ack),403,"MANAGER_READ_NOT_VALID")
    def test_durable_reopen_and_concurrent_idempotency(self):
        p=self.payload();barrier=threading.Barrier(2)
        def go():barrier.wait();return self.b.submit(p)
        with ThreadPoolExecutor(max_workers=2) as ex:results=[ex.submit(go),ex.submit(go)];a,b=[x.result() for x in results]
        self.assertEqual(a,b);self.assertEqual(self.rowcount(),1)
        self.b=self.new();self.assertEqual(self.getstatus(a,p["session_token"]),a)
    def test_payload_cap_and_no_fake_status(self):
        p=self.payload()
        self.code(lambda:self.b.submit(dict(p,quote_text="x"*12001)),400,"INVALID_QUOTE")
        self.code(lambda:self.b.route("/api/maria/lead/submit",ORIGIN,"same-origin","application/json",b"x"*16001),400,"INVALID_REQUEST")
        self.assertEqual(self.rowcount(),0)

if __name__=="__main__":
    unittest.main(verbosity=2)
