# RFC: Scalable Gaming Leaderboard & Weekly Prize Distribution Platform

> **Technical Design & Development Roadmap (Architectural Blueprint)**

| Field | Value |
| --- | --- |
| **RFC Title** | AI-Native Scalable Leaderboard with Weekly Prize Distribution |
| **Author Role** | Principal Cloud & AI-Native Full Stack Architect |
| **Context** | Technical assessment - "AI-Native Full Stack Developer" @ Panteon |
| **Status** | Draft - Pre-Implementation Blueprint |
| **Document Type** | RFC / Technical Design Document |
| **Scope** | **Architectural blueprinting, structural planning, and evaluation-criteria mapping ONLY. This document deliberately contains NO application code. All schemas, command patterns, and formulas are presented strictly as design illustration / pseudocode to guide the subsequent implementation phase.** |

---

## Scope & Non-Goals

**In scope:** Target architecture, database strategy, worker and distribution design, frontend virtualization, AI-native workflow framework, DevOps plan, roadmap, and visual diagrams.

**Out of scope:** Runnable code, production source files, migrations, or tests. This RFC is a blueprint. Code snippets here are **illustrative pseudocode** to clarify architectural decisions.

---

## Table of Contents

1. [Architecture & Stateless Design](#1-architecture--stateless-design)
2. [Data Engineering & DB Strategy](#2-data-engineering--db-strategy)
3. [Worker Architecture & Algorithms](#3-worker-architecture--algorithms)
4. [Frontend & Component Strategy](#4-frontend--component-strategy)
5. [AI-Native Workflow Strategy (Evaluation Critical)](#5-ai-native-workflow-strategy-evaluation-critical)
6. [DevOps, Containerization & Deployment](#6-devops-containerization--deployment)
7. [Phased Execution Roadmap](#7-phased-execution-roadmap)
8. [Visual Architecture & Diagrams](#8-visual-architecture--diagrams)

---

## Executive Summary

This RFC defines the target architecture for a **real-time gaming leaderboard with automated weekly prize distribution**, engineered for scale:

- **10M** registered players
- **2M** Daily Active Users (DAU)
- Continuous collection of **2% of all in-game weekly earnings** into a shared **Prize Pool**
- End-of-week distribution of the pool to the **Top 100** players (1st = 20%, 2nd = 15%, 3rd = 10%; remaining **55%** distributed proportionally across ranks 4-100 by exact rank)
- **Zero-downtime** weekly reset of the prize pool and leaderboard

The design rests on four key decisions:

1. **Stateless Node.js + TypeScript backend** behind a load balancer to scale horizontally without session affinity.
2. **Polyglot persistence** - **Redis** (Sorted Sets) for O(log N) leaderboard speeds, **PostgreSQL** for ACID financial state, and **MongoDB** for high-volume logs.
3. **Fault-tolerant asynchronous worker** (BullMQ on Redis) for weekly snapshots, payouts, and an atomic leaderboard reset.
4. **AI-native development workflow** treated as a reviewable project artifact.

The remainder of this document details each decision, concluding with Mermaid.js architecture diagrams.

---

## 1. Architecture & Stateless Design

### 1.1 Strict Client/Server Project Separation

The client and server are developed, versioned, built, and deployed as **two fully independent projects**. The recommended structure is a single repository containing two self-contained sub-projects, each with its own `package.json`, build tooling, `tsconfig.json`, lint config, and `Dockerfile`:

```text
leaderboard-platform/
├── client/                 # React + TypeScript SPA - independently buildable & deployable
│   ├── package.json
│   ├── tsconfig.json
│   └── Dockerfile
├── server/                 # Node.js + TypeScript API + worker - independently buildable & deployable
│   ├── package.json
│   ├── tsconfig.json
│   └── Dockerfile
├── docker-compose.yml      # Local dev orchestration (Redis / PostgreSQL / MongoDB)
└── docs/
    └── RFC.md              # This document
```

**Why separated projects (not a coupled monolith):**

- **Independent deployability** - the static client ships to a CDN; the API tier scales as containerized replicas. Their release cadences and scaling profiles are decoupled.
- **Clean contract boundary** - the only coupling is a versioned HTTP/JSON (and SSE) API contract. This enforces good interface hygiene and is exactly the "separate projects" structural constraint the assessment requires.
- **Independent CI lanes** - client and server pipelines run, cache, and fail independently.

> The team may alternatively use two physically separate repositories; the architectural contract is identical. A single repo with two isolated projects is recommended for assessment reviewability while still satisfying "client and server code MUST be housed in separate projects."

### 1.2 End-to-End Data Flow for 2M DAU

```text
[ Client: PC Browser / Mobile Browser ]
            │  HTTPS (REST for commands, SSE for live rank updates)
            ▼
[ CDN ]  →  static client assets (cache at edge, instant first paint)
            │
            ▼
[ Load Balancer / API Gateway ]  (TLS termination, rate limiting, round-robin)
            │   fan-out across N stateless replicas
            ▼
[ Stateless Node.js + TypeScript API replicas  ×N (autoscaled) ]
       │                 │                         │
       ▼                 ▼                         ▼
[ Redis ]          [ PostgreSQL ]            [ MongoDB ]
 (hot path:         (durable state:           (high-volume logs:
  leaderboard        users, wallets,           game_logs,
  ZSETs, token       transactions,            system_logs,
  store, BullMQ)     prize_distributions)     earning_events)
            ▲
            │
[ Async Worker replicas (BullMQ consumers) ]  ← scheduled & event-driven jobs
```

**Read/write path rationale:**

- **Hot reads** (Top 100, self-rank, windowed view) are served entirely from **Redis Sorted Sets** in O(log N), never touching PostgreSQL - this is what makes the leaderboard "load instantly" under 2M DAU read fan-out.
- **Authoritative financial state** (wallet balances, the prize pool ledger, payouts) lives in **PostgreSQL**, the single source of truth protected by ACID transactions.
- **Append-only, high-cardinality telemetry** (every earning event, game log, system log) flows to **MongoDB**, which tolerates schema flexibility and write volume without burdening the relational store.
- **The CDN + edge caching** offloads static delivery; the **load balancer** spreads request load uniformly because no replica holds session state.

### 1.3 Stateless Authentication & Session Management

The backend holds **zero in-memory session state**. Any replica can serve any request, which is the precondition for horizontal scaling behind a round-robin load balancer.

**Strategy: JWT access tokens + rotating refresh tokens, with Redis as a shared revocation/refresh store.**

| Concern | Design Decision |
| --- | --- |
| **Access token** | Short-lived (e.g., ~15 min) signed JWT carrying `userId`, `roles`. Verified locally by any replica using the public signing key - **no DB/Redis round-trip on the hot path**. |
| **Refresh token** | Longer-lived, opaque, rotated on each use. Its identifier (`jti`) is stored in **Redis** so it can be revoked/rotated centrally - this is *shared* state, not *per-replica* state. |
| **Logout / revocation** | The refresh token `jti` is deleted (or denylisted) in Redis; access tokens expire naturally within their short TTL. |
| **Why Redis, not in-memory** | Redis is a **shared** store reachable by every replica, preserving statelessness. It is deliberately **not** used for sticky per-connection session data. |
| **Horizontal scaling impact** | Because access-token verification is stateless and local, adding replicas adds capacity linearly with no affinity requirements. |

**Illustrative auth flow (pseudocode - design illustration only):**

```text
POST /auth/login
  → verify credentials against PostgreSQL (users table)
  → issue accessToken (signed JWT, 15m) + refreshToken (opaque, rotated)
  → store refreshToken.jti in Redis with TTL

GET /leaderboard/top         (any replica)
  → verify accessToken signature locally (no shared lookup)
  → serve from Redis ZSET

POST /auth/refresh
  → look up refreshToken.jti in Redis; if present → rotate (delete old, issue new)
  → if absent → reject (revoked / reused)
```

This satisfies the constraint that the architecture **MUST be strictly stateless** while remaining safe for distributed, multi-replica deployment.

---

## 2. Data Engineering & DB Strategy

The platform uses **polyglot persistence**: each database is assigned the workload it is best at. This separation is the backbone of both performance (instant reads) and correctness (ACID money handling).

| Store | Role | Why |
| --- | --- | --- |
| **Redis** | Live leaderboard, self-rank, windowed view, token store, BullMQ queues | In-memory, O(log N) Sorted Sets - the only store fast enough for 2M DAU hot reads |
| **PostgreSQL** | Authoritative financial & identity state | ACID transactions guarantee wallet/payout integrity |
| **MongoDB** | High-volume telemetry & logs | Schema-flexible, write-optimized for append-heavy event streams |

### 2.1 Redis - O(log N) Leaderboard via Sorted Sets

A **Sorted Set (ZSET)** maps each `playerId` (member) to a `score`. Redis maintains members ordered by score, giving **O(log N)** insertion/update and **O(log N + M)** range reads. This is the canonical leaderboard data structure and the reason the UI can "load instantly."

**Key design:** a versioned active key so the weekly reset is an atomic pointer flip (see §3.3):

```text
leaderboard:current     → ZSET of { playerId : score } for the live week
leaderboard:next        → ZSET being warmed for the upcoming week (during reset)
prizepool:current       → STRING/FLOAT accumulator for the 2% weekly pool
```

**Command patterns (illustrative - design only):**

```text
# Score write on every earning event - O(log N)
ZINCRBY leaderboard:current  <delta>   <playerId>     # increment a player's weekly score
ZADD    leaderboard:current  <score>   <playerId>     # set/initialize a score

# Top 100 (highest scores first) - O(log N + 100)
ZREVRANGE leaderboard:current 0 99 WITHSCORES

# Self rank (0-indexed from the top) - O(log N)
ZREVRANK  leaderboard:current <playerId>

# Self score - O(1)
ZSCORE    leaderboard:current <playerId>

# "3 above / self / 2 below" localized window when player is outside Top 100 - O(log N + 6)
#   given selfRank = ZREVRANK(...), request the 6-row window:
ZREVRANGE leaderboard:current  (selfRank - 3)  (selfRank + 2)  WITHSCORES
#   clamp the lower bound at 0 if the player sits near the top of the outside-100 region.
```

**Serving the UI/UX requirement in one round-trip:** the API issues a Redis pipeline/`MULTI` combining `ZREVRANGE 0 99` (Top 100) with the self-window (`ZREVRANK` then a windowed `ZREVRANGE`). If `selfRank <= 99`, the self-window is omitted because the player is already in the Top 100; otherwise the 6-row localized view is appended.

### 2.2 PostgreSQL - Relational Schema for Persistent State

PostgreSQL is the **single source of truth for money and identity**. All prize credits happen inside a single ACID transaction so a partial/failed distribution can never corrupt balances.

**Schema sketch (illustrative DDL - design only):**

```text
users
  id            BIGINT      PK
  username      TEXT        UNIQUE NOT NULL
  country       TEXT
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()

wallets
  id            BIGINT      PK
  user_id       BIGINT      FK -> users(id)  UNIQUE
  balance       NUMERIC(20,2) NOT NULL DEFAULT 0   -- never floats for money
  updated_at    TIMESTAMPTZ NOT NULL

transactions                                  -- append-only ledger
  id            BIGINT      PK
  wallet_id     BIGINT      FK -> wallets(id)
  type          TEXT        CHECK (type IN ('earning','prize_payout','pool_contribution'))
  amount        NUMERIC(20,2) NOT NULL          -- signed
  ref_id        BIGINT                          -- links to prize_distributions / earning batch
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()

weekly_snapshots                              -- immutable record of each closed week
  id            BIGINT      PK
  week_no       INT         UNIQUE NOT NULL
  prize_pool    NUMERIC(20,2) NOT NULL
  snapshot_at   TIMESTAMPTZ NOT NULL
  status        TEXT        CHECK (status IN ('snapshotting','distributing','done'))

prize_distributions                           -- one row per paid rank, audit-grade
  id            BIGINT      PK
  snapshot_id   BIGINT      FK -> weekly_snapshots(id)
  user_id       BIGINT      FK -> users(id)
  rank          INT         NOT NULL            -- 1..100
  amount        NUMERIC(20,2) NOT NULL
  UNIQUE (snapshot_id, rank)                    -- idempotency guard
  UNIQUE (snapshot_id, user_id)
```

**Integrity notes:**

- Money columns use `NUMERIC`, never floating point.
- The distribution runs as: `BEGIN → insert prize_distributions rows → UPDATE wallets balances → insert transactions → mark snapshot 'done' → COMMIT`. Either everything commits or nothing does.
- `UNIQUE (snapshot_id, rank)` and `UNIQUE (snapshot_id, user_id)` make re-runs **idempotent** - a retried worker job cannot double-pay.

### 2.3 MongoDB - Document Schema for Scalable Logs

MongoDB absorbs the highest-volume, lowest-structure data so it never competes with the financial store for write capacity.

**Collection sketches (illustrative - design only):**

```text
earning_events        // every in-game earning; source for the 2% pool aggregation
  { _id, userId, amount, weekNo, source, ts }

game_logs             // gameplay telemetry, flexible per game mode
  { _id, userId, matchId, eventType, payload: {...}, ts }

system_logs           // worker runs, distribution audit trail, errors
  { _id, level, component, message, context: {...}, ts }
```

**Operational notes:**

- Time-series-friendly indexes on `{ weekNo, ts }` support fast weekly aggregation of `earning_events` when computing the 2% pool contribution.
- TTL indexes on `system_logs` / `game_logs` cap retention and storage growth.
- These collections are **read-mostly for analytics** and never sit on the user-facing hot path, keeping leaderboard latency isolated.

---

## 3. Worker Architecture & Algorithms

### 3.1 Asynchronous, Fault-Tolerant Worker Design (BullMQ on Redis)

Heavy, scheduled, and money-moving work is removed from the request path and handled by a dedicated **worker tier** built on **BullMQ** (a Redis-backed job queue, the standard for Node.js). Worker replicas are separate processes/containers from the API replicas, so the stateless API tier is never blocked by batch work.

**Queues & jobs:**

| Queue / Job | Trigger | Responsibility |
| --- | --- | --- |
| `pool-collection` | Continuous / hourly | Aggregate the **2%** contribution from `earning_events` into `prizepool:current` |
| `weekly-snapshot` | Cron (end of week) | Freeze `leaderboard:current` into an immutable snapshot |
| `prize-distribution` | After snapshot | Compute Top-100 payouts and persist them transactionally |
| `leaderboard-reset` | After distribution commits | Atomic zero-downtime swap to a fresh week |

**Fault-tolerance properties:**

- **Retries with backoff** - each job has bounded exponential-backoff retries.
- **Idempotency** - jobs key off `weekNo`/`snapshotId`; the PostgreSQL `UNIQUE (snapshot_id, rank/user_id)` constraints make re-execution safe (no double payouts).
- **Dead-letter handling** - jobs that exhaust retries land in a failed set for inspection and manual replay; a `system_logs` entry is written for every failure.
- **Atomic state transitions** - `weekly_snapshots.status` (`snapshotting → distributing → done`) acts as a saga state machine so a crashed worker resumes from the correct step instead of restarting a half-completed payout.

### 3.2 Prize Distribution Algorithm

Let **`P`** be the total prize pool for the week (the accumulated 2% of in-game earnings).

**Fixed top-three allocation:**

```text
share(1) = 0.20 · P     # 1st place - 20%
share(2) = 0.15 · P     # 2nd place - 15%
share(3) = 0.10 · P     # 3rd place - 10%
```

The top three consume `0.45 · P`, leaving **`R = 0.55 · P`** to be distributed **proportionally by exact rank** across ranks **4 through 100**.

**Proportional weighting (ranks 4–100):** higher ranks must receive strictly more than lower ranks, "based on their exact rank." We use **inverse-rank linear weighting**:

```text
w(r)  = (101 − r)              for r in 4..100      # rank 4 → weight 97 ; rank 100 → weight 1
ΣW    = Σ_{r=4}^{100} (101 − r)                     # sum of all weights for ranks 4..100

share(r) = R · ( w(r) / ΣW )   = 0.55 · P · ( (101 − r) / ΣW )
```

**Computing ΣW (constant):** the weights for `r = 4..100` are `97, 96, 95, …, 1`, i.e. the integers `1..97`.

```text
ΣW = Σ_{k=1}^{97} k = (97 · 98) / 2 = 4753
```

So the closed form is:

```text
share(r) = 0.55 · P · ( (101 − r) / 4753 )          for r in 4..100
```

**Why inverse-rank linear weighting:**

- It is **strictly monotonic** in rank (rank 4 > rank 5 > … > rank 100), honoring "based on their exact rank."
- It is **simple, transparent, and auditable** - every payout is explainable from a single closed-form expression.
- It **exactly conserves the pool**: `Σ_{r=4}^{100} share(r) = 0.55·P · (ΣW/ΣW) = 0.55·P`, and `0.20 + 0.15 + 0.10 + 0.55 = 1.00`.

**Worked numeric example (`P = 1,000,000`):**

```text
R = 0.55 · 1,000,000 = 550,000          ΣW = 4753

1st  : 0.20 · 1,000,000               = 200,000.00
2nd  : 0.15 · 1,000,000               = 150,000.00
3rd  : 0.10 · 1,000,000               = 100,000.00
4th  : 550,000 · (97 / 4753)          ≈   8,205.34   (largest proportional share)
5th  : 550,000 · (96 / 4753)          ≈   8,120.77
...
99th : 550,000 · (2  / 4753)          ≈     231.43
100th: 550,000 · (1  / 4753)          ≈     115.72   (smallest share)

Σ(ranks 4..100) ≈ 550,000.00   →   grand total = 1,000,000.00  ✓ (pool fully conserved)
```

> **Rounding policy:** compute in integer minor units (e.g., cents) or `NUMERIC`; allocate the unavoidable rounding remainder (largest-remainder method) to rank 1 so the sum of payouts equals `P` to the cent. The chosen policy must be stated in `system_logs` for each distribution for auditability.

**Distribution pseudocode (illustrative - design only):**

```text
function distribute(P, snapshotId):
    top100 = snapshot.ZREVRANGE(0, 99)          # ordered list of (userId, score)
    payouts = []
    payouts[1] = 0.20 * P
    payouts[2] = 0.15 * P
    payouts[3] = 0.10 * P
    R  = 0.55 * P
    ΣW = 4753
    for r in 4..100:
        payouts[r] = R * ((101 - r) / ΣW)
    reconcile_rounding(payouts, P)              # largest-remainder fix → exact sum
    BEGIN TRANSACTION
        for r in 1..100:
            insert prize_distributions(snapshotId, top100[r].userId, r, payouts[r])
            update wallets set balance = balance + payouts[r] where user_id = top100[r].userId
            insert transactions(type='prize_payout', amount=payouts[r], ref=snapshotId)
        update weekly_snapshots set status='done' where id = snapshotId
    COMMIT
```

### 3.3 Zero-Downtime Weekly Reset

The reset must never expose an empty leaderboard to live readers. The mechanism:

1. **Snapshot (immutable):** copy `leaderboard:current` into an immutable snapshot used for the entire distribution. All computation runs against this frozen view, so concurrent gameplay writes do not affect payouts.
2. **Distribute (transactional):** persist all 100 payouts in the single PostgreSQL transaction described in §3.2 (idempotent, all-or-nothing).
3. **Atomic key swap:** pre-build the empty next-week set as `leaderboard:next`, then atomically flip the active pointer:

```text
# Atomic, near-instant rename - readers either see the old or the new key, never nothing
RENAME leaderboard:next  leaderboard:current      # (or flip a pointer key referenced by the API)
SET    prizepool:current 0                         # reset the pool for the new week
```

Because `RENAME` (or a pointer-key flip executed in a Redis `MULTI`) is atomic, there is **no window** where a reader hits an empty or partially-populated leaderboard. New earning events written during the swap land on the fresh week. This delivers the required **zero-downtime weekly reset of both the prize pool and the leaderboard** after distribution completes.

---

## 4. Frontend & Component Strategy

**Stack:** React + TypeScript SPA, built as an independently deployable project (§1.1) and served from a CDN.

### 4.1 Reusable Component Architecture

The UI is decomposed into small, typed, reusable components driven by props - no business logic baked into presentation:

```text
<LeaderboardPage>
 ├─ <LeaderboardHeader weekNo prizePool countdown />
 ├─ <LeaderboardList>                      // virtualized container
 │    └─ <LeaderboardRow rank player score isSelf />   // pure, memoized, reused for every row
 ├─ <SelfRankDivider />                     // visual separator before the localized window
 └─ <SelfWindow>                            // the "3 above / self / 2 below" view
      └─ <LeaderboardRow ... isSelf />       // SAME row component reused - single source of truth
```

`<LeaderboardRow>` is a single, `React.memo`-ized component reused for both the Top 100 and the localized self-window, guaranteeing visual and behavioral consistency and minimizing re-renders.

### 4.2 UI Virtualization (Anti-Freeze)

Rendering 100+ rows (plus the windowed view, and headroom for future larger boards) as real DOM nodes risks scroll jank. We **virtualize** the list with **`react-window`** (or **TanStack Virtual**): only the rows in (and just around) the viewport are mounted; off-screen rows are recycled. This keeps the DOM node count near-constant and **prevents freezing during scrolling** regardless of list length.

### 4.3 State Management

| State type | Tool | Why |
| --- | --- | --- |
| **Server state** (leaderboard, self-rank, pool) | **TanStack Query** | Caching, background refetch, request dedup, stale-while-revalidate → "instant load" feel |
| **UI / client state** (theme, modals, selected tab) | **Zustand** (or React Context) | Lightweight, no boilerplate, no global store ceremony |

Keeping server cache and UI state in separate, purpose-built tools avoids over-engineering while giving the leaderboard snappy, cache-first rendering.

### 4.4 Responsive Design (PC + Mobile)

- **Mobile-first CSS** with fluid breakpoints; the row layout collapses gracefully (e.g., hide secondary columns, keep rank/name/score) on narrow viewports.
- Touch-friendly hit targets and momentum scrolling preserved through the virtualizer.
- The same component tree renders on both PC and mobile - verified against the assessment requirement that the app be **fully responsive and tested for both PC and mobile interfaces** (manual device testing + responsive-mode QA in the roadmap, §7).

### 4.5 UI/UX Behavior - Instant Load + Localized Self-View

- The board **always displays the Top 100**, served from the cached Redis-backed endpoint for an instant first paint (TanStack Query renders cached data immediately, then revalidates).
- If the active user's rank is **outside the Top 100**, the API response includes the localized window (§2.1), and the UI appends `<SelfRankDivider/> + <SelfWindow/>` showing **the 3 players directly above, the user, and the 2 players directly below**.
- If the user is **inside** the Top 100, no extra window is rendered (they are already visible and highlighted via `isSelf`).

### 4.6 Real-Time Rank Updates - Network Strategy

| Option | Fit for this workload | Verdict |
| --- | --- | --- |
| **Short-interval Polling** | Simple, stateless, cache/CDN-friendly; client pulls Top 100 every few seconds | ✅ Excellent baseline at 2M DAU - no persistent connections to maintain |
| **WebSockets** | Bi-directional, persistent; ~2M concurrent sockets is very costly and stateful at the edge | ❌ Overkill - updates are one-directional (server → client) |
| **SSE (Server-Sent Events)** | One-directional server push over HTTP, auto-reconnect, proxy/CDN-friendly | ✅ Ideal for pushing rank/pool deltas |

**Recommendation:** **SSE for live rank/pool push, with short-interval polling as the resilient fallback.** Rationale:

- Leaderboard updates are inherently **one-directional** (server → client), so the bi-directional cost of WebSockets is unjustified.
- At **2M DAU**, holding millions of stateful WebSocket connections imposes heavy memory/connection overhead and complicates the stateless tier; SSE is lighter and rides ordinary HTTP infrastructure (load balancers, CDNs) cleanly.
- Polling degrades gracefully and is trivially cacheable, making it the safe fallback when SSE is unavailable (e.g., restrictive proxies).

---

## 5. AI-Native Workflow Strategy (Evaluation Critical)

> This section is flagged as a **top evaluator priority**. Panteon explicitly assesses a *clearly documented AI-assisted development workflow*. The AI workflow is therefore treated as a **first-class, reviewable project artifact**, not an afterthought.

### 5.1 Documentation Framework (Three Layers)

A single mechanism is insufficient; we document the AI workflow at three complementary layers:

| Layer | Artifact | Purpose |
| --- | --- | --- |
| **1. Narrative** | **`AI_WORKFLOW.md`** (repo root) | The canonical story: which tools, which phases, prompt strategy, my overrides, lessons learned |
| **2. Inline** | **`// AI-assisted:` code comments** | Pinpoint, at the exact line, what AI generated/suggested and what I changed |
| **3. Summary** | **README "AI-Native Development" section** | A short, prominent pointer so reviewers immediately find the AI story |

### 5.2 `AI_WORKFLOW.md` - Proposed Structure

```text
# AI-Native Development Workflow

## 1. Tooling
   - Claude        → architecture/RFC drafting, algorithm design, schema review
   - Gemini        → in-editor multi-file refactors, test scaffolding
   - GitHub Copilot→ line-level autocompletion, boilerplate

## 2. Workflow Principles
    - AI proposes, I dispose (my approval on every merge)
    - Prompts and context are version-controlled (see /docs/prompts or this file)
    - Every AI-generated block is reviewed, tested, and annotated

## 3. Prompt & Context Management
   - How context was assembled (RFC + schema + file excerpts pasted as grounding)
   - Prompt log (chronological, see §5.3)

## 4. Where AI Was Used  (phase-by-phase map, see §5.4)

## 5. My Decisions & Overrides  (see §5.5)

## 6. Reflections / What AI Got Wrong
```

### 5.3 Prompt & Context Management

Prompts are not throwaway. We maintain a **chronological prompt log** so reviewers can see *how* the AI was steered. Each entry records the goal, the context supplied (the key to good output), the tool, the outcome, and my action taken.

**Example prompt-log entry format (illustrative):**

```text
### PL-014  - Distribution algorithm
- Date/Phase   : Phase 5 - Worker & Distribution
- Tool         : Claude
- Goal         : Derive a proportional payout formula for ranks 4–100 that conserves the pool
- Context given: RFC §3.2 draft + business rules (20/15/10 + proportional 55%)
- AI output    : inverse-rank linear weights w(r)=(101−r), closed-form ΣW=4753
- My action : ACCEPTED formula; I ADDED largest-remainder rounding policy AI omitted
- Verification : unit test asserts Σ payouts == P to the cent
```

### 5.4 Where AI Tools Are Used (Phase Map)

| Phase (see §7) | AI usage | Primary tool |
| --- | --- | --- |
| RFC / architecture | Draft & critique design, diagrams | Claude |
| Scaffolding | Generate project skeletons, configs | Gemini / Copilot |
| DB schemas & seeding | Draft DDL, seed-data generators | Claude / Copilot |
| Redis core & API | Boilerplate, typed clients, route handlers | Copilot / Gemini |
| Worker & distribution | Algorithm derivation, idempotency review | Claude |
| Frontend | Component scaffolds, virtualization wiring | Gemini / Copilot |
| Tests | Test-case enumeration & scaffolding | Gemini |
| DevOps | Dockerfile/compose/CI drafts | Copilot |

### 5.5 My Decisions & Overrides

Every AI suggestion passes through my judgment. I explicitly document overrides to demonstrate engineering ownership. Representative examples to be logged:

- **Money types:** AI initially used `float`; I **overrode** to `NUMERIC`/integer-minor-units for financial correctness.
- **Reset strategy:** AI proposed `DEL` + repopulate (causes an empty-board window); I **overrode** to atomic `RENAME`/pointer-flip for true zero-downtime.
- **Real-time transport:** AI defaulted to WebSockets; I **overrode** to SSE + polling fallback given the one-directional, 2M-DAU connection-cost analysis (§4.6).
- **Rounding:** AI omitted remainder handling; I **added** the largest-remainder policy so payouts sum exactly to `P`.

### 5.6 Inline Comment Convention

```text
// AI-assisted (Claude): generated the inverse-rank weighting loop below.
// My override: switched accumulation to integer cents + largest-remainder
//                 reconciliation to guarantee Σ payouts === pool.
```

This convention makes provenance visible at the point of use and is grep-able for a quick audit of AI contribution density.

---

## 6. DevOps, Containerization & Deployment

### 6.1 Containerization Strategy (Docker)

Both projects are containerized independently with **multi-stage builds** to keep runtime images small and secure.

**Client image (illustrative multi-stage sketch - design only):**

```text
# Stage 1 (build): node:lts → npm ci → npm run build  (emits static assets)
# Stage 2 (serve): nginx:alpine → copy build output → serve static SPA
```

**Server image (illustrative multi-stage sketch - design only):**

```text
# Stage 1 (build): node:lts → npm ci → tsc  (compile TS → JS)
# Stage 2 (runtime): node:lts-alpine → copy dist + prod deps → run API
#   the SAME image runs either the API (default cmd) or the worker (override cmd),
#   so API and worker scale as independent replica sets from one artifact.
```

**Local development orchestration - `docker-compose` (illustrative):**

```text
services:
  redis:      image: redis:7         # leaderboard ZSETs, token store, BullMQ
  postgres:   image: postgres:16     # users, wallets, transactions, payouts
  mongo:      image: mongo:7         # game/system logs, earning_events
  server:     build: ./server        # API + worker (depends_on the three stores)
  client:     build: ./client        # SPA dev server
```

This gives any developer (and any reviewer) a one-command local environment (`docker compose up`) with all three databases.

### 6.2 CI/CD Pipeline Plan

**Current baseline (captured from the existing repository `.gitlab-ci.yml`):** the pipeline today only runs security scanning - stages `test` and `secret-detection`, including the `Security/SAST.gitlab-ci.yml` and `Security/Secret-Detection.gitlab-ci.yml` templates. There are **no build, unit-test, or deploy jobs yet.**

**Proposed extension (additive - keeps SAST + Secret Detection):**

```text
stages:
  - install        # cache npm deps for client & server
  - lint           # eslint + tsc --noEmit (client & server, parallel jobs)
  - test           # unit/integration tests  (existing SAST also runs here)
  - secret-detection   # (existing)
  - build          # docker build client & server multi-stage images
  - deploy         # push images + release to the container platform
```

Client and server run as **parallel job lanes** (separate caches, separate failure domains), reflecting the separate-projects structure from §1.1.

### 6.3 Production Deployment to an Accessible Domain

The final submission requires a **working production build reachable at an accessible domain**.

**Recommended topology:**

- **Client SPA** → static hosting / CDN (instant global edge delivery).
- **Server API replicas** + **worker replicas** → a managed container platform (e.g., **Render / Railway / Fly.io / AWS ECS**), the API behind the platform load balancer with autoscaling.
- **Managed data services** → managed **Redis**, managed **PostgreSQL**, managed **MongoDB (Atlas)** - offloading HA/backups to the provider.
- **Domain & TLS** → custom domain with platform-issued TLS; the API is exposed at a stable subdomain (e.g., `api.<domain>`), the SPA at the apex/`www`.
- **Config** → all secrets/connection strings injected as environment variables (never baked into images), preserving the stateless property and twelve-factor configuration.

---

## 7. Phased Execution Roadmap

A chronological, dependency-ordered plan to guide the actual coding. Each phase lists its **objective**, **key deliverables**, and **dependencies**.

### Phase 0 - Project Scaffolding
- **Objective:** Establish the two separate projects and shared tooling.
- **Deliverables:** `client/` (React+TS) and `server/` (Node+TS) skeletons; lint/format/tsconfig; `docker-compose.yml` for local Redis/PostgreSQL/MongoDB; `AI_WORKFLOW.md` initialized.
- **Dependencies:** none.

### Phase 1 - Database Schemas & Migrations
- **Objective:** Stand up persistent structures.
- **Deliverables:** PostgreSQL migrations for `users`, `wallets`, `transactions`, `weekly_snapshots`, `prize_distributions`; MongoDB collection/index setup for `earning_events`, `game_logs`, `system_logs`.
- **Dependencies:** Phase 0.

### Phase 2 - Sample Data Seeding *(explicit requirement)*
- **Objective:** Generate sample data to easily test the leaderboard and distribution logic.
- **Deliverables:** a **seed script** that creates representative players, wallets, and earning events, and populates the Redis leaderboard ZSET with varied scores (enough ranks to exercise Top-100 *and* outside-Top-100 windowing).
- **Dependencies:** Phase 1.

### Phase 3 - Redis Leaderboard Core
- **Objective:** Implement the O(log N) hot path.
- **Deliverables:** ZSET write helpers (`ZADD`/`ZINCRBY`), Top-100 read, self-rank, and the "3 above / self / 2 below" windowed query (§2.1).
- **Dependencies:** Phase 2.

### Phase 4 - Stateless API + JWT Auth
- **Objective:** Expose the leaderboard behind a stateless API.
- **Deliverables:** auth (access + rotating refresh, Redis `jti` store), leaderboard endpoints (Top 100 + conditional self-window in one response), input validation, rate limiting.
- **Dependencies:** Phase 3.

### Phase 5 - Worker: Pool Collection, Distribution & Zero-Downtime Reset
- **Objective:** Implement the weekly money lifecycle.
- **Deliverables:** BullMQ queues; 2% `pool-collection` aggregation; `weekly-snapshot`; `prize-distribution` (20/15/10 + proportional 55% via the §3.2 formula) inside one ACID transaction; atomic `leaderboard-reset` (RENAME/pointer flip); idempotency, retries, dead-letter handling.
- **Dependencies:** Phase 4.

### Phase 6 - Frontend: Reusable Components & Virtualization
- **Objective:** Build the responsive UI.
- **Deliverables:** reusable `<LeaderboardRow>`, virtualized list (`react-window`/TanStack Virtual), TanStack Query data layer, instant-load Top 100, appended localized self-view; responsive layouts.
- **Dependencies:** Phase 4 (API contract).

### Phase 7 - Real-Time Updates
- **Objective:** Live rank/pool updates.
- **Deliverables:** SSE channel for rank/pool deltas with short-interval polling fallback (§4.6).
- **Dependencies:** Phases 5 & 6.

### Phase 8 - Containerization
- **Objective:** Package for deployment.
- **Deliverables:** multi-stage `Dockerfile`s for client and server; verified `docker compose up` full-stack local run.
- **Dependencies:** Phases 6 & 7.

### Phase 9 - CI/CD Pipeline Extension
- **Objective:** Automate quality gates and delivery.
- **Deliverables:** extend the existing SAST + Secret-Detection `.gitlab-ci.yml` with `install`, `lint`, `test`, `build`, `deploy` stages (§6.2).
- **Dependencies:** Phase 8.

### Phase 10 - Cloud Deployment to Accessible Domain
- **Objective:** Ship the working production build.
- **Deliverables:** SPA on CDN, API + worker replicas on the container platform, managed Redis/PostgreSQL/MongoDB, custom domain + TLS, live URL for submission (§6.3).
- **Dependencies:** Phase 9.

### Phase 11 - Validation & Responsive QA
- **Objective:** Verify correctness and UX.
- **Deliverables:** distribution correctness checks (pool conserved to the cent), zero-downtime reset verification, PC + mobile responsive testing, AI-workflow documentation finalized.
- **Dependencies:** Phase 10.

---

## 8. Visual Architecture & Diagrams

The two diagrams below encode the major architectural decisions. Both use fenced ```mermaid blocks with `classDef` styling and render natively in GitHub / GitLab / Bitbucket markdown viewers.

### 8.1 System Context Diagram - End-to-End Flow (2M DAU)

```mermaid
flowchart TD
    subgraph Clients["Clients"]
        PC["PC Browser"]
        Mobile["Mobile Browser"]
    end

    CDN["CDN<br/>(static SPA assets, edge cache)"]
    LB["Load Balancer / API Gateway<br/>(TLS, rate limit, round-robin)"]

    subgraph API["Stateless Node.js + TypeScript API (xN replicas)"]
        A1["API Replica 1"]
        A2["API Replica 2"]
        AN["API Replica N"]
    end

    subgraph Workers["Async Worker Tier (BullMQ consumers)"]
        W1["Worker Replica 1"]
        WN["Worker Replica N"]
    end

    Redis[("Redis<br/>Sorted Sets · token store · BullMQ")]
    Postgres[("PostgreSQL<br/>users · wallets · transactions · payouts")]
    Mongo[("MongoDB<br/>game_logs · system_logs · earning_events")]

    PC -->|HTTPS / SSE| CDN
    Mobile -->|HTTPS / SSE| CDN
    CDN -->|API calls| LB
    LB --> A1
    LB --> A2
    LB --> AN

    A1 --> Redis
    A2 --> Redis
    AN --> Redis
    A1 --> Postgres
    AN --> Postgres
    A1 --> Mongo
    AN --> Mongo

    A1 -. enqueue jobs .-> Redis
    Redis -. dequeue jobs .-> W1
    Redis -. dequeue jobs .-> WN
    W1 --> Postgres
    W1 --> Redis
    WN --> Mongo

    classDef client fill:#E3F2FD,stroke:#1565C0,stroke-width:1px,color:#0D47A1;
    classDef edge fill:#FFF3E0,stroke:#EF6C00,stroke-width:1px,color:#E65100;
    classDef app fill:#E8F5E9,stroke:#2E7D32,stroke-width:1px,color:#1B5E20;
    classDef worker fill:#F3E5F5,stroke:#6A1B9A,stroke-width:1px,color:#4A148C;
    classDef data fill:#FCE4EC,stroke:#AD1457,stroke-width:1px,color:#880E4F;

    class PC,Mobile client;
    class CDN,LB edge;
    class A1,A2,AN app;
    class W1,WN worker;
    class Redis,Postgres,Mongo data;
```

### 8.2 Worker & Distribution Flow - Weekly Prize Distribution + Zero-Downtime Reset

```mermaid
sequenceDiagram
    autonumber
    participant Cron as Scheduler (end of week)
    participant Queue as BullMQ (Redis)
    participant Worker as Distribution Worker
    participant Redis as Redis (Leaderboard ZSET)
    participant PG as PostgreSQL (ACID)
    participant Log as MongoDB (system_logs)

    Cron->>Queue: enqueue weekly-snapshot (weekNo)
    Queue->>Worker: deliver weekly-snapshot
    Worker->>Redis: copy leaderboard:current -> immutable snapshot
    Worker->>PG: INSERT weekly_snapshots(status='snapshotting', prize_pool=P)
    Worker->>Log: log snapshot created

    Note over Worker: Compute payouts (P)<br/>1st=20% · 2nd=15% · 3rd=10%<br/>ranks 4-100: 0.55P · (101-r)/4753
    Worker->>PG: UPDATE weekly_snapshots SET status='distributing'

    rect rgb(232, 245, 233)
    Note over Worker,PG: Single ACID transaction (idempotent via UNIQUE(snapshot_id,rank))
    Worker->>PG: BEGIN
    Worker->>PG: INSERT prize_distributions (rank, user, amount) x100
    Worker->>PG: UPDATE wallets (credit each Top-100 player)
    Worker->>PG: INSERT transactions (type='prize_payout')
    Worker->>PG: UPDATE weekly_snapshots SET status='done'
    Worker->>PG: COMMIT
    end

    rect rgb(243, 229, 245)
    Note over Worker,Redis: Zero-downtime reset (atomic)
    Worker->>Redis: RENAME leaderboard:next -> leaderboard:current
    Worker->>Redis: SET prizepool:current = 0
    end

    Worker->>Log: log distribution complete (audit + rounding policy)
    Worker-->>Queue: ack (on failure: retry w/ backoff -> dead-letter)
```

### 8.3 Authentication & Stateless Session Flow

Three-phase flow:

1. **Login** — credential verification, short-lived Access JWT + opaque Refresh Token issuance
2. **Hot Path** — Access JWT verified locally on each replica; no DB or Redis call required
3. **Token Rotation** — Refresh Token is single-use; a fresh pair is issued on every rotation

```mermaid
sequenceDiagram
    autonumber

    box rgb(15,23,42) Client Side
        participant C as 🖥 Client
    end
    box rgb(30,27,75) API Layer
        participant A as ⚙ API Replica
    end
    box rgb(20,40,20) Data Stores
        participant PG as 🐘 PostgreSQL
        participant R  as ⚡ Redis
    end

    %% ── Phase 1: Login ────────────────────────────────────────
    Note over C,R: Phase 1 · Login & Token Issuance

    C  ->> A  : POST /auth/login { username, password }
    A  ->> PG : SELECT user WHERE username = ? (verify bcrypt hash)
    PG -->> A : user row
    A  ->> A  : Sign AccessJWT  { sub, role, exp: +15m }
    A  ->> A  : Generate opaque RefreshToken (jti = UUID)
    A  ->> R  : SETEX refresh:{jti} 604800 {userId}
    A -->> C  : 200 { accessToken, refreshToken }

    %% ── Phase 2: Stateless Hot Path ───────────────────────────
    Note over C,R: Phase 2 · Stateless Read (No DB Round-trip)

    C  ->> A  : GET /leaderboard/top<br/>Authorization: Bearer &lt;accessToken&gt;
    A  ->> A  : jwt.verify(token, SECRET) — local, O(1), no I/O
    A  ->> R  : ZREVRANGE leaderboard:current 0 99 WITHSCORES
    R -->> A  : [ {playerId, score} × 100 ]
    A -->> C  : 200 { top: [...], weekNo, prizePoolCents }

    %% ── Phase 3: Token Rotation ───────────────────────────────
    Note over C,R: Phase 3 · Silent Token Rotation

    C  ->> A  : POST /auth/refresh { refreshToken }
    A  ->> R  : GET refresh:{jti}
    R -->> A  : userId  (or nil → 401)
    A  ->> R  : DEL refresh:{jti}          %% invalidate old token
    A  ->> A  : Sign new AccessJWT + new RefreshToken
    A  ->> R  : SETEX refresh:{newJti} 604800 {userId}
    A -->> C  : 200 { accessToken, refreshToken }
```

### 8.4 Continuous Pool Collection Flow

```mermaid
sequenceDiagram
    autonumber
    participant GameServer
    participant Mongo as MongoDB (Logs/Events)
    participant Cron as Hourly Scheduler
    participant Queue as BullMQ (Redis)
    participant Worker as Collection Worker
    participant Redis as Redis (Leaderboard/Pool)

    Note over GameServer,Mongo: Continuous Gameplay
    GameServer->>Mongo: Insert earning_event (amount, user, weekNo)

    Note over Cron,Redis: Periodic Pool Aggregation (e.g., Hourly)
    Cron->>Queue: enqueue pool-collection
    Queue->>Worker: deliver pool-collection
    Worker->>Mongo: Aggregate sum of earnings for current week (new since last run)
    Worker->>Redis: INCRBYFLOAT prizepool:current (2% of new earnings)
    Worker-->>Queue: ack
```

### 8.5 Database Entity-Relationship Diagram

```mermaid
erDiagram
    %% PostgreSQL Relational Schema
    users ||--o| wallets : "has"
    users ||--o{ prize_distributions : "receives"
    wallets ||--o{ transactions : "logs"
    weekly_snapshots ||--o{ prize_distributions : "contains"

    users {
        bigint id PK
        string username
        string country
        timestamp created_at
    }
    wallets {
        bigint id PK
        bigint user_id FK
        numeric balance
        timestamp updated_at
    }
    transactions {
        bigint id PK
        bigint wallet_id FK
        string type
        numeric amount
        bigint ref_id
        timestamp created_at
    }
    weekly_snapshots {
        bigint id PK
        int week_no
        numeric prize_pool
        string status
        timestamp snapshot_at
    }
    prize_distributions {
        bigint id PK
        bigint snapshot_id FK
        bigint user_id FK
        int rank
        numeric amount
    }

    %% MongoDB Collections (Represented visually alongside)
    users ||--o{ earning_events : "generates (Mongo)"
    users ||--o{ game_logs : "creates (Mongo)"

    earning_events {
        objectId _id PK
        bigint userId FK
        numeric amount
        int weekNo
        string source
        timestamp ts
    }
    game_logs {
        objectId _id PK
        bigint userId FK
        string matchId
        string eventType
        json payload
        timestamp ts
    }
    system_logs {
        objectId _id PK
        string level
        string component
        string message
        json context
        timestamp ts
    }
```

---

## Appendix - Requirements Traceability

| Requirement | Addressed in |
| --- | --- |
| Strictly stateless backend | §1.1, §1.3 |
| Separate client & server projects | §1.1, §6.1 |
| 10M players / 2M DAU scalability | §1.2, §2.1, §4.6 |
| Redis Sorted Sets O(log N) (Top 100 + self + windowing) | §2.1 |
| PostgreSQL persistent state & transaction integrity | §2.2, §3.2 |
| MongoDB scalable logs | §2.3 |
| 2% weekly pool collection | §3.1 |
| Distribution 20/15/10 + proportional 55% (ranks 4–100) | §3.2 |
| Zero-downtime weekly reset | §3.3 |
| Data seeding | §7 (Phase 2) |
| Instant-load UI + localized self-view (3 above / self / 2 below) | §2.1, §4.2, §4.5 |
| Reusable React components & anti-freeze virtualization | §4.1, §4.2 |
| Responsive PC + mobile | §4.4, §7 (Phase 11) |
| Real-time strategy (Polling vs WS vs SSE) | §4.6 |
| AI-native workflow documentation | §5 |
| Containerization & CI/CD | §6.1, §6.2 |
| Production deployment to accessible domain | §6.3, §7 (Phase 10) |
| Mermaid diagrams (System Context + Worker/Distribution) | §8.1, §8.2 |
