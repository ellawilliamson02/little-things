# Studio ingestion contract

Studio is an owner-only view in the existing planner. The SQL is a proposed one-time migration after the planner schema. Test on an isolated copy first. Never rerun the planner bootstrap against a live installation. Compare the installed planner_owner function, roles, grants and auth triggers before rollout. After explicit approval, an administrator can add the verified planner owner's UUID to studio_members. The migration enrolls nobody. Keep studio_private outside exposed API schemas.

## Delivering observations

A connected assistant can supply one JSON object per source with fields src, stamp, via, observations and failure. Pass those values as bound parameters to a trusted server-side PostgreSQL client over TLS.

```sql
select studio_private.ingest($1::text,$2::timestamptz,$3::text,$4::jsonb,$5::text);
```

Use a dedicated login with studio_writer membership only, provisioned separately. Check inherited PUBLIC privileges before granting access. The role cannot read Studio tables, enroll users or alter planner data. Never use a browser, a public repository, an assistant prompt or a public webhook as the credential store. No external receiver is enabled by this migration.

* stamp is the UTC collection timestamp with offset. day is YYYY-MM-DD in America/Los_Angeles. Every observation needs day, kind and entity. All quantities are nonnegative integer counts or null. Omitted fields become null. Send complete rows, no user records, email, answers, captions, checkout identifiers or raw errors.
* The daily key is src, kind, entity, day. Newer full observations replace the same day. A retry with the same stamp is a no-op for metrics. Store a new post or form snapshot each Pacific day. Never synthesize previous observations from current totals.
* On success send a nonempty observations array and null failure. On partial fetch, missing pages, unexpected nulls from a failed request or invalid data, discard the incomplete source batch. Call again with an empty array and one failure code from authorization, rate limit, incomplete, invalid data or source unavailable. This only updates status. Run each source independently.

| src and via | kind | entity and additional fields |
| --- | --- | --- |
| instagram or tiktok, metricool_mcp | account | Brand ID. followers is an end-of-period reading. views, reach, visits (profile), gained and lost are daily. Preserve gaps. |
| instagram or tiktok, metricool_mcp | post | Platform post ID. Canonical https url, published (Pacific date), format (Video, Slideshow or original format). Lifetime views, reach, likes, comments, shares, saves, follows (attributed). |
| tally, tally_mcp or tally_api | form | Published form ID, title, cumulative views, starts, completed. Completion rates are computed separately per start and per view. |
| tally, tally_mcp or tally_api | signups | Published form ID, title, daily completed count. |
| stripe, stripe_api | sales | Stable product ID within a single payment mode and currency, title, mode (payment or subscription), currency (uppercase two-decimal currency), orders, gross and refunds in minor units except orders. Namespace entity by mode and currency if a product can have multiple. |

## Collection and scheduling

Run a private worker daily after Pacific midnight using a timezone-aware scheduler. Reconcile prior account days and recent Tally trends. Fetch today's cumulative social counts for every tracked post still visible to the provider. Recompute affected Stripe charge cohorts on refunds. Report missing coverage rather than zeros. Poll freshness independently so a stopped worker is visible. On the first two unattended runs verify refresh-token rotation, pagination, actual timestamps and counts through an authorized reader.

* [Metricool MCP](https://help.metricool.com/how-to-connect-metricools-mcp-eqp9h) supports Free subject to [plan limits](https://help.metricool.com/mcp-limits-and-plan-requirements-h72jg). [OAuth discovery](https://ai.metricool.com/.well-known/oauth-authorization-server) advertises authorization code, S256, refresh_token and mcp:read. Register a separate client and complete consent. Verify actual refresh issuance, rotation and analytics access before relying on it. The Advanced API token path is separate. Check available metric IDs per connector before reading evolution, feed, reels and TikTok posts. Publication windows do not reconstruct historical views. Use provider dates with the brand set to Pacific. Keep unavailable TikTok attributed follows null.
* [Tally API](https://tally.so/help/api) and [webhooks](https://tally.so/help/webhooks) are free. Page through published forms and use totals and available aggregate insights. The MCP may expose metrics unavailable to a REST client. Verify parity before switching. For optional events validate Tally-Signature against the body, avoid payload logs and trigger an aggregate re-read. [Hidden fields](https://tally.so/help/hidden-fields) can receive product and UTM parameters from links after form-owner approval. Treat them as untrusted.
* [Stripe Checkout](https://docs.stripe.com/api/checkout/sessions/list) totals require completed paid payment-mode sessions reconciled to successful captured charges. Group by Pacific charge day. Use single-product line items for product attribution. Keep ambiguous baskets separate and never count one order twice. Reconcile successful refunds to original charges. Track paid subscription invoices separately, including renewals. Checkout starts alone cannot represent subscription revenue. Use restricted reads or signed events plus reconciliation.

No schedule, paid plan, production credentials or subscription billing collector is bundled. A worker on an existing always-on host using free entitlements can have zero incremental infrastructure cost within quotas. Verify hosting, provider limits and OAuth support before enabling it.
