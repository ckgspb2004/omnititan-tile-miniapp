import hashlib,json,sys,unittest
from dataclasses import replace
sys.path.insert(0,"server")
import maria_private_receipt_canary as c
GOOD=json.dumps({"intent":"recommend","product_ids":[c.PRODUCTS[1].id],"reason_codes":["photo_exact","format_known"],"question":"preview"},ensure_ascii=False)
FAKE=b"offline-fixture-only, not a provider receipt"
def obs(raw=GOOD):return c.TrustedNativeObservation(c.digest(FAKE),"fixture-test-001",c.MODEL_ID,1,True,True,True,c.digest(raw.encode()))
def v(raw=GOOD,o=None,receipt=FAKE):return c.validate_private_receipt(receipt,raw,o or obs(raw),fixture_test=True)
class Canary(unittest.TestCase):
 def test_exact_choice(self):
  r=v();self.assertEqual(r["mode"],"offline_fixture");self.assertFalse(r["actual_provider_call_verified_by_operator"]);self.assertFalse(r["customer_public_use"]);self.assertEqual(r["product_ids"],[c.PRODUCTS[1].id]);self.assertEqual(r["actions"],[])
 def test_catalog_conflict(self):
  for p in c.PRODUCTS[:2]:self.assertEqual(c.codes_for(p),{"photo_exact","format_known"})
 def test_bad_digest(self):self.assertEqual(v(receipt=b"changed")["reason"],"receipt_digest_mismatch")
 def test_bad_output_digest(self):self.assertEqual(v(o=replace(obs(),output_sha256="f"*64))["reason"],"receipt_digest_mismatch")
 def test_wrong_model(self):self.assertEqual(v(o=replace(obs(),model_id="different"))["reason"],"unexpected_provider_or_calls")
 def test_two_calls(self):self.assertEqual(v(o=replace(obs(),api_calls=2))["reason"],"unexpected_provider_or_calls")
 def test_calls_bool(self):self.assertEqual(v(o=replace(obs(),api_calls=True))["reason"],"unexpected_provider_or_calls")
 def test_cost_not_verified(self):self.assertEqual(v(o=replace(obs(),catalog_price_zero=False))["reason"],"unverified_private_scope_or_cost")
 def test_scope(self):self.assertEqual(v(o=replace(obs(),owner_only=False))["reason"],"unverified_private_scope_or_cost")
 def test_input(self):self.assertEqual(v(o=replace(obs(),exact_input_verified=False))["reason"],"unverified_private_scope_or_cost")
 def test_unexpected_actual_billing(self):self.assertEqual(v(o=replace(obs(),billed_amount="0.01"))["reason"],"unexpected_billing")
 def test_missing_billing_not_zero(self):self.assertFalse(v()["actual_billing_reported"])
 def test_invalid_id(self):self.assertEqual(v(GOOD.replace(c.PRODUCTS[1].id,"FAKE"))["reason"],"invalid_model_output")
 def test_finish_conflict(self):self.assertEqual(v(GOOD.replace("format_known","matte_catalog"))["reason"],"invalid_model_output")
 def test_action(self):self.assertEqual(v(GOOD[:-1]+',"actions":["select"]}')["reason"],"invalid_model_output")
 def test_duplicate_key(self):self.assertEqual(v(GOOD[:-1]+',"intent":"clarify"}')["reason"],"invalid_model_output")
 def test_no_fabricated_cost(self):self.assertFalse(v()["catalog_price_zero_verified_by_operator"])
 def test_fixture_prompt(self):
  p=c.request_fixture();self.assertEqual(p["tools"],[]);self.assertEqual(p["catalog_version"],c.CATALOG_VERSION);self.assertEqual(len(p["products"]),3)
if __name__=="__main__":unittest.main()
