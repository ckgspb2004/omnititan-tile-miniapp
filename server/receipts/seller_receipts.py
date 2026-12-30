"""Tenant-isolated receipt ledger. Internal adapter contract only; no public routes.
Principal must be constructed by an existing authenticated server adapter, NEVER
from request JSON. No personal/contact data accepted, logged or stored here.
"""
from __future__ import annotations
from dataclasses import dataclass
import re
import secrets
import sqlite3
from datetime import datetime, timezone
from contextlib import closing

_TENANT = re.compile(r"[a-z][a-z0-9-]{0,47}\Z", re.ASCII)
_LEAD = re.compile(r"L-[0-9a-f]{32}\Z", re.ASCII)
_EVENT = re.compile(r"[0-9a-f]{32}\Z", re.ASCII)

@dataclass(frozen=True)
class Principal:
    tenant_id: str
    role: str

def _check(value, pattern):
    if not isinstance(value, str) or not pattern.fullmatch(value):
        raise ValueError("invalid_identifier")
    return value

def _authorize(actor, tenant, *roles):
    _check(tenant, _TENANT)
    if not isinstance(actor, Principal) or actor.tenant_id != tenant or actor.role not in roles:
        raise PermissionError("not_authorized")

class ReceiptLedger:
    def __init__(self, filename: str):
        self.filename = filename
        with closing(self._connect()) as db:
            db.execute("""CREATE TABLE IF NOT EXISTS seller_receipts (
                tenant TEXT NOT NULL, lead_ref TEXT NOT NULL,
                delivery_event TEXT NOT NULL, delivered_at TEXT NOT NULL,
                receipt_id TEXT, received_at TEXT,
                PRIMARY KEY (tenant, lead_ref),
                UNIQUE (tenant, delivery_event),
                UNIQUE (tenant, receipt_id),
                CHECK ((receipt_id IS NULL) = (received_at IS NULL))
            )""")

    def _connect(self):
        db = sqlite3.connect(self.filename, timeout=5, isolation_level=None)
        db.row_factory = sqlite3.Row
        return db

    @staticmethod
    def _now():
        return datetime.now(timezone.utc).isoformat(timespec="milliseconds")

    @staticmethod
    def _result(row):
        if row is None:
            return {"status": "not_registered", "receipt_id": None}
        return {"tenant_id": row["tenant"], "lead_ref": row["lead_ref"],
                "status": "manager_received" if row["receipt_id"] else "delivery_verified",
                "receipt_id": row["receipt_id"], "received_at": row["received_at"]}

    def record_verified_delivery(self, actor, tenant, lead_ref, delivery_event):
        """Intake adapter only, AFTER verified real delivery, not copy/open/share."""
        _authorize(actor, tenant, "intake")
        _check(lead_ref, _LEAD)
        _check(delivery_event, _EVENT)  # random/internal reference, not raw message or contact
        with closing(self._connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            old = db.execute("SELECT * FROM seller_receipts WHERE tenant=? AND lead_ref=?",
                             (tenant, lead_ref)).fetchone()
            if old is not None:
                if old["delivery_event"] != delivery_event:
                    raise ValueError("lead_delivery_conflict")
                return self._result(old)
            if db.execute("SELECT 1 FROM seller_receipts WHERE tenant=? AND delivery_event=?",
                          (tenant, delivery_event)).fetchone():
                raise ValueError("delivery_event_reused")
            db.execute("INSERT INTO seller_receipts(tenant,lead_ref,delivery_event,delivered_at) VALUES (?,?,?,?)",
                       (tenant, lead_ref, delivery_event, self._now()))
            return self._result(db.execute("SELECT * FROM seller_receipts WHERE tenant=? AND lead_ref=?",
                                           (tenant, lead_ref)).fetchone())

    def acknowledge_received(self, actor, tenant, lead_ref):
        """Explicit action of authenticated manager who received the actual lead."""
        _authorize(actor, tenant, "manager")
        _check(lead_ref, _LEAD)
        with closing(self._connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            old = db.execute("SELECT * FROM seller_receipts WHERE tenant=? AND lead_ref=?",
                             (tenant, lead_ref)).fetchone()
            if old is None:
                raise ValueError("delivery_not_verified")
            if old["receipt_id"] is None:
                db.execute("UPDATE seller_receipts SET receipt_id=?,received_at=? WHERE tenant=? AND lead_ref=?",
                           (secrets.token_hex(16), self._now(), tenant, lead_ref))
            return self._result(db.execute("SELECT * FROM seller_receipts WHERE tenant=? AND lead_ref=?",
                                           (tenant, lead_ref)).fetchone())

    def lookup(self, actor, tenant, lead_ref):
        _authorize(actor, tenant, "intake", "manager", "owner")
        _check(lead_ref, _LEAD)
        with closing(self._connect()) as db:
            return self._result(db.execute("SELECT * FROM seller_receipts WHERE tenant=? AND lead_ref=?",
                                           (tenant, lead_ref)).fetchone())

    def totals(self, actor, tenant):
        _authorize(actor, tenant, "owner", "manager")
        with closing(self._connect()) as db:
            row = db.execute("SELECT COUNT(*) AS delivered, COUNT(receipt_id) AS received FROM seller_receipts WHERE tenant=?",
                             (tenant,)).fetchone()
            return {"delivery_verified": row["delivered"], "manager_received": row["received"]}
