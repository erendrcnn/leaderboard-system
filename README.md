# Leaderboard Platform — Scalable Gaming Leaderboard & Weekly Prize Distribution

A blueprint for a real-time gaming leaderboard with automated weekly prize distribution, engineered for scale (**10M registered players / 2M DAU**). This repository currently holds the **Technical Design & Development Roadmap (RFC)** that maps out the full architecture *before* implementation begins.

## 📐 Technical Design & Development Roadmap (RFC)

> **➡️ [Read the full RFC: `docs/RFC.md`](./docs/RFC.md)**

The RFC is the primary deliverable. It is an architectural blueprint (not application code) covering every evaluation criterion:

1. **Architecture & Stateless Design** — strict client/server separation, end-to-end flow for 2M DAU, JWT-based stateless auth.
2. **Data Engineering & DB Strategy** — Redis Sorted Sets (O(log N)), PostgreSQL (ACID financial state), MongoDB (high-volume logs).
3. **Worker Architecture & Algorithms** — BullMQ worker, the 20/15/10 + proportional-55% distribution formula, zero-downtime reset.
4. **Frontend & Component Strategy** — reusable React components, UI virtualization, real-time strategy (SSE vs WebSockets vs Polling).
5. **AI-Native Workflow Strategy** — documented AI-assisted development framework (prompt logs, tool map, human-in-the-loop overrides).
6. **DevOps, Containerization & Deployment** — Docker multi-stage builds, CI/CD plan, production deployment.
7. **Phased Execution Roadmap** — chronological development phases from scaffolding to cloud deployment.
8. **Visual Architecture & Diagrams** — styled Mermaid.js System Context and Worker & Distribution Flow diagrams.

## System at a Glance

- **Scale:** 10M registered players, 2M Daily Active Users.
- **Core logic:** automatically collect **2%** of total in-game weekly earnings into a Prize Pool.
- **Distribution:** at week's end, pay the Top 100 — 1st **20%**, 2nd **15%**, 3rd **10%**, and the remaining **55%** proportionally across ranks 4–100 by exact rank.
- **Lifecycle:** zero-downtime weekly reset of the prize pool and leaderboard after distribution.
- **UI/UX:** Instant-load leaderboard always showing the Top 100, plus a localized "3 above / self / 2 below" view. Features a modern glassmorphism aesthetic, real-time dynamic rank-shift animations (including "Epic" glowing podium effects for the Top 3), and custom soft scrollbars for a premium gaming experience.

## Stack

| Layer | Technology |
| --- | --- |
| Backend | Node.js + TypeScript (strictly stateless API), Express, BullMQ worker |
| Databases | PostgreSQL (ACID money) · MongoDB (logs/earning events) · Redis (ZSET leaderboard, token store, queues) |
| Frontend | React + TypeScript, Vite, TanStack Query, Zustand, react-window virtualization |
| Tooling | ESLint 9 (flat config) · Prettier · Makefile · pre-commit · EditorConfig |
| Structure | Separate `client/` and `server/` projects (one server image, two roles: API + worker) |

## Repository Layout

```text
.
├── client/                  # React + TS SPA (Vite, virtualized, self-window)
│   ├── src/{components,hooks,api,store,pages}
│   ├── Dockerfile  nginx.conf  eslint.config.js  vite.config.ts
├── server/                  # Node + TS API + BullMQ worker (one artifact, two entrypoints)
│   ├── src/{config,db,redis,auth,leaderboard,worker,routes,seed}
│   ├── Dockerfile  eslint.config.js  .env.example
├── docker-compose.yml       # redis:7, postgres:16, mongo:7, server, worker, client
├── Makefile                 # one-command DX entrypoints (make help)
├── .pre-commit-config.yaml  # pre-commit hooks (+ detect-private-key)
├── .prettierrc  .editorconfig  .gitignore
├── AI_WORKFLOW.md           # AI-native development workflow (RFC §5)
├── docs/
│   └── RFC.md               # Technical Design & Development Roadmap
├── .github/workflows/ci.yml # GitHub Actions — CodeQL SAST + lint/test/build lanes
└── README.md                # You are here
```

## Local Development

Prerequisites: Docker + Docker Compose, Node 20+, GNU Make.

```bash
make install      # install client & server dependencies
make up           # start redis/postgres/mongo + API + worker + client
make migrate      # apply PostgreSQL migrations (also run by seed)
make seed         # seed ~500 players + earning events + Redis ZSET
make lint         # eslint + (via scripts) hard-gated --max-warnings=0
make typecheck    # tsc --noEmit in both projects
make simulate     # simulate live leaderboard with earning events
make test         # vitest in both projects
make help         # list all targets
```

The client is served at `http://localhost:8080`, the API at `http://localhost:3000`.

**Pre-commit hooks:**

```bash
pip install pre-commit
pre-commit install      # runs trailing-whitespace, detect-private-key, eslint, prettier on commit
```

## AI-Native Development

This project was built with a documented, human-in-the-loop AI workflow. See
**[`AI_WORKFLOW.md`](./AI_WORKFLOW.md)** for the tooling map, chronological prompt log,
per-phase AI usage, and the explicit human overrides (money-as-integer-cents, atomic
zero-downtime reset, SSE over WebSockets, largest-remainder rounding). AI-assisted code
is annotated inline with `// AI-assisted (tool): ...` comments — grep for `AI-assisted`.
