import dataclasses
import hashlib
import io
import os
import tempfile
import unittest
import wave
from server.maria_anam_evaluation_contract import *


def fixture(rate=22050, channels=1, n=2205):
    stream=io.BytesIO()
    with wave.open(stream,"wb") as w:
        w.setnchannels(channels);w.setsampwidth(2);w.setframerate(rate)
        w.writeframes(bytes(n*channels*2))
    return stream.getvalue()


class Contract(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.db=os.path.join(self.tmp.name,"reservations.sqlite3")
        self.t=2_000_000_000
        self.wav=fixture()
        self.grant=OwnerGrant(True,True,True,True,True,APPROVED_SOURCE_SHA,
                              "9f6cc005-e570-4a00-8492-a08bde0d6c84",hashlib.sha256(self.wav).hexdigest())
        self.proof=VerifiedFreeAccount(self.t,"Free",True,False,False,False,True,True,1800)

    def tearDown(self):
        self.tmp.cleanup()

    def deny(self, grant=None, proof=None, now=None, code=None):
        with self.assertRaises(EvaluationDenied) as cm:
            reserve_token_request(self.db,self.grant if grant is None else grant,
                                  self.proof if proof is None else proof,
                                  self.t if now is None else now)
        if code:self.assertEqual(str(cm.exception),code)

    def test_disabled(self):
        self.deny(grant=OwnerGrant(),code="DISABLED")
        self.assertFalse(os.path.exists(self.db))

    def test_all_grants(self):
        for key in ("enabled","owner_authenticated","private_internal_evaluation","synthetic_only","upload_and_provider_approved"):
            with self.subTest(key=key):
                self.deny(grant=dataclasses.replace(self.grant,**{key:False}))

    def test_grant_schema(self):
        self.deny(grant=dataclasses.replace(self.grant,source_sha="x"))
        self.deny(grant=dataclasses.replace(self.grant,approved_audio_sha="x"))
        self.deny(grant=dataclasses.replace(self.grant,avatar_id="not-uuid"))
        self.deny(grant={"enabled":True})

    def test_account_gates(self):
        for k,v in {"plan":"Starter","recurring_free_confirmed":False,
                    "card_on_file":True,"formal_trial_or_auto_paid_conversion":True,
                    "extra_minutes_possible":True,"country_access_confirmed":False,
                    "account_restricted_to_evaluation":False,"minutes_remaining_seconds":59}.items():
            with self.subTest(field=k):
                self.deny(proof=dataclasses.replace(self.proof,**{k:v}))
        self.assertFalse(os.path.exists(self.db))

    def test_fresh_proof(self):
        self.deny(proof=dataclasses.replace(self.proof,verified_at=self.t-301),code="FRESH_ACCOUNT_PROOF_REQUIRED")
        self.deny(proof=dataclasses.replace(self.proof,verified_at=self.t+1),code="FRESH_ACCOUNT_PROOF_REQUIRED")

    def test_payload_and_concurrency(self):
        r=reserve_token_request(self.db,self.grant,self.proof,self.t)
        self.assertEqual(r["url"],TOKEN_ENDPOINT)
        self.assertEqual(r["json"]["maxSessions"],1)
        self.assertEqual(r["json"]["expiresInSeconds"],120)
        self.assertEqual(r["json"]["personaConfig"],{"avatarId":self.grant.avatar_id,"avatarModel":"cara-4.1-express","enableAudioPassthrough":True,"maxSessionLengthSeconds":60})
        self.assertEqual(r["json"]["sessionOptions"]["dataRetention"],{"recording":False,"transcripts":False})
        self.assertTrue(r["sdk_options"]["disableInputAudio"])
        self.assertFalse(r["network_called"])
        self.deny(now=self.t+1,code="PREVIOUS_TOKEN_MAY_STILL_RUN")
        self.deny(now=self.t-1,proof=dataclasses.replace(self.proof,verified_at=self.t-1),code="CLOCK_ROLLBACK")

    def test_budget_persistent_rolling(self):
        for i in range(10):
            now=self.t+i*HOLD_SECONDS
            r=reserve_token_request(self.db,self.grant,dataclasses.replace(self.proof,verified_at=now),now)
            self.assertEqual(r["reserved_seconds"],60)
        now=self.t+10*HOLD_SECONDS
        self.deny(now=now,proof=dataclasses.replace(self.proof,verified_at=now),code="LOCAL_ALLOWANCE_DENIED")
        # Only after first reservation is out of rolling 31 days.
        now=self.t+WINDOW_SECONDS+1
        reserve_token_request(self.db,self.grant,dataclasses.replace(self.proof,verified_at=now),now)

    def test_remaining_and_ledger_failure(self):
        p=dataclasses.replace(self.proof,minutes_remaining_seconds=60)
        reserve_token_request(self.db,self.grant,p,self.t)
        now=self.t+HOLD_SECONDS
        self.deny(now=now,proof=dataclasses.replace(p,verified_at=now),code="LOCAL_ALLOWANCE_DENIED")
        with self.assertRaisesRegex(EvaluationDenied,"LEDGER_UNAVAILABLE"):
            reserve_token_request(os.path.join(self.tmp.name,"nonexistent","db"),self.grant,self.proof,self.t)

    def test_pcm(self):
        r=approved_pcm(self.wav,self.grant)
        self.assertEqual((r["encoding"],r["sampleRate"],r["channels"],len(r["pcm"])),("pcm_s16le",22050,1,4410))
        with self.assertRaisesRegex(EvaluationDenied,"AUDIO_NOT_APPROVED"):
            approved_pcm(self.wav,OwnerGrant())
        with self.assertRaisesRegex(EvaluationDenied,"AUDIO_NOT_APPROVED"):
            approved_pcm(self.wav+b"x",self.grant)
        for b in (fixture(channels=2),fixture(rate=8000),fixture(n=22050*16),b"bad"):
            with self.subTest(length=len(b)):
                with self.assertRaises(EvaluationDenied):
                    approved_pcm(b,dataclasses.replace(self.grant,approved_audio_sha=hashlib.sha256(b).hexdigest()))


if __name__=="__main__":
    unittest.main()
