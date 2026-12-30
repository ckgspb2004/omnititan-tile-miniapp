import unittest
from seller_profiles import validate_profile

def sample(**edits):
    data={"schema_version":1,"tenant_id":"omnititan","display_name":"OmniTitan",
          "adapter_id":"tile-v1","avatar_mode":"approved_recorded","locale":"ru-RU",
          "catalogue_state":"preview_partial","price_stock_state":"manager_confirmation_required",
          "handoff_state":"manual_no_verified_receipt","live_enabled":False}
    data.update(edits)
    return data

class ProfileContract(unittest.TestCase):
    def test_tile_profile(self):
        profile=validate_profile(sample(),trusted_tenant="omnititan")
        self.assertIn("surface_preview",profile.capabilities)
        self.assertFalse(profile.live_enabled)
    def test_explicit_live_authority(self):
        with self.assertRaises(ValueError):
            validate_profile(sample(live_enabled=True),trusted_tenant="omnititan")
        result=validate_profile(sample(live_enabled=True),trusted_tenant="omnititan",approved_live_adapters={"tile-v1"})
        self.assertTrue(result.live_enabled)
    def test_demo_other_business(self):
        r=validate_profile(sample(tenant_id="demo-furniture",adapter_id="furniture-v1",catalogue_state="not_configured",avatar_mode="interactive_candidate"),trusted_tenant="demo-furniture")
        self.assertIn("room_layout",r.capabilities)
        self.assertNotIn("surface_preview",r.capabilities)
        self.assertFalse(r.live_enabled)
    def test_nonimplemented_adapter_cannot_go_live(self):
        with self.assertRaises(ValueError):
            validate_profile(sample(adapter_id="furniture-v1",live_enabled=True),trusted_tenant="omnititan",approved_live_adapters={"furniture-v1"})
    def test_reject_foreign_tenant(self):
        with self.assertRaises(PermissionError):
            validate_profile(sample(tenant_id="other"),trusted_tenant="omnititan")
    def test_reject_unverified_claims(self):
        for p in (sample(avatar_mode="photoreal_live"),sample(handoff_state="verified"),sample(price_stock_state="live"),sample(avatar_mode="interactive_candidate",live_enabled=True)):
            with self.subTest(p=p),self.assertRaises(ValueError):
                validate_profile(p,trusted_tenant="omnititan",approved_live_adapters={"tile-v1"})
    def test_reject_secret_or_url_extra_fields(self):
        for extra in ({"api_key":"dummy"},{"webhook_url":"https://example.test"},{"role":"owner"}):
            with self.subTest(extra=extra),self.assertRaises(ValueError):
                validate_profile(sample(**extra),trusted_tenant="omnititan")
    def test_invalid_slugs_and_names(self):
        for p in (sample(tenant_id="bad space"),sample(display_name="\n"),sample(display_name="a"*81),sample(schema_version=True),sample(live_enabled="true")):
            with self.subTest(p=p),self.assertRaises(ValueError):
                validate_profile(p,trusted_tenant="omnititan")
if __name__=="__main__": unittest.main(verbosity=2)
