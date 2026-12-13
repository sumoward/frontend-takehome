---
title: "Lessons Learned — Ethyca Frontend Take-Home (Privacy Request Dashboard)"
company: ethyca
repo: sumoward/frontend-takehome
upstream: ethyca/frontend-takehome
role: "Frontend Engineer (TypeScript)"
languages:
  - TypeScript
  - JavaScript
  - CSS
stack:
  - React 19
  - Vite 6
  - Vitest 3
  - json-server
challenge_type: frontend-workflow
updated: 2026-12-13
tags:
  - coding-test
  - lessons-learned
  - ai
  - ethyca
---

# Lessons Learned — Privacy Request Dashboard (`frontend-takehome`)

## What We Learned About AI

- **Reading generator scripts beats reading only generated JSON.** Inspecting `generate-db.js` (not just the committed `db.json` snapshot) revealed the real conflict pair (`req-009` and `req-010` both belonging to Jonas Weber, `j.weber@example.com`, regenerated on `postinstall`), plus inline author comments flagging intentional edge cases (`req-007` with `policy_id: null` and `assigned_to: null`, `req-023` with dangling `policy_id: "pol-004"`, and overdue requests). Without reading the generator, an AI working from `db.json` alone would miss the conflict pair!
- **Typecheck catches small scaffolding omissions immediately.** Using `import.meta.env.VITE_API_URL` in `src/api.ts` failed `tsc --noEmit` (`TS2339: Property 'env' does not exist on type 'ImportMeta'`) until `src/vite-env.d.ts` (`/// <reference types="vite/client" />`) was added. Always run `tsc --noEmit` as a hard gate after AI scaffolding.
- **Explicit AI disclosure is now part of modern hiring rubrics.** Unlike older Ethyca take-homes, `frontend-takehome` explicitly asks candidates in `SUBMISSION.md` how they used AI tools, what worked, what didn't, and how they verified the output. Keeping pure business rules (`src/rules.ts`) decoupled and unit-tested (`src/rules.test.ts`) gives concrete, auditable verification rather than hand-waving.

## What We Learned About the Languages & Stack

- **CommonJS + ESM coexistence in Node/Vite projects needs care.** The starter repo's `generate-db.js` uses CommonJS (`require("fs")`), so setting `"type": "module"` in `package.json` would have broken `postinstall` and `prestart`. Leaving `package.json` in CommonJS mode and naming the Vite/Vitest config `vite.config.mts` let both `node generate-db.js` and ESM Vite 6 coexist cleanly.
- **Discriminated unions make UI edge-case rendering impossible to forget.** Modeling `DeadlineState` as a 5-variant discriminated union (`missing_policy` with `reason: 'none' | 'not_found'`, `resolved`, `overdue`, `due_soon`, `on_track`) forced both the table and the detail panel to handle null policies (`req-007`) and broken foreign keys (`pol-004`) explicitly without null-dereference bugs.
- **Bidirectional conflict visibility improves UX over one-way checks.** Implementing both `getBlockingDeletionRequests` (on access requests) and `getBlockedAccessRequests` (on active deletion requests), with case-insensitive trimmed email normalization and clickable cross-navigation, turns a single business rule into a coherent reviewer workflow.

## The Nature of These Coding Tests

- **Time-boxing (2 hours) tests prioritization and ruthless scoping.** This newer Ethyca challenge explicitly says "Prioritize working software over polish. Document trade-offs you made." Spending 20 minutes on clean domain rules + edge-case handling + clear conflict surfacing beats spending 90 minutes on custom animations or authentication that the prompt explicitly marks out of scope.
- **Business-rule enforcement must be both visible and enforceable.** Disabling the Approve button on blocked access requests is necessary, *and* guarding inside `handleUpdateStatus` ensures the invariant cannot be bypassed even if a UI state lags. Meanwhile, keeping **Deny** enabled reflects real compliance logic (you can deny a blocked access request without waiting on the deletion).
- **Relative-date seeding is a great benchmark pattern.** `generate-db.js` computes `submitted_at` relative to today so "overdue" items stay overdue months later — a subtle detail worth respecting by keeping `postinstall` and `prestart` intact.

## Key Takeaways for Future Challenges

1. Always inspect seed/generator scripts (`generate-db.js`), not just committed fixture snapshots.
2. Encode messy real-world states (null FKs, dangling FKs, overdue SLAs) as TypeScript discriminated unions.
3. Keep `package.json` module semantics compatible with existing starter scripts (`vite.config.mts` avoids breaking CommonJS helpers).
