"""Disabled, isolated Anam internal-evaluation contract. No HTTP route, SDK, or transport.

This contract is NOT approval to sign up, upload an image, create a token, or use a
business-facing avatar. Private owner evaluation only after separate approval and
actual account terms/region confirmation. No production caller imports this module.
"""
from dataclasses import dataclass
from io import BytesIO
import hashlib
import re
import sqlite3
import time
import uuid
import wave

APPROVED_SOURCE_SHA = "477a7b864f5711b9bcd74f23da9ebfdcd541f55a829aeb7c68f9f0dec3dd82a0"
TOKEN_ENDPOINT = "https://api.anam.ai/v1/auth/session-token"
TOKEN_TTL = 120
SESSION_MAX = 60
WINDOW_SECONDS = 31 * 86400
LOCAL_MAX_SECONDS = 600  # 10 minutes in rolling 31 days, less than public Free 30 min
PROOF_MAX_AGE = 300
# Never bill or refund based on client claims. Reserve the entire upper bound before any token.
HOLD_SECONDS = TOKEN_TTL + SESSION_MAX + 30


class EvaluationDenied(Exception):
    """Fixed denial code; never contains secrets or provider data."""


@dataclass(frozen=True)
class OwnerGrant:
    enabled: bool = False
    owner_authenticated: bool = False
    private_internal_evaluation: bool = False
    synthetic_only: bool = False
    upload_and_provider_approved: bool = False
    source_sha: str = ""
    avatar_id: str = ""  # created by owner-approved onboarding, not accepted from request
    approved_audio_sha: str = ""  # hash of one pre-approved synthetic WAV, no customer input


@dataclass(frozen=True)
class VerifiedFreeAccount:
    verified_at: int = 0
    plan: str = ""
    recurring_free_confirmed: bool = False
    card_on_file: bool = True
    formal_trial_or_auto_paid_conversion: bool = True
    extra_minutes_possible: bool = True
    country_access_confirmed: bool = False
    account_restricted_to_evaluation: bool = False
    minutes_remaining_seconds: int = 0


def _is_sha(value):
    return isinstance(value, str) and re.fullmatch(r"[0-9a-f]{64}", value) is not None


def _check(grant, proof, now):
    if type(grant) is not OwnerGrant or grant.enabled is not True:
        raise EvaluationDenied("DISABLED")
    if not all(flag is True for flag in (grant.owner_authenticated,
                                        grant.private_internal_evaluation,
                                        grant.synthetic_only,
                                        grant.upload_and_provider_approved)):
        raise EvaluationDenied("OWNER_INTERNAL_APPROVAL_REQUIRED")
    if grant.source_sha != APPROVED_SOURCE_SHA or not _is_sha(grant.approved_audio_sha):
        raise EvaluationDenied("IDENTITY_OR_AUDIO_NOT_APPROVED")
    try:
        if str(uuid.UUID(grant.avatar_id)) != grant.avatar_id:
            raise ValueError
    except (ValueError, TypeError, AttributeError):
        raise EvaluationDenied("APPROVED_AVATAR_ID_REQUIRED") from None
    if type(proof) is not VerifiedFreeAccount or type(proof.verified_at) is not int or not 0 <= now-proof.verified_at <= PROOF_MAX_AGE:
        raise EvaluationDenied("FRESH_ACCOUNT_PROOF_REQUIRED")
    if not (proof.plan == "Free" and proof.recurring_free_confirmed is True
            and proof.card_on_file is False and proof.formal_trial_or_auto_paid_conversion is False
            and proof.extra_minutes_possible is False
            and proof.country_access_confirmed is True
            and proof.account_restricted_to_evaluation is True):
        raise EvaluationDenied("FREE_NO_OVERAGE_OR_REGION_UNVERIFIED")
    if type(proof.minutes_remaining_seconds) is not int or not SESSION_MAX <= proof.minutes_remaining_seconds <= 1800:
        raise EvaluationDenied("FREE_ALLOWANCE_UNVERIFIED_OR_EXHAUSTED")


