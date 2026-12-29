# Social board integration

The app uses the existing Supabase session, planner owner check and studio membership. The public client can read Social under RLS and submit revisions and post context. Assistant writes run through a separate server-side adapter. No timer, credentials, memberships or deployment are included.

## Install in approved staging

1. Check migration history. On a new test database with Supabase Auth, install [planner](supabase/schema.sql), [Studio](supabase/studio.sql), [Social](supabase/social.sql), then [board](supabase/board.sql). Where the first three already exist, review and apply only board.sql. It replaces two functions, adds the note history, private deletion fingerprints and guarded functions. Keep both private schemas outside PostgREST. Do not point this build at a database without the new schema.
2. Use an isolated test member and planner fixture. Run the SQL checks in [social.sql](tests/social.sql) with psql and [board.sql](tests/board.sql). Both roll back. Run npm ci, npm run build, node tests/social.mjs and npm run preview -- --host 127.0.0.1 --port 4367. Run npm test from another shell. The planner suite simulates Auth.
3. Install [the runner schema](supabase/social-runner.sql) once in an approved environment. Supply an independent high-entropy SCRAM password through a secure operation, outside source control. Store only the server-side secret LT_SOCIAL_PASSWORD in the relevant Vercel environment. Do not use the postgres, service_role, studio_writer or authenticated roles. The dedicated login inherits social_assistant and has access to its private OAuth token store. Check role grants and negative access tests on each change.
4. The [MCP endpoint](api/social/mcp.js) registers exactly five operations. The deployed URL is https://little-things-neon.vercel.app/api/social/mcp. Run node tests/mcp.mjs. Check that anonymous requests return a 401 challenge and that the protected resource and authorization server metadata are reachable. The readiness probe at /api/social/oauth?op=ready verifies database privileges without returning records.
5. Connect the private plugin in the ChatGPT account that owns the check-in. If using the custom MCP connection screen, use the endpoint above and OAuth. Authenticate on Little Things and approve only a request you initiated. The first-party consent endpoint verifies a signed Studio login and requires an existing membership. ChatGPT receives separate opaque tokens with access only to Social. Access expires in one hour, refresh rotates on use and expires after 30 idle days. The server stores digests. Disconnect in ChatGPT to stop client use. To revoke server-side grants, an authorized administrator can delete only the relevant partner’s rows in studio_private.mcp_grants. Removing Studio membership also cascades revocation.
6. Verify read_social in a new chat and separately in a scheduled run. A tool connection does not authorize a new schedule or publishing. Preserve manual review for writes until explicitly enabled and tested. Do not accept truncated or model-reconstructed packets as source evidence. The adapter validates shape but cannot independently attest Metricool provenance.

## Wire contract

All dates use America/Los_Angeles. Keys for posts are network plus slash plus original string ID. Ideas use UUIDs. Mutations use a fresh request UUID and expected revision, zero on create. Retry identical bodies with the same UUID. Reread on conflict. The exact schema and permission checks live in the linked SQL.

| Operation | SQL function | Input |
| --- | --- | --- |
| read_social | studio_private.social_context(date) | since as YYYY-MM-DD |
| record_social | studio_private.collect(text,timestamptz,jsonb,text) | brand, network, stamp, connectors, optional covers and labels, or failure |
| propose_idea | studio_private.propose(uuid,integer,uuid,jsonb,text) | idea, expected, request, draft, why |
| save_learning | studio_private.learn(text,text,integer,uuid,jsonb) | topic, subject, expected, request, body |
| match_post | studio_private.match_post(uuid,integer,uuid,text) | idea, expected, request, post |

MCP read_social defaults to summary. Select a section and pass nextOffset as offset until it is null. The underlying adapter returns observations, status, calendar (the current board), history, notes and computed learning. Revisions contain idea, revision, changed, human, reason and body. Full history records original wording, edits, ordering, saves, skips, restorations, completion and matching. Deletion removes idea revisions and linked notes, keeping an ID, request token and normalized title digest privately for deduplication. This blocks exact normalized titles, not paraphrases. Avoid copying private wording into unrelated notes.

The two partner-only functions are public.social_edit(i,expected,token,draft,why) and public.social_context_note(s,expected,token,b). The latter accepts the post key and a JSON body with summary. Assistant notes cannot impersonate partner context. Human revisions lock the suggestion. Enrichment uses a separate note tied to an unclassified revision. An exact partner-entered publishedUrl can be matched after stripping query and trailing slash. Ambiguous titles or similar themes never qualify. Partners can also select a publication under Made.

## Examples

These are illustrative requests, not records to import. Replace IDs and revisions with actual read results.

~~~json
{"since":"2026-07-01"}
~~~

~~~json
{"idea":"c0c4e67e-e05f-4f43-a734-ccdca1c65330","expected":0,"request":"9f1b63e3-398d-40d6-827f-c50a0e1b74df","why":"Try a low-effort contrast test","draft":{"title":"Which pocket disappears?","concept":"Lay two paper pockets over a striped shirt.","format":"Slideshow","purpose":"Creative taste","reason":"A mismatched stripe makes the decision visible immediately.","status":"suggested","rank":"125"}}
~~~

