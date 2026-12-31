"""Disabled-by-default, local Maria lead inbox. No external sender or provider.

Only mount route() behind the already-authorized same-origin HTTPS proxy after
owner approval of actual recipient, storage/access/retention and rate limits.
This module does not start a service, enable a route, or contact a manager.
"""
from contextlib import contextmanager
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import stat
import time
from pathlib import Path

LEAD = re.compile(r"L-[0-9a-f]{32}\Z")
NONCE = re.compile(r"[0-9a-f]{32}\Z")
MAC = re.compile(r"[0-9a-f]{64}\Z")
RECEIPT = re.compile(r"R-[0-9a-f]{32}\Z")
PATHS = frozenset(("/api/maria/lead/session", "/api/maria/lead/submit", "/api/maria/lead/status"))
MAX_BODY = 16000
MAX_TEXT = 12000
SESSION_TTL = 1800
READ_TTL = 300


class Rejected(ValueError):
    def __init__(self, status, code):
        super().__init__(code)
        self.status, self.code = status, code


def reject(status, code):
    raise Rejected(status, code)


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def fields(value, expected):
    if not isinstance(value, dict) or set(value) != set(expected):
        reject(400, "INVALID_FIELDS")


def matches(pattern, value):
    return isinstance(value, str) and pattern.fullmatch(value) is not None


def lead_and_rev(value):
    lead, rev = value.get("lead_id"), value.get("revision")
    if not matches(LEAD, lead) or type(rev) is not int or not 1 <= rev <= 99:
        reject(400, "INVALID_REFERENCE")
    return lead, rev


def validate_quote(text, lead, rev):
    try:
        valid_size = isinstance(text,str) and 1 <= len(text.encode("utf-8")) <= MAX_TEXT
    except UnicodeError:
        valid_size = False
    if not valid_size:
        reject(400, "INVALID_QUOTE")
    # Reserve these exact final lines; never infer a different lead or revision.
    lines = text.replace("\r\n", "\n").split("\n")
    if lines[-2:] != ["Номер запроса: " + lead, "Редакция запроса: " + str(rev)]:
        reject(400, "REFERENCE_MISMATCH")
    reserved = [line for line in lines if re.match(r"^\s*(?:номер запроса|редакция запроса)\s*[:：-]", line, re.I)]
    if len(reserved) != 2:
        reject(400, "DUPLICATE_REFERENCE")
    phones = [line for line in lines if re.match(r"^\s*Телефон\s*:", line, re.I)]
    contacts = [line for line in lines if re.match(r"^\s*Контакт\s*:", line, re.I)]
    if len(phones) != 1 or not re.fullmatch(r"Телефон: \+?[0-9]{10,15}", phones[0]) or len(contacts) != 1:
        reject(400, "INVALID_CONTACT")
    if not any(line.startswith(("Пол: ", "Стены: ")) and "коллекция пока не выбрана" not in line for line in lines):
        reject(400, "MATERIAL_REQUIRED")
    if any(ord(ch)<32 and ch not in "\n\t" for ch in text):
        reject(400, "INVALID_QUOTE")
    return text


