# Submission — Ethyca Frontend Take-Home Challenge

> **Wiki & Reflections:** See [`wiki/Home.md`](wiki/Home.md) and [`wiki/Lessons-Learned.md`](wiki/Lessons-Learned.md) for lessons learned on AI, TypeScript/Vite, and Ethyca's take-home challenges.

## 1. What I Built

A TypeScript + React 19 + Vite **Privacy Request Dashboard** backed by the provided `json-server` mock REST API (`/privacy_requests` and `/policies`).

### Key Capabilities
- **Browse, Filter, Search, and Sort**: Split-pane table + detail inspector supporting filters by status (including an "Active" rollup), request type (`access`, `deletion`, `portability`), quick KPI filters for **Overdue** and **Blocked by Deletion** conflicts, full-text search, and sorting by deadline urgency or submission date.
- **Deletion-Blocks-Access Conflict Enforcement**:
  - Pure domain logic (`src/rules.ts`) detects when any `pending` or `in_progress` `deletion` request shares a normalized (trimmed, case-insensitive) email with an `access` request.
  - Surfaces conflicts in three places: a `Blocked` / `Blocks access` badge in the table, a prominent alert banner in the detail panel with one-click navigation to the conflicting request(s), and a disabled **Approve** button on blocked access requests (while still allowing **Deny**).
  - Resolving (approving or denying) the blocking deletion request immediately unblocks the access request.
- **Take Action on Requests**: Reviewers can transition `pending → in_progress` (**Start Review**), **Approve**, or **Deny** via `PATCH /privacy_requests/:id` with guardrails against approving blocked access requests.
- **Submit New Requests**: Modal form (`POST /privacy_requests`) to submit a new request on behalf of an external user, auto-selecting the matching policy and displaying a live inline warning if the email has an active conflicting request.
- **Graceful Handling of Real-World Data Quirks**:
  - `req-007` (`policy_id: null`, `assigned_to: null`): displays "No policy assigned" and "Unassigned" cleanly instead of crashing deadline math.
  - `req-023` (`policy_id: "pol-004"`): detects the dangling policy reference not present in `/policies` and surfaces a clear warning badge.
  - Overdue requests: calculates SLA deadlines dynamically against `policy.deadline_days` and sorts overdue items first by default.
  - Network/API failures: shows a retryable error banner if `json-server` is not running.

### Running Locally
```bash
npm install
npm run dev      # starts json-server (port 3001) + Vite UI (port 5173)
```
Or run tests and build:
```bash
npm run typecheck
npm test
npm run build
```

## 2. Trade-offs
- **Client-side filtering & conflict evaluation**: With ~50 records, computing conflicts and filters client-side gives instant feedback and keeps the UI in sync without extra round-trips. At thousands of records, pagination, server-side search, and a server-side conflict endpoint would be required.
- **No optimistic rollback / React Query**: Used straightforward `fetch` + React state with per-request `busyId` locking to keep dependencies minimal and state transitions easy to trace.
- **Minimal CSS instead of a component library**: Plain CSS variables keep the bundle lean and avoid setup overhead within the 2-hour budget.
- **No confirmation dialog on Approve/Deny**: Omitted to keep triage fast, though production compliance workflows should require a confirmation step and optional denial reason.

## 3. AI Tool Usage
- Used an AI coding assistant to scaffold the Vite/TypeScript setup, draft the split-pane CSS layout, and generate unit test cases for `src/rules.ts`.
- Verified all outputs by reading `generate-db.js` and `db.json` to confirm edge cases (`req-007` null policy, `req-023` missing `pol-004`, `req-009`/`req-010` Jonas Weber conflict pair), running `tsc --noEmit`, running all Vitest unit tests, and verifying the production `vite build`.

## 4. What I'd Do Next
- Add an **audit trail / activity log** (who approved/denied, timestamp, optional denial reason) and confirmation modal for destructive actions like approving a deletion.
- Add **reviewer assignment editing** directly in the detail panel so unassigned requests (`req-007`, `req-016`) can be claimed in one click.
- Add **React Testing Library / Playwright E2E tests** covering the full approve/deny and conflict-unblocking flow against `json-server`.
- Add **keyboard navigation** (`j`/`k` to move through the table, `Esc` to close modals).
