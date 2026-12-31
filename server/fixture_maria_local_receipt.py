"""Loopback synthetic QA server only. Never deploy or bind external interface."""
import json
import pathlib
import tempfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from maria_lead_receipt import LeadInbox, Rejected, PATHS, MAX_BODY

ORIGIN="http://127.0.0.1:8766"
TOKEN="QA-only-manager-token-"+"x"*40
TEMP=tempfile.TemporaryDirectory(prefix="maria-lead-fixture-")
DB=LeadInbox(enabled=True,db=pathlib.Path(TEMP.name)/"fixture.sqlite",origin=ORIGIN,
             secret=b"QA-only-receipt-secret-"*3,manager_token=TOKEN,local_fixture=True)
class Fixture(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
    def reply(self,status,value):
        body=json.dumps(value,ensure_ascii=False,separators=(",",":")).encode()
        self.send_response(status);self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(body)));self.send_header("Cache-Control","no-store");self.end_headers();self.wfile.write(body)
    def do_POST(self):
        try:
            n=int(self.headers.get("Content-Length","0"))
            if not 1<=n<=MAX_BODY:return self.reply(400,{"error":"SIZE"})
            body=self.rfile.read(n)
            if self.path in PATHS:
                return self.reply(200,DB.route(self.path,self.headers.get("Origin"),self.headers.get("Sec-Fetch-Site"),self.headers.get("Content-Type"),body))
            if self.path=="/__fixture/ack":
                obj=json.loads(body)
                rd=DB.manager_read(TOKEN,obj["lead_id"],obj["revision"])
                ack={k:rd[k] for k in ("lead_id","revision","read_expires","read_token")}
                return self.reply(200,DB.manager_ack(TOKEN,ack))
            if self.path=="/__fixture/summary":
                with DB.connect() as c:
                    rows=c.execute("SELECT rev,accepted IS NOT NULL AS accepted FROM leads ORDER BY rev").fetchall()
                    return self.reply(200,{"rows":[dict(x) for x in rows]})
            return self.reply(404,{"error":"NOT_FOUND"})
        except Rejected as e:self.reply(e.status,{"error":e.code})
        except (ValueError,TypeError,KeyError):self.reply(400,{"error":"INVALID_REQUEST"})
if __name__=="__main__":
    ThreadingHTTPServer(("127.0.0.1",8766),Fixture).serve_forever()
