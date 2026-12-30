# Seller receipt ledger — isolated pilot
This module is reusable between businesses. It is not a deployed API or connected CRM. It records the distinction between an independently verified transport delivery and an explicit manager acknowledgement of that delivery.

The existing website creates a cryptographically random reference L-<32 lowercase hex digits> when a positive quantity quote is prepared. Merely preparing, copying, sharing or opening Telegram does not register anything in this ledger.

Integration requirements:
1. Existing authenticated server intake adapter derives tenant from its configuration, never the caller's untrusted JSON. Only after real delivery evidence is verified by the adapter, create an opaque internal event ID (32 lowercase hex digits), call record_verified_delivery. A transport that confirms only server acceptance must not call that delivery.
2. An already-authenticated manager explicitly confirms receipt; derive Principal(tenant, "manager") from the trusted authenticated server session. No user-controlled role or tenant. The record must already have verified delivery. Retried actions return the exact same immutable receipt, including concurrency.
3. Never pass customer contact, message body, chat ID or address into this ledger; actual order documents and customer contact belong in an appropriately access-controlled separate system with consent/retention. No untrusted request logs with payload.
4. Lookup and counts are manager/owner or intake scoped, not public. No endpoint, secret, permissions or network deployment included. A future owner cabinet needs authentication and tenant binding before these counts can be shown. Cross-business tenants are isolated by key and authorization, and the client-side session diagnostic is not the owner cabinet.
5. Do not mark manager receipt, order status or revenue based on test fixtures. The actual corporate bot @TSKGtilebot hosting/authorized intake remains unverified; never replace bot, token or webhook. A real synthetic delivery test with an agreed recipient and permission is separate.

Local verification: python3 -B -m unittest -v (10 suites pass, including 16 concurrent identical acknowledgements, tenant foreign access rejected, unknown delivery rejected, no PII column, persistent identical receipt). Tests use a temporary SQLite file only, never actual customer data or network.
