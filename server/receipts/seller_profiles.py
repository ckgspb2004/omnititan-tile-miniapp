"""Versioned public storefront profile contract, not an admin/API implementation."""
from dataclasses import dataclass
import re
from types import MappingProxyType

SLUG = re.compile(r"[a-z][a-z0-9-]{0,47}\Z", re.ASCII)
ADAPTERS = MappingProxyType({
    "tile-v1": frozenset({"consultation","catalogue","surface_preview","quantity_estimate","quote"}),
    "furniture-v1": frozenset({"consultation","catalogue","room_layout","dimensions","quote"}),
    "service-v1": frozenset({"consultation","service_list","estimate","quote"}),
})
# Only known capabilities; declaring an adapter here does not implement it.
IMPLEMENTED_ADAPTERS = frozenset({"tile-v1"})
def _exact_keys(obj, keys):
    if type(obj) is not dict or set(obj) != set(keys):
        raise ValueError("profile_fields_invalid")
def _slug(s):
    if type(s) is not str or not SLUG.fullmatch(s): raise ValueError("slug_invalid")
    return s
def _name(s):
    if type(s) is not str or not 1 <= len(s.strip()) <= 80 or any(ord(c)<32 for c in s):
        raise ValueError("display_name_invalid")
    return s.strip()

@dataclass(frozen=True)
class SellerProfile:
    tenant_id: str
    display_name: str
    adapter_id: str
    avatar_mode: str
    locale: str
    catalogue_state: str
    price_stock_state: str
    handoff_state: str
    capabilities: frozenset[str]
    live_enabled: bool

def validate_profile(raw: dict, *, trusted_tenant: str, approved_live_adapters=frozenset()):
    """Authority comes from trusted configuration; no secrets/URLs or role in input."""
    keys={"schema_version","tenant_id","display_name","adapter_id","avatar_mode",
          "locale","catalogue_state","price_stock_state","handoff_state","live_enabled"}
    _exact_keys(raw,keys)
    if type(raw["schema_version"]) is not int or raw["schema_version"]!=1:
        raise ValueError("schema_version_invalid")
    tenant=_slug(raw["tenant_id"])
    if tenant!=_slug(trusted_tenant): raise PermissionError("foreign_tenant")
    name=_name(raw["display_name"])
    adapter=_slug(raw["adapter_id"])
    if adapter not in ADAPTERS: raise ValueError("unknown_adapter")
    if raw["avatar_mode"] not in ("off","approved_recorded","interactive_candidate"):
        # True real-time avatar is not approved yet.
        raise ValueError("avatar_mode_not_verified")
    if raw["locale"]!="ru-RU": raise ValueError("locale_not_verified")
    if raw["catalogue_state"] not in ("preview_partial","owner_verified","not_configured"):
        raise ValueError("catalogue_state_invalid")
    if raw["price_stock_state"]!="manager_confirmation_required":
        raise ValueError("live_price_stock_not_verified")
    if raw["handoff_state"]!="manual_no_verified_receipt":
        raise ValueError("handoff_not_verified")
    live=raw["live_enabled"]
    if type(live) is not bool: raise ValueError("live_flag_invalid")
    if live and (adapter not in IMPLEMENTED_ADAPTERS or adapter not in approved_live_adapters or
                 raw["avatar_mode"]=="interactive_candidate" or raw["catalogue_state"]=="not_configured"):
        raise ValueError("live_adapter_not_approved")
    return SellerProfile(tenant,name,adapter,raw["avatar_mode"],raw["locale"],
                         raw["catalogue_state"],raw["price_stock_state"],raw["handoff_state"],
                         ADAPTERS[adapter],live)