class LeadInbox:
    def __init__(self, *, enabled=False, db=None, origin=None, secret=None,
                 manager_token=None, clock=time.time, local_fixture=False):
        self.enabled = enabled is True
        self.clock = clock
        if not self.enabled:
            return
        # The only non-HTTPS exception is an explicitly isolated loopback fixture.
        if not isinstance(origin, str) or not (re.fullmatch(r"https://[A-Za-z0-9.-]+(?::[0-9]{1,5})?", origin)
                or (local_fixture is True and re.fullmatch(r"http://127\.0\.0\.1:[0-9]{1,5}", origin))):
            raise ValueError("INVALID_ORIGIN")
        if not isinstance(secret, bytes) or len(secret) < 32 or not isinstance(manager_token, str) or len(manager_token) < 32:
            raise ValueError("MISSING_PRIVATE_KEYS")
        self.origin, self.secret = origin, secret
        self.manager_hash = hashlib.sha256(manager_token.encode()).digest()
        self.db = Path(db)
        if not self.db.is_absolute():
            raise ValueError("PRIVATE_PATH_REQUIRED")
        parent = self.db.parent
        st = parent.lstat()
        if not stat.S_ISDIR(st.st_mode) or parent.resolve() != parent or st.st_uid != os.getuid() or st.st_mode & 0o077:
            raise ValueError("PRIVATE_DIRECTORY_REQUIRED")
        try:
            fd = os.open(self.db, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
            os.close(fd)
        except FileExistsError:
            pass
        st = self.db.lstat()
        if not stat.S_ISREG(st.st_mode) or st.st_uid != os.getuid() or stat.S_IMODE(st.st_mode) != 0o600:
            raise ValueError("PRIVATE_DB_REQUIRED")
        with self.connect() as c:
            c.executescript("""
                CREATE TABLE IF NOT EXISTS cases (
                    lead TEXT PRIMARY KEY, nonce TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL
                );
                CREATE TABLE IF NOT EXISTS leads (
                    lead TEXT NOT NULL, rev INTEGER NOT NULL, digest TEXT NOT NULL,
                    payload TEXT NOT NULL, receipt TEXT NOT NULL UNIQUE,
                    created INTEGER NOT NULL, accepted INTEGER,
                    PRIMARY KEY (lead,rev), FOREIGN KEY (lead) REFERENCES cases(lead)
                );
            """)

    def ready(self):
        if not self.enabled:
            reject(503, "LEAD_ROUTE_DISABLED")

    @contextmanager
    def connect(self):
        self.ready()
        c = sqlite3.connect(self.db, timeout=2, isolation_level=None)
        c.row_factory = sqlite3.Row
        c.execute("PRAGMA foreign_keys=ON")
        c.execute("PRAGMA synchronous=FULL")
        c.execute("PRAGMA journal_mode=DELETE")
        try:
            yield c
        except BaseException:
            if c.in_transaction:
                c.rollback()
            raise
        finally:
            c.close()

    def mac(self, kind, value):
        return hmac.new(self.secret, kind.encode() + b"\0" + canonical(value), hashlib.sha256).hexdigest()

    def now(self):
        return int(self.clock())

    def token(self, row):
        return self.mac("customer-session", [row["lead"], row["nonce"], row["expires"]])

    def customer(self, c, lead, token):
        row = c.execute("SELECT * FROM cases WHERE lead=?", (lead,)).fetchone()
        if not row or not matches(MAC, token) or not hmac.compare_digest(token, self.token(row)) or self.now() > row["expires"]:
            reject(403, "SESSION_NOT_VALID")
        return row

    def manager(self, token):
        self.ready()
        if not isinstance(token, str) or not hmac.compare_digest(hashlib.sha256(token.encode()).digest(), self.manager_hash):
            reject(403, "MANAGER_NOT_AUTHORIZED")

    def session(self, value):
        self.ready()
        fields(value, ("lead_id", "nonce", "consent"))
        lead, nonce = value["lead_id"], value["nonce"]
        if value["consent"] is not True or not matches(LEAD, lead) or not matches(NONCE, nonce):
            reject(400, "CONSENT_OR_REFERENCE_INVALID")
        with self.connect() as c:
            c.execute("BEGIN IMMEDIATE")
            row = c.execute("SELECT * FROM cases WHERE lead=?", (lead,)).fetchone()
            if row:
                if row["nonce"] != nonce or self.now() > row["expires"]:
                    reject(409, "SESSION_ALREADY_BOUND_OR_EXPIRED")
            else:
                # Bounded local pilot; no automatic purging of customer data.
                if c.execute("SELECT count(*) FROM cases").fetchone()[0] >= 500 or c.execute("SELECT count(*) FROM cases WHERE created>=?", (self.now()-3600,)).fetchone()[0] >= 30:
                    reject(429, "LOCAL_QUEUE_LIMIT")
                now = self.now()
                c.execute("INSERT INTO cases VALUES (?,?,?,?)", (lead, nonce, now, now+SESSION_TTL))
                row = c.execute("SELECT * FROM cases WHERE lead=?", (lead,)).fetchone()
            c.commit()
            return {"lead_id":lead, "session_token":self.token(row), "expires_at":row["expires"]}

    def receipt(self, row):
        state = "manager_accepted" if row["accepted"] is not None else "received_local"
        meta = {"lead_id":row["lead"], "revision":row["rev"], "receipt_id":row["receipt"],
                "state":state, "received_at":row["created"], "accepted_at":row["accepted"]}
        return dict(meta, receipt_mac=self.mac("receipt", [meta, row["digest"]]))

    def submit(self, value):
        self.ready()
        fields(value, ("lead_id","revision","session_token","consent","quote_text"))
        lead, rev = lead_and_rev(value)
        if value["consent"] is not True:
            reject(400, "CONSENT_REQUIRED")
        text = validate_quote(value["quote_text"], lead, rev)
        digest = self.mac("payload", [lead, rev, text])
        with self.connect() as c:
            c.execute("BEGIN IMMEDIATE")
            self.customer(c, lead, value["session_token"])
            row = c.execute("SELECT * FROM leads WHERE lead=? AND rev=?", (lead,rev)).fetchone()
            if row:
                if not hmac.compare_digest(row["digest"],digest):
                    reject(409,"REVISION_CONFLICT")
                c.commit()
                return self.receipt(row)
            latest = c.execute("SELECT max(rev) FROM leads WHERE lead=?", (lead,)).fetchone()[0]
            if latest is not None and rev <= latest:
                reject(409, "STALE_REVISION")
            if c.execute("SELECT count(*) FROM leads").fetchone()[0] >= 500:
                reject(429, "LOCAL_QUEUE_LIMIT")
            c.execute("INSERT INTO leads VALUES (?,?,?,?,?,?,NULL)",(lead,rev,digest,text,"R-"+secrets.token_hex(16),self.now()))
            row = c.execute("SELECT * FROM leads WHERE lead=? AND rev=?", (lead,rev)).fetchone()
            c.commit()
            return self.receipt(row)

    def status(self, value):
        self.ready()
        fields(value, ("lead_id","revision","session_token","receipt_id"))
        lead, rev = lead_and_rev(value)
        if not matches(RECEIPT, value["receipt_id"]):
            reject(400, "INVALID_RECEIPT")
        with self.connect() as c:
            self.customer(c, lead, value["session_token"])
            row = c.execute("SELECT * FROM leads WHERE lead=? AND rev=? AND receipt=?", (lead,rev,value["receipt_id"])).fetchone()
            if row is None:
                reject(404, "RECEIPT_NOT_FOUND")
            return self.receipt(row)

    def manager_read(self, manager_token, lead, rev):
        """Private in-process/local operator only; no public HTTP route."""
        self.manager(manager_token)
        lead_and_rev({"lead_id":lead,"revision":rev})
        with self.connect() as c:
            row = c.execute("SELECT * FROM leads WHERE lead=? ORDER BY rev DESC LIMIT 1", (lead,)).fetchone()
            if not row or row["rev"] != rev:
                reject(409, "MANAGER_STALE_OR_MISSING")
            expires = self.now()+READ_TTL
            token = self.mac("manager-read", [lead,rev,row["digest"],expires])
            return {"lead_id":lead,"revision":rev,"quote_text":row["payload"],"read_expires":expires,"read_token":token}

    def manager_ack(self, manager_token, value):
        """Only exact authenticated read→ACK, atomic and idempotent."""
        self.manager(manager_token)
        fields(value, ("lead_id","revision","read_expires","read_token"))
        lead,rev = lead_and_rev(value)
        exp, token = value["read_expires"], value["read_token"]
        if type(exp) is not int or not 0 <= exp-self.now() <= READ_TTL or not matches(MAC, token):
            reject(403, "MANAGER_READ_NOT_VALID")
        with self.connect() as c:
            c.execute("BEGIN IMMEDIATE")
            row = c.execute("SELECT * FROM leads WHERE lead=? ORDER BY rev DESC LIMIT 1", (lead,)).fetchone()
            if not row or row["rev"] != rev:
                reject(409, "MANAGER_STALE_OR_MISSING")
            if not hmac.compare_digest(token,self.mac("manager-read",[lead,rev,row["digest"],exp])):
                reject(403,"MANAGER_READ_NOT_VALID")
            if row["accepted"] is None:
                c.execute("UPDATE leads SET accepted=? WHERE lead=? AND rev=?", (self.now(),lead,rev))
            row = c.execute("SELECT * FROM leads WHERE lead=? AND rev=?", (lead,rev)).fetchone()
            c.commit()
            return self.receipt(row)

    def route(self, path, origin, fetch_site, content_type, body):
        """Optional narrow HTTP adapter, no manager routes, no cross-origin CORS."""
        self.ready()
        if path not in PATHS:
            reject(404,"NOT_FOUND")
        if origin != self.origin or fetch_site not in (None,"","same-origin"):
            reject(403,"ORIGIN_NOT_ALLOWED")
        if not isinstance(content_type,str) or content_type.split(";",1)[0].strip().lower()!="application/json" or not isinstance(body,bytes) or not 1<=len(body)<=MAX_BODY:
            reject(400,"INVALID_REQUEST")
        def unique(pairs):
            out={}
            for k,v in pairs:
                if k in out:
                    reject(400,"DUPLICATE_FIELD")
                out[k]=v
            return out
        try:
            obj=json.loads(body.decode("utf-8"),object_pairs_hook=unique)
        except (UnicodeError,json.JSONDecodeError):
            reject(400,"INVALID_REQUEST")
        return {"/api/maria/lead/session":self.session,
                "/api/maria/lead/submit":self.submit,
                "/api/maria/lead/status":self.status}[path](obj)