def _payload(avatar_id):
    return {
        "personaConfig": {
            "avatarId": avatar_id,
            "avatarModel": "cara-4.1-express",
            "enableAudioPassthrough": True,
            "maxSessionLengthSeconds": SESSION_MAX,
        },
        "maxSessions": 1,
        "expiresInSeconds": TOKEN_TTL,
        "sessionOptions": {"dataRetention": {"recording": False, "transcripts": False}},
    }


def reserve_token_request(db_path, grant=OwnerGrant(), proof=VerifiedFreeAccount(), now=None):
    """Return request plan only; no key, no session, no network. Trusted local caller only.
    The database must be existing secured server storage in a future approved integration.
    One reserved token may start only one 60-second session, even after disconnect.
    """
    now = int(time.time()) if now is None else now
    if type(now) is not int or now <= 0:
        raise EvaluationDenied("CLOCK_INVALID")
    _check(grant, proof, now)
    try:
        with sqlite3.connect(db_path, timeout=3, isolation_level=None) as conn:
            conn.execute("CREATE TABLE IF NOT EXISTS anam_eval_reservations (issued INTEGER NOT NULL, seconds INTEGER NOT NULL CHECK(seconds=60))")
            conn.execute("BEGIN IMMEDIATE")
            last = conn.execute("SELECT MAX(issued) FROM anam_eval_reservations").fetchone()[0]
            if last is not None and now < last:
                raise EvaluationDenied("CLOCK_ROLLBACK")
            if last is not None and now-last < HOLD_SECONDS:
                raise EvaluationDenied("PREVIOUS_TOKEN_MAY_STILL_RUN")
            used = conn.execute("SELECT COALESCE(SUM(seconds),0) FROM anam_eval_reservations WHERE issued>?", (now-WINDOW_SECONDS,)).fetchone()[0]
            if used+SESSION_MAX > LOCAL_MAX_SECONDS or used+SESSION_MAX > proof.minutes_remaining_seconds:
                raise EvaluationDenied("LOCAL_ALLOWANCE_DENIED")
            conn.execute("INSERT INTO anam_eval_reservations VALUES (?,?)", (now, SESSION_MAX))
            conn.execute("COMMIT")
    except sqlite3.Error:
        raise EvaluationDenied("LEDGER_UNAVAILABLE") from None
    return {"url": TOKEN_ENDPOINT, "method": "POST", "json": _payload(grant.avatar_id),
            "reserved_seconds": SESSION_MAX, "sdk_options": {"disableInputAudio": True, "api": {"retry": {"maxAttempts": 1}}},
            "visibility": "private-owner-evaluation-only", "network_called": False}


def approved_pcm(wav_bytes, grant=OwnerGrant()):
    """Parse only the fixed approved synthetic WAV. No audio source, speaker or network."""
    if (type(grant) is not OwnerGrant or grant.enabled is not True
        or grant.owner_authenticated is not True or grant.private_internal_evaluation is not True
        or grant.synthetic_only is not True or grant.upload_and_provider_approved is not True
        or grant.source_sha != APPROVED_SOURCE_SHA
        or not _is_sha(grant.approved_audio_sha) or not isinstance(wav_bytes, bytes)
        or len(wav_bytes) > 2_000_000
        or hashlib.sha256(wav_bytes).hexdigest() != grant.approved_audio_sha):
        raise EvaluationDenied("AUDIO_NOT_APPROVED")
    try:
        with wave.open(BytesIO(wav_bytes), "rb") as wav:
            rate, n = wav.getframerate(), wav.getnframes()
            if (wav.getnchannels()!=1 or wav.getsampwidth()!=2 or wav.getcomptype()!="NONE"
                or rate not in (16000, 22050, 24000) or not 0 < n <= rate*15):
                raise EvaluationDenied("AUDIO_FORMAT_DENIED")
            pcm = wav.readframes(n)
            if len(pcm) != n*2:
                raise EvaluationDenied("AUDIO_TRUNCATED")
    except (wave.Error, EOFError, ValueError):
        raise EvaluationDenied("AUDIO_FORMAT_DENIED") from None
    return {"encoding": "pcm_s16le", "sampleRate": rate, "channels": 1, "pcm": pcm}