Draft fields are strings. AI requires title, concept, purpose, reason and suggested status. Optional fields include secondary, day, platform, format, direction, hook, progression, payoff, effort, image, link and rank. Lower rank comes first. Use the exact purposes in [social.js](src/social.js). Human statuses are suggested, approved (saved), skipped and completed. Only a partner may delete. Skip reasons are optional.

~~~json
{"topic":"enrichment","subject":"ec861c8c-0970-4bde-ab4e-4c2f9380db64","expected":0,"request":"6b6f3c88-024e-44e6-924a-f51bc4fc154b","body":{"expectedIdea":1,"purpose":"Creative taste","summary":"Try two paper swatches in daylight."}}
~~~

~~~json
{"topic":"analysis","subject":"tiktok/123456789","expected":0,"request":"91f46881-3f36-42e8-8909-315afbb14af7","body":{"summary":"One printed swatch beside a sleeve.","inspected":"caption and cover","confidence":"low","purpose":"Process and anticipation","subject":"fabric","hook":"stripe close-up","visual":"side by side","format":"Video","narrative":null,"payoff":null,"series":null,"appeal":"Seeing a decision take shape"}}
~~~

An insight uses the source post as subject and requires body.idea pointing to an active idea, plus body.summary. For research use a stable topic slug, summary, URL, checked date and evidence class. For experiment use a stable slug, summary, idea UUID, post key, outcome, next test and sample size. Keep uncertain fields null.

~~~json
{"idea":"ec861c8c-0970-4bde-ab4e-4c2f9380db64","post":"tiktok/123456789","expected":2,"request":"0452fc0a-766f-4820-a5dd-89bd2907160c"}
~~~

## Source import

Request each connector separately, using the columns in [metricool.mjs](scripts/metricool.mjs). Evolution must also return evdate. Preserve strings for large IDs. Supply one headers entry with columns and rowCount, and rows matching those columns. Verify every page, including empty Stories. Record periodStart, periodEnd and definition on each packet. Stamp is the actual UTC observation instant. Never restamp cached data. Use the original stamp on retries. A stale duplicate can submit rows without changing any observations. Check status and observed times after writing.

~~~js
await tools.record_social({
  brand: "9167084", network: "tiktok", stamp: observedAtUTC,
  connectors: { TKEV: accountPacket, TKPO: videoPacket }, labels, covers
})
await tools.record_social({
  brand: "9167084", network: "instagram", stamp: observedAtUTC,
  connectors: { IGEV: evolution, IGPO: feed, IGRE: reels, IGST: stories }
})
~~~

Only the trusted adapter accepts the optional covers and labels maps. Omit both for MCP calls. Only include verified labels by post ID with purpose, optional secondary and confidence. Covers are stripped, base64 WebP under 60,000 characters keyed by ID. Do not persist signed URLs. On missing or invalid pages call record_social with only brand, network, stamp and failure. Allowed values are authorization, rate limit, incomplete, invalid data and source unavailable. Do not send error bodies. Failure retains prior success. Account rows use reporting day and posts use observation day. One latest reading per key per day is retained.

TKEV02 describes videos published during the period. TKEV12 measures video views during it. TKPO23 is eligible only for Business publications from 2026-11-19. TKPO9999 began including saves then. Compute a consistent response rate from likes, comments and shares per 1,000 views across all dates. Keep saves separate. Withhold zero reach conflicting with views. Keep TKPO13 raw until the scale is verified. IGEV07 is deprecated. Use IGPO29 only for feed attribution. Never attribute account growth to a TikTok. Do not sum reach or follower balances.

## Reviewing suggestions

Save and Skip advance the ranked queue after social_edit confirms a human revision. Saved Ideas replays Saved and Unsaved decisions and earlier approvals across workflow changes. Skip defaults to Not my style. The Skipped tab lets the partner refine that feedback or restore the idea.

At an authorized idea check-in, read the learning section through its last page. Use prefer and avoid as creative feedback, respecting timing and effort notes. Use outcomes only for audience evidence. suggestionQueue.refill counts how many new ideas would bring the untouched reserve back to three. Use distinct concepts for refills. The browser draws from existing suggestions and has no assistant write credentials.

## Reload on the live site

Ideas requests up to three new suggestions. The authenticated server reads shared Social history and only proposes new IDs at revision zero. It sends original AI titles, format and purpose, current feedback and anonymous performance measurements to GPT via Vercel AI Gateway. No planner records or human drafts are included. If Gateway is unavailable it selects unused studio prompts. A later human skip cancels any earlier save. Restoring a skip does not silently save it.

On Insights or Posts, choose Reload and then Connect Metricool on the first visit. The site requests read-only Metricool OAuth access on this device, separate from ChatGPT. The callback is /api/social/refresh on the production origin. Encrypted, short-lived authorization state and a member-bound session use Secure HttpOnly cookies. The connection may need renewing when cookies expire. A successful return starts the import. Reload requests the last 60 Pacific calendar days for brand 9167084 and validates the timezone and both profiles. The adapter validates complete packets per network, timestamps each collection at receipt and checks the resulting sync status. A network failure leaves its last good import available. No scheduler is installed.

Run node tests/refresh.mjs for adapter and suggestion checks. Authenticated end-to-end imports require a member and their Metricool consent.
