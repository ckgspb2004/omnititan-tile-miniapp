# Sales pilot contract v1
## Separation
sales-core.js is reusable, browser memory only; accepts tenant and adapter slugs (1–48 lowercase letters, digits, hyphen, starts with letter).
sales-tile-adapter.js renders the local status from client-observed events and
Maria's existing tile UI calls its hooks. The core has no catalogue, lead contact,
room, networking, storage, cookies, or provider dependency. No export by default.

A session ID is a fresh cryptographic random 128-bit lowercase hex string generated
on each page lifetime, not a persistent person/device identifier. Stable event_id
is session_id + ":" + kind. sequence is 1..6; each kind emitted once; retries do not
inflate stage counts. This is coverage of one page visit, not aggregated analytics.

Fields schema_version=1, event_id, session_id, tenant_id, adapter_id, kind,
sequence, source="client_observed"; additionally lead_ref for lead_* events.
Lead reference is "L-" + session_id. It is written visibly into the quote only
when product quantities are positive and a request is prepared. Contact input stays
in the existing user-controlled copy/share text and is never observed by this module.

| Event | Evidence |
|---|---|
| consultation_started | User submits a question, selects material, or explicitly enables voice |
| visualization_completed | Existing renderer completes and at least one selected verified tile layer has geometry and loaded texture, no missing/failed case |
| estimate_viewed | User opens estimate tab or requests calculation, with positive chosen-product quantity |
| lead_prepared | User prepares quote with positive chosen-product quantity |
| lead_copied | Clipboard write for valid contact succeeds; not delivery |
| lead_share_completed | Browser's share promise resolves; not delivery or confirmation |

The ledger's receipt and order fields are null, state "not_connected". A future
server must validate tenant, lead reference and authenticated manager confirmation,
provide immutable receipt ID and idempotency, and distinguish received from verified
order. Never accept browser-provided receipt/order, clipboard action, share result,
opening Telegram, or contact-field completion as receipt. The UI explicitly displays
unconnected receipt/orders; revenue/conversion/CPA are not measured. This pilot
does not implement transport or server-side persistence and does not claim owner-only
authorization for the client-visible diagnostic view. It is hidden by default and revealed only with the explicit QA link query sales_debug=1; this is not authentication.

Any future aggregate analytics requires separately approved consent and privacy policy; no consent tracker, customer identifiers, aggregation or analytics networking is deployed here.

No actual test contact or external outbound communication.
