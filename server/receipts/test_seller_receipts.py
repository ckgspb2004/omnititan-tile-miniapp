import tempfile
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import unittest
import sqlite3
from seller_receipts import Principal, ReceiptLedger

class Contract(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.file = str(Path(self.tmp.name) / "isolated.sqlite")
        self.l = ReceiptLedger(self.file)
        self.t = "omnititan"
        self.intake = Principal(self.t, "intake")
        self.manager = Principal(self.t, "manager")
        self.owner = Principal(self.t, "owner")
        self.a = "L-" + "a"*32
        self.b = "L-" + "b"*32
        self.event = "1"*32
    def tearDown(self):
        self.tmp.cleanup()
    def delivered(self):
        return self.l.record_verified_delivery(self.intake,self.t,self.a,self.event)
    def test_copy_share_are_not_delivery(self):
        self.assertEqual(self.l.lookup(self.owner,self.t,self.a)["status"],"not_registered")
        with self.assertRaises(ValueError):
            self.l.acknowledge_received(self.manager,self.t,self.a)
        self.assertEqual(self.l.totals(self.owner,self.t),{"delivery_verified":0,"manager_received":0})
    def test_delivery_is_not_ack(self):
        self.assertEqual(self.delivered()["status"],"delivery_verified")
        self.assertEqual(self.l.totals(self.owner,self.t)["manager_received"],0)
    def test_ack_is_durable_exact(self):
        self.delivered()
        result=self.l.acknowledge_received(self.manager,self.t,self.a)
        self.assertEqual(result["status"],"manager_received")
        self.assertRegex(result["receipt_id"],r"^[0-9a-f]{32}$")
        self.assertEqual(ReceiptLedger(self.file).lookup(self.owner,self.t,self.a),result)
    def test_duplicate_delivery_and_ack(self):
        self.assertEqual(self.delivered(),self.delivered())
        first=self.l.acknowledge_received(self.manager,self.t,self.a)
        self.assertEqual(first,self.l.acknowledge_received(self.manager,self.t,self.a))
        self.assertEqual(self.l.totals(self.owner,self.t),{"delivery_verified":1,"manager_received":1})
    def test_conflict_and_reused_event(self):
        self.delivered()
        with self.assertRaisesRegex(ValueError,"lead_delivery_conflict"):
            self.l.record_verified_delivery(self.intake,self.t,self.a,"2"*32)
        with self.assertRaisesRegex(ValueError,"delivery_event_reused"):
            self.l.record_verified_delivery(self.intake,self.t,self.b,self.event)
        self.assertEqual(self.l.totals(self.owner,self.t)["delivery_verified"],1)
    def test_auth_and_no_role_escalation(self):
        for actor in (None, {}, Principal(self.t,"client"), self.owner, self.manager):
            with self.subTest(actor=actor):
                with self.assertRaises(PermissionError): self.l.record_verified_delivery(actor,self.t,self.a,self.event)
        self.delivered()
        for actor in (None, {}, Principal(self.t,"client"), self.owner, self.intake):
            with self.subTest(actor=actor):
                with self.assertRaises(PermissionError): self.l.acknowledge_received(actor,self.t,self.a)
    def test_tenant_isolation(self):
        self.delivered()
        self.l.acknowledge_received(self.manager,self.t,self.a)
        other="furniture-demo"
        for f,args in ((self.l.lookup,(self.owner,other,self.a)), (self.l.acknowledge_received,(self.manager,other,self.a)), (self.l.totals,(self.owner,other))):
            with self.assertRaises(PermissionError): f(*args)
        othowner=Principal(other,"owner")
        self.assertEqual(self.l.lookup(othowner,other,self.a)["status"],"not_registered")
        self.assertEqual(self.l.totals(othowner,other)["manager_received"],0)
        self.l.record_verified_delivery(Principal(other,"intake"),other,self.a,self.event)
        self.assertEqual(self.l.totals(othowner,other)["manager_received"],0)
    def test_bad_identifiers_not_persisted(self):
        for bad in ("", "customer@example.test", "L-"+"a"*31, "L-"+"a"*32+"\n", 123, None):
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError): self.l.record_verified_delivery(self.intake,self.t,bad,self.event)
                with self.assertRaises(ValueError): self.l.record_verified_delivery(self.intake,self.t,self.a,bad)
        self.assertEqual(self.l.totals(self.owner,self.t)["delivery_verified"],0)
    def test_concurrent_idempotent_ack(self):
        self.delivered()
        with ThreadPoolExecutor(max_workers=8) as ex:
            records=list(ex.map(lambda _:self.l.acknowledge_received(self.manager,self.t,self.a),range(16)))
        self.assertEqual(len({x["receipt_id"] for x in records}),1)
        self.assertEqual(self.l.totals(self.owner,self.t)["manager_received"],1)
    def test_no_pii_columns(self):
        with sqlite3.connect(self.file) as db:
            cols={row[1] for row in db.execute("PRAGMA table_info(seller_receipts)")}
        self.assertEqual(cols,{"tenant","lead_ref","delivery_event","delivered_at","receipt_id","received_at"})

if __name__=="__main__": unittest.main(verbosity=2)
