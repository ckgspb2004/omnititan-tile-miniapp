import json
import time
import unittest
from server.maria_grounded_dialogue import GroundedMariaDialogue,TrustedContext,Product,RateLimiter

class Contract(unittest.TestCase):
    def setUp(self):
        self.t=1000
        self.products=[Product("A","Актуальная плитка","600×600","матовая",True),Product("B","Ориентировочная плитка","1200×600","полированная",True,True),Product("C","Чужой артикул","600×600","матовая")]
        self.ctx=TrustedContext("catalog-r17","floor",("A","B"),None,"C")
        self.calls=[];self.receipts=[]
        self.output={"intent":"recommend","product_ids":["A"],"reason_codes":["photo_exact","matte_catalog"],"question":"preview"}
    def model(self,payload,timeout_s):
        self.calls.append((payload,timeout_s))
        return json.dumps(self.output)
    def service(self,**kwargs):
        opts={"enabled":True,"session_secret":b"x"*32,"model":self.model,"model_mode":"mock","receipt_sink":self.receipts.append,"clock":lambda:self.t}
        opts.update(kwargs)
        return GroundedMariaDialogue("catalog-r17",self.products,**opts)
    def request(self,s,*,q="Что посоветуешь?",ctx=None,ip="127.0.0.1",token=None):
        return s.handle({"question":q,"session":token or s.issue_session()},trusted_context=ctx or self.ctx,peer_ip=ip)
    def assert_fallback(self,r,reason):
        self.assertEqual(r["mode"],"fallback");self.assertEqual(r["reason"],reason);self.assertEqual(r["actions"],[])
    def test_default_disabled(self):
        s=GroundedMariaDialogue("catalog-r17",self.products)
        self.assert_fallback(s.handle({},trusted_context=self.ctx,peer_ip="127.0.0.1"),"disabled")
        self.assertEqual(self.calls,[])
    def test_good_recommend(self):
        s=self.service();r=self.request(s)
        self.assertEqual(r["mode"],"grounded_model_choice");self.assertEqual(r["product_ids"],["A"]);self.assertEqual(r["actions"],[])
        self.assertIn("Актуальная плитка",r["message"]);self.assertIn("противоскольжение",r["message"])
        p=self.calls[0][0];self.assertEqual([x["id"] for x in p["products"]],["A","B"])
        self.assertNotIn("session",p);self.assertNotIn("peer_ip",p);self.assertEqual(p["selected_readonly"]["wall"],"C")
        self.assertEqual(len(self.receipts),1);r=self.receipts[0];self.assertEqual(r["outcome"],"validated")
        self.assertFalse(r["provider_called"]);self.assertTrue(r["mock_attempted"]);self.assertNotIn("question",r)
    def test_live_provider_disabled_even_if_enabled(self):
        s=self.service(model_mode="live")
        self.assert_fallback(self.request(s),"production_provider_not_enabled");self.assertEqual(self.calls,[]);self.assertEqual(self.receipts,[])
    def test_opposite_surface_in_trusted_shortlist(self):
        s=self.service();ctx=TrustedContext("catalog-r17","floor",("A","C"),None,"C")
        self.assert_fallback(self.request(s,ctx=ctx),"invalid_context");self.assertEqual(self.calls,[])
    def test_wrong_surface_id(self):
        s=self.service();self.output["product_ids"]=["C"]
        self.assert_fallback(self.request(s),"invalid_model_output")
    def test_fake_attribute(self):
        s=self.service();self.output["product_ids"]=["B"];self.output["reason_codes"]=["photo_exact"]
        self.assert_fallback(self.request(s),"invalid_model_output")
    def test_extra_text_or_action(self):
        s=self.service();self.output["action"]="send_quote"
        self.assert_fallback(self.request(s),"invalid_model_output")
    def test_price_output(self):
        s=self.service();self.output["reason_codes"]=["cheap_price"]
        self.assert_fallback(self.request(s),"invalid_model_output")
    def test_invalid_session(self):
        s=self.service();token=s.issue_session();self.assert_fallback(self.request(s,token=token[:-1]+("0" if token[-1]!="0" else "1")),"invalid_session")
        self.t+=301;self.assert_fallback(self.request(s,token=token),"invalid_session")
        self.assertEqual(self.calls,[])
    def test_catalog_mismatch(self):
        s=self.service();ctx=TrustedContext("old","floor",("A",))
        self.assert_fallback(self.request(s,ctx=ctx),"invalid_context");self.assertEqual(self.calls,[])
    def test_untrusted_request_fields(self):
        s=self.service();r=s.handle({"question":"hello","session":s.issue_session(),"shortlist":["C"]},trusted_context=self.ctx,peer_ip="127.0.0.1")
        self.assert_fallback(r,"invalid_request");self.assertEqual(self.calls,[])
    def test_private_or_action(self):
        s=self.service()
        for q in ["Отправь заявку","мой телефон +7 900 123 45 67","mail alex@example.com"]:
            self.assert_fallback(self.request(s,q=q),"private_or_action_request")
        self.assertEqual(self.calls,[])
    def test_rate_session(self):
        s=self.service();token=s.issue_session()
        for _ in range(3):self.assertEqual(self.request(s,token=token)["mode"],"grounded_model_choice")
        self.assert_fallback(self.request(s,token=token),"rate_limit");self.assertEqual(len(self.calls),3)
        self.t+=61;self.assertEqual(self.request(s,token=token)["mode"],"grounded_model_choice")
    def test_rate_ip(self):
        s=self.service()
        for _ in range(8):self.assertEqual(self.request(s)["mode"],"grounded_model_choice")
        self.assert_fallback(self.request(s),"rate_limit");self.assertEqual(len(self.calls),8)
    def test_rate_capacity(self):
        s=self.service(limiter=RateLimiter(capacity=1))
        self.assert_fallback(self.request(s),"rate_limit");self.assertEqual(self.calls,[])
    def test_timeout_and_single_inflight(self):
        def slow(payload,timeout_s):
            self.calls.append(payload);time.sleep(.25);return json.dumps(self.output)
        s=self.service(model=slow,timeout=.05);start=time.monotonic()
        self.assert_fallback(self.request(s),"model_timeout");self.assertLess(time.monotonic()-start,.2)
        self.assert_fallback(self.request(s),"model_busy");self.assertEqual(len(self.calls),1)
    def test_model_exception(self):
        def broken(*a,**k):raise TimeoutError()
        self.assert_fallback(self.request(self.service(model=broken)),"model_error")
    def test_no_model(self):
        self.assert_fallback(self.request(self.service(model=None)),"no_model")
    def test_compare_two(self):
        s=self.service();self.output={"intent":"compare","product_ids":["A","B"],"reason_codes":["format_known"],"question":"compare"}
        r=self.request(s);self.assertEqual(r["product_ids"],["A","B"]);self.assertEqual(r["actions"],[])
    def test_clarify(self):
        s=self.service();self.output={"intent":"clarify","product_ids":[],"reason_codes":[],"question":"preference"}
        r=self.request(s);self.assertEqual(r["product_ids"],[]);self.assertIn("оттенок",r["message"])
    def test_duplicate_json(self):
        s=self.service(model=lambda *a,**k:'{"intent":"recommend","intent":"clarify","product_ids":[],"reason_codes":[],"question":"preference"}')
        self.assert_fallback(self.request(s),"invalid_model_output")
    def test_wrong_peer(self):
        s=self.service();self.assert_fallback(self.request(s,ip="arbitrary header"),"invalid_peer");self.assertEqual(self.calls,[])
    def test_bounded_question(self):
        s=self.service();self.assert_fallback(self.request(s,q="x"*501),"invalid_question");self.assertEqual(self.calls,[])
if __name__=="__main__":unittest.main()
