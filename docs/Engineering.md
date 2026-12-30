# Hand Help engineering guide

## Responsibility map

| File | Responsibility |
|---|---|
| auth.mjs | Per-view session, demo identities, SMS and OAuth verification |
| app.mjs | DOM buttons, edit and confirmation dialogs, local keypad and draft state |
| ui.mjs | Shared V3 drawing functions and hit areas for both roles |
| client.mjs | One event stream per open view, stale response filtering, bounded POST, busy guard |
| contract.mjs | Stage order, action names, field limits, sample fields and command builder |
| server.mjs | Local HTTP routes, static allowlist, host and origin checks, stream lifetime |
| tasks.mjs | State rules, assignment, receipt handling, code checking and actor-specific views |
| store.mjs and schema.sql | Prepared statements, transaction boundaries and relational constraints |

## API v1

Actor is customer, runner or runner2. Each is a view slot. The server resolves its HttpOnly session cookie to a user. Login and verification sessions live in process memory. Sign in again after restart. GET /v1/{actor}/state returns a snapshot. GET /v1/{actor}/events emits the current snapshot immediately and on each committed command. It sends comment heartbeats every 20 seconds. Native EventSource reconnects automatically. POST /v1/{actor}/commands expects application/json and the same local Origin as the app. The request limit is 4096 decoded characters. See openapi.json for importable endpoint definitions.

For a fresh database, a customer may create a request even with no runner online. Use the latest version from the view. Every action includes a unique requestId. Never reuse a requestId for a different intent. Repeating a previously committed action with the same actor and key returns the current state without applying the change again. The original payload is not retained. The first committed request wins. A timeout may have committed, so check the stream or GET before retrying.

    {"requestId":"customer-0001","action":"create","version":0,"id":null,
     "input":{"pickup":"Magunta Layout","pnote":"Gate 2","drop":"Dargamitta",
     "dnote":"First floor","item":"Envelope","note":"Collect at reception"}}

| Actor | Action | Requirement | Result |
|---|---|---|---|
| Runner | online / offline | No active offer, task or receipt | Sets availability |
| Customer | create | No active task or open receipt | Searching |
| Customer | cancel | Searching, Assigned or At pickup | Withdraws pending offer and closes task |
| Offered runner | skip | Searching | Offline, next free runner offered |
| Offered runner | review | Searching | Records review for this offer and updates customer |
| Assigned runner | release | Assigned or At pickup | Runner goes offline and dispatch restarts with a new code |
| Offered runner | accept | Reviewed, unexpired offer | Assigned |
| Assigned runner | arrive | Assigned | At pickup |
| Assigned runner | collect | At pickup | Collected |
| Assigned runner | reach | Collected | At drop |
| Assigned runner | deliver | At drop, input.code is a four-digit string | Delivered |
| Either participant | dismiss | Their own delivered receipt | Clears only that receipt |

Send id equal to the visible task ID, otherwise null. Input defaults to an empty object for status steps. Successful commands return {state}. Status 400 means invalid input format, 403 demo access guard, 404 unknown route, 405 wrong method, 409 stale or invalid transition, 413 oversized request, 422 field or code mismatch and 429 temporary hold. Failed codes persist a revision and return {state,error}. Every fifth failure starts a 30-second hold. The API does not log attempted digits. The generated code exists in local SQLite until closure. A new task can randomly receive the same four digits.

## Relational model and concurrency

Users carry role and name. Runners extend users with a unique vehicle and availability. Each task owns its address and parcel text so subsequent edits cannot change an existing job. A reviews row records when the runner opened an offer. Each offer expires after 45 seconds while pending. The server checks on stream ticks and requests. Each offer belongs to one runner and one task. A skip closes one offer and may open the next in the same transaction. Events retain actor, request ID, command and epoch milliseconds. Use Asia/Kolkata for IST presentation. Receipts are optional per-user pointers to delivered tasks. A new pending offer takes priority over a runner's previous receipt. The old task is retained.

BEGIN IMMEDIATE serialises writers. Partial unique indexes enforce one active job per participant and one pending offer per task or runner. The application also checks eligibility before dispatch. The global event sequence is the revision. This intentionally favours a small demo. A change in another view may invalidate an otherwise valid command. Each client gets its own filtered snapshot after a write. A single process owns the streams. Before supporting real concurrency, use per-task revisions and scoped subscriptions, with transactional assignment across workers and an outbox if required. Do not reuse the local actor routes as authentication.

## Device acceptance checklist

- View both apps after a fresh launch. Check long landmarks via Details, text contrast, tap targets, font scaling and the Android keyboard.
- Change parcel instructions. Confirm that a rejected blank edit creates no task.
- Cancel before acceptance and verify the stale offer disappears. Repeat with a second runner and Skip.
- Restart the backend after collection. Confirm the same task returns on both devices and a double tap cannot advance it twice.
- Enter a wrong code, then the correct code. Confirm delivery in both views. No code should appear in runner data or after closure.
- Test USB disconnect, reconnection, rotation and background resume. Check that no blank screen persists after relaunch.
- Record measured input latency and status update delay on budget Android hardware. No performance result has been inferred from desktop tests.

## Decision log

For this local milestone Node and SQLite remove service setup. Shared Android WebViews keep the UI consistent with the Mac browser. The trade-off is dependence on a reachable local server and current WebView. The renderer uses a canvas with HTML hit targets, so accessibility, responsive typography and screen reader testing are open items. Real GPS, live provider validation, translation, scheduling and nearest-runner selection are separate work. Pricing remains deferred. Hosting, deployment, cloud services, monitoring, alerting and automated crash collection belong after the MVP.

## What the customer sees

```mermaid
stateDiagram-v2
    [*] --> Searching
    Searching --> Offered : Runner available
    Offered --> Reviewing : Open request
    Reviewing --> Assigned : Accept
    Offered --> Searching : Skip or expire
    Reviewing --> Searching : Skip or expire
    Assigned --> Searching : Release
    Assigned --> Collected : Arrive and collect
    Collected --> Delivered : Reach drop and verify
```

Searching, Offered and Reviewing share the stored Searching status. The customer can cancel at any point before collection, including when the runner has arrived. Cancellation removes the pending offer and code in the same transaction. If collection commits first, cancellation fails and the interface refreshes. After collection, returns and failed delivery support still need a separate process.
