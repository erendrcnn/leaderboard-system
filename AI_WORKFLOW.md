# AI-Native Development Workflow

This document is a **first-class, reviewable artifact** (RFC §5). It records how AI
tooling was used to build this leaderboard platform, where humans overrode the AI,
and how to audit AI contribution at the line level.

## 1. Tooling

| Tool | Primary use |
| --- | --- |
| **Claude** | Architecture/RFC drafting, the distribution algorithm derivation, schema review, idempotency reasoning |
| **Cursor** | In-editor multi-file refactors, test scaffolding, typed wrappers |
| **GitHub Copilot** | Line-level autocompletion, boilerplate (configs, Dockerfiles, route handlers) |

## 2. Workflow Principles

- **AI proposes, human disposes** — every AI-generated block is reviewed, tested, and annotated before it lands.
- **Prompts & context are version-controlled** — the prompt log below travels with the repo.
- **Provenance is grep-able** — every AI-assisted block carries an inline `// AI-assisted (tool): ...` comment.
- **Correctness over convenience** — money logic, idempotency, and the zero-downtime reset were explicitly human-verified.

## 3. Prompt & Context Management

We keep a chronological prompt log. Each entry records the goal, the context supplied
(the key to good output), the tool, the outcome, and the human action taken.

```text
### PL-001 — Monorepo scaffolding
- Phase        : Phase 0 — Scaffolding + Tooling
- Tool         : Cursor / Copilot
- Goal         : Generate two independent client/server projects + DX tooling
- Context given: RFC §1.1, §6.1 + requested linter/Makefile/pre-commit
- AI output    : package.json, tsconfig, flat ESLint 9 configs, Prettier, Makefile, .pre-commit-config.yaml
- Human action : ACCEPTED; pinned ESLint flat config + eslint-config-prettier last to avoid rule conflicts

### PL-014 — Distribution algorithm
- Phase        : Phase 5 — Worker & Distribution
- Tool         : Claude
- Goal         : Derive a proportional payout formula for ranks 4–100 that conserves the pool
- Context given: RFC §3.2 draft + business rules (20/15/10 + proportional 55%)
- AI output    : inverse-rank linear weights w(r)=(101−r), closed-form ΣW=4753
- Human action : ACCEPTED formula; ADDED integer-cents + largest-remainder rounding the AI omitted
- Verification : unit test asserts Σ payouts === P to the cent (server/test/distribution.test.ts)

### PL-021 — Zero-downtime reset
- Phase        : Phase 5 — Worker
- Tool         : Claude
- Goal         : Reset the leaderboard without exposing an empty board
- Context given: RFC §3.3
- AI output    : initial DEL + repopulate
- Human action : OVERRODE to atomic RENAME leaderboard:next → leaderboard:current inside MULTI

### PL-027 — Real-time transport
- Phase        : Phase 7 — Real-Time Updates
- Tool         : Copilot
- Goal         : Live rank/pool updates at 2M DAU
- Context given: RFC §4.6 transport comparison
- AI output    : WebSockets
- Human action : OVERRODE to SSE + short-interval polling fallback (one-directional, connection-cost analysis)
```

## 4. Where AI Was Used (Phase Map)

| Phase (RFC §7) | AI usage | Primary tool |
| --- | --- | --- |
| RFC / architecture | Draft & critique design, diagrams | Claude |
| Phase 0 — Scaffolding & tooling | Project skeletons, ESLint/Prettier/Makefile/pre-commit | Cursor / Copilot |
| Phase 1 — DB schemas | Draft DDL, migration runner | Claude / Copilot |
| Phase 2 — Seeding | Seed-data generator (500 players) | Copilot |
| Phase 3 — Redis core | Typed ZSET helpers, self-window clamp | Cursor |
| Phase 4 — API + auth | Route handlers, JWT + rotating refresh | Copilot / Cursor |
| Phase 5 — Worker | Distribution formula, idempotency review | Claude |
| Phase 6/7 — Frontend | Components, virtualization, SSE wiring | Cursor / Copilot |
| Tests | Test-case enumeration & scaffolding | Cursor |
| Phase 8/9 — DevOps | Dockerfiles, compose, CI extension | Copilot |

## 5. Human-in-the-Loop Decisions & Overrides

- **Money types:** AI used `float`; human **overrode** to `NUMERIC(20,2)` + integer minor units (cents).
- **Reset strategy:** AI proposed `DEL` + repopulate (empty-board window); human **overrode** to atomic `RENAME`.
- **Real-time transport:** AI defaulted to WebSockets; human **overrode** to SSE + polling fallback (RFC §4.6).
- **Rounding:** AI omitted remainder handling; human **added** largest-remainder reconciliation (leftover → rank 1).
- **Idempotency:** human enforced `UNIQUE(snapshot_id, rank/user_id)` + `ON CONFLICT DO NOTHING` so retried jobs never double-pay.

## 6. Inline Comment Convention

```text
// AI-assisted (Claude): generated the inverse-rank weighting loop below.
// Human override: switched accumulation to integer cents + largest-remainder
//                 reconciliation to guarantee Σ payouts === pool.
```

Grep the codebase for `AI-assisted` to audit AI contribution density at a glance.

## 7. Reflections / What AI Got Wrong

- AI consistently reached for floats and `DEL`-based resets — both correctness hazards caught in review.
- AI under-specified rounding; the human-added largest-remainder policy is now covered by a unit test.
- AI's first ESLint config used the legacy `.eslintrc`; switched to the modern flat config for ESLint 9.
