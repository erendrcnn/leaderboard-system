# AI-Native Development Workflow

This document is a **first-class, reviewable artifact** (RFC §5). It logs how AI tools helped build this platform, where I stepped in to override AI decisions, and how to audit AI contributions at the code level.

## Executive Summary: Development Journey

This project started with a long day of arguing about the system architecture with the AI. It was tiring but cool. I went through the plan line by line and told the AI to fix a lot of things. With my experience working on big projects in large companies, I noticed the AI missed some very important parts, so I changed the plan. After that, we wrote the docs/RFC.md file together. Then I let the AI build the code in agent mode using a single-shot prompt, which was fun to watch. Next, I manually tested every user flow myself to make sure the app works without bugs. Finally, I fixed some small things and made the UI look better. It took about 4 days and 20 hours of work, but seeing it all run perfectly feels great.

## 1. Tooling

| Tool | Primary Use |
| --- | --- |
| **Claude** | Architecture and RFC drafting, distribution algorithm design, schema reviews |
| **Gemini** | In-editor multi-file refactoring, test scaffolding, and typed wrappers |
| **GitHub Copilot** | Line-level autocompletion and boilerplate (configs, Dockerfiles, route handlers) |

## 2. Workflow Principles

- **AI proposes, I dispose:** Every AI-generated block is reviewed, tested, and annotated by me before it lands in the codebase.
- **Version-controlled prompts:** The prompt log travels with the repository to preserve context.
- **Traceable provenance:** Every AI-assisted block includes an inline `// AI-assisted (tool): ...` comment.
- **Correctness over convenience:** Critical systems like money logic, idempotency, and zero-downtime resets are explicitly verified by me.

## 3. Prompt & Context Management

We maintain a chronological prompt log. Each entry records the goal, context, tool used, output, and my final action.

```text
### PL-001 - Monorepo scaffolding
- Phase        : Phase 0 - Scaffolding + Tooling
- Tool         : Gemini / Copilot
- Goal         : Generate two independent client/server projects + DX tooling
- Context given: RFC §1.1, §6.1 + requested linter/Makefile/pre-commit
- AI output    : package.json, tsconfig, flat ESLint 9 configs, Prettier, Makefile, .pre-commit-config.yaml
- My action    : ACCEPTED; pinned ESLint flat config + eslint-config-prettier last to avoid rule conflicts

### PL-014 - Distribution algorithm
- Phase        : Phase 5 - Worker & Distribution
- Tool         : Claude
- Goal         : Derive a proportional payout formula for ranks 4-100 that conserves the pool
- Context given: RFC §3.2 draft + business rules (20/15/10 + proportional 55%)
- AI output    : inverse-rank linear weights w(r)=(101-r), closed-form ΣW=4753
- My action    : ACCEPTED formula; I ADDED integer-cents + largest-remainder rounding the AI omitted
- Verification : unit test asserts Σ payouts === P to the cent (server/test/distribution.test.ts)

### PL-021 - Zero-downtime reset
- Phase        : Phase 5 - Worker
- Tool         : Claude
- Goal         : Reset the leaderboard without exposing an empty board
- Context given: RFC §3.3
- AI output    : initial DEL + repopulate
- My action    : I OVERRODE to atomic RENAME leaderboard:next -> leaderboard:current inside MULTI

### PL-027 - Real-time transport
- Phase        : Phase 7 - Real-Time Updates
- Tool         : Copilot
- Goal         : Live rank/pool updates at 2M DAU
- Context given: RFC §4.6 transport comparison
- AI output    : WebSockets
- My action    : I OVERRODE to SSE + short-interval polling fallback (one-directional, connection-cost analysis)
```

## 4. Where AI Was Used (Phase Map)

| Phase (RFC §7) | AI Usage | Primary Tool |
| --- | --- | --- |
| RFC / architecture | Draft & critique design, diagrams | Claude |
| Phase 0 - Scaffolding & tooling | Project skeletons, ESLint/Prettier/Makefile/pre-commit | Gemini / Copilot |
| Phase 1 - DB schemas | Draft DDL, migration runner | Claude / Copilot |
| Phase 2 - Seeding | Seed-data generator (500 players) | Copilot |
| Phase 3 - Redis core | Typed ZSET helpers, self-window clamp | Gemini |
| Phase 4 - API + auth | Route handlers, JWT + rotating refresh | Copilot / Gemini |
| Phase 5 - Worker | Distribution formula, idempotency review | Claude |
| Phase 6/7 - Frontend | Components, virtualization, SSE wiring | Gemini / Copilot |
| Tests | Test-case enumeration & scaffolding | Gemini |
| Phase 8/9 - DevOps | Dockerfiles, compose, CI extension | Copilot |

## 5. My Decisions & Overrides

- **Money types:** AI used `float`; I **overrode** to `NUMERIC(20,2)` + integer minor units (cents).
- **Reset strategy:** AI proposed `DEL` + repopulate (empty-board window); I **overrode** to atomic `RENAME`.
- **Real-time transport:** AI defaulted to WebSockets; I **overrode** to SSE + polling fallback (RFC §4.6).
- **Rounding:** AI omitted remainder handling; I **added** largest-remainder reconciliation (leftover -> rank 1).
- **Idempotency:** I enforced `UNIQUE(snapshot_id, rank/user_id)` + `ON CONFLICT DO NOTHING` so retried jobs never double-pay.

## 6. Inline Comment Convention

```text
// AI-assisted (Claude): generated the inverse-rank weighting loop below.
// My override: switched accumulation to integer cents + largest-remainder
//                 reconciliation to guarantee Σ payouts === pool.
```

Grep the codebase for `AI-assisted` to quickly audit AI contribution density.

## 7. Reflections & What AI Got Wrong

- AI consistently reached for floats and `DEL`-based resets. Both are correctness hazards caught in my review.
- AI under-specified rounding. The largest-remainder policy I added is now covered by a unit test.
- AI's first ESLint config used the legacy `.eslintrc`. This was switched by me to the modern flat config for ESLint 9.
