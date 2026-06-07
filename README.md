# Leaderboard Platform: Scalable Gaming Leaderboard & Weekly Prizes

![Leaderboard UI](./docs/screenshot.png)

This is a blueprint for a real-time gaming leaderboard with automated weekly prize distribution, engineered for high scale (10M registered players, 2M Daily Active Users).

This repository holds the **Technical Design & Development Roadmap (RFC)**. It maps out the full architecture before implementation begins.

## Live Demo & Cloud Deployment

This system is deployed live and running globally on cloud services.

- **Client (React SPA)**: [https://leaderboard-system-eta.vercel.app/](https://leaderboard-system-eta.vercel.app/) deployed via Vercel.
- **Server (Node API & Worker)**: [https://leaderboard-system-1t5a.onrender.com/](https://leaderboard-system-1t5a.onrender.com/) deployed via Render.

**Managed Databases:**
- **PostgreSQL**: [Neon.tech](https://neon.tech/) (Handles ACID transactional money and identities)
- **Redis**: [Upstash](https://upstash.com/) (Handles live leaderboard ZSETs and BullMQ queues)
- **MongoDB**: [MongoDB Atlas](https://www.mongodb.com/atlas) (Handles high-volume game earning events telemetry)

---

## 📐 Technical Design & Development Roadmap (RFC)

> **➡️ [Read the full RFC: `docs/RFC.md`](./docs/RFC.md)**

The RFC is our primary architectural blueprint. It covers every evaluation criterion without relying on application code:

1. **Architecture & Stateless Design:** Strict client/server separation, end-to-end flow for 2M DAU, and JWT-based stateless auth.
2. **Data Engineering & DB Strategy:** Redis Sorted Sets for fast O(log N) operations, PostgreSQL for ACID financial state, and MongoDB for high-volume logs.
3. **Worker Architecture & Algorithms:** BullMQ workers, the 20/15/10 + proportional-55% distribution formula, and zero-downtime resets.
4. **Frontend & Component Strategy:** Reusable React components, UI virtualization, and Server-Sent Events (SSE) for real-time updates.
5. **AI-Native Workflow Strategy:** Documented AI-assisted development framework with prompt logs and my overrides.
6. **DevOps & Containerization:** Docker multi-stage builds, CI/CD pipeline plans, and production deployment topologies.
7. **Phased Execution Roadmap:** A chronological development plan from scaffolding to cloud deployment.
8. **Visual Architecture & Diagrams:** Styled Mermaid.js diagrams for the system context and distribution flow.

## System at a Glance

- **Scale:** 10M registered players, 2M Daily Active Users.
- **Core Logic:** Automatically collect 2% of total in-game weekly earnings into a Prize Pool.
- **Distribution:** At the end of the week, pay the Top 100. 1st gets 20%, 2nd gets 15%, 3rd gets 10%. The remaining 55% is distributed proportionally across ranks 4-100 based on exact rank.
- **Lifecycle:** Zero-downtime weekly reset of both the prize pool and the leaderboard.
- **UI/UX:** Instant-load leaderboard showing the Top 100, plus a localized "3 above / self / 2 below" view for other players. Features modern glassmorphism, real-time rank animations, and premium gaming aesthetics.

## Stack

| Layer | Technology |
| --- | --- |
| **Backend** | Node.js 24 + TypeScript, Express, BullMQ, Pino (Logging), Swagger UI |
| **Databases** | PostgreSQL (Money) · MongoDB (Logs) · Redis (Leaderboard, tokens, queues) |
| **Frontend** | React + TypeScript, Vite, TanStack Query, Zustand, react-window |
| **Tooling** | ESLint 9 · Prettier · Makefile · pre-commit · EditorConfig · Dependabot |
| **Testing** | Vitest (Unit/Integration) · Playwright (E2E) |
| **Structure** | Separate `client/` and `server/` projects |

## Repository Layout

```text
.
├── client/                  # React + TS SPA (Vite, virtualized)
│   ├── src/{components,hooks,api,store,pages}
│   ├── Dockerfile  nginx.conf  eslint.config.js  vite.config.ts
├── server/                  # Node + TS API + BullMQ worker
│   ├── src/{config,db,redis,auth,leaderboard,worker,routes,seed}
│   ├── Dockerfile  eslint.config.js  .env.example
├── docker-compose.yml       # redis, postgres, mongo, server, worker, client
├── Makefile                 # One-command DX entrypoints (run `make help`)
├── .pre-commit-config.yaml  # pre-commit hooks
├── .prettierrc  .editorconfig  .gitignore
├── AI_WORKFLOW.md           # AI-native development workflow (RFC §5)
├── docs/
│   └── RFC.md               # Technical Design & Development Roadmap
├── .github/workflows/ci.yml # GitHub Actions pipeline
└── README.md                # You are here
```

## Local Development

Prerequisites: Docker + Docker Compose, Node 24+, GNU Make.

```bash
make install      # Install dependencies for both client and server
make up           # Start all services (databases, API, worker, client)
make migrate      # Apply PostgreSQL migrations
make seed         # Seed ~500 players, earning events, and Redis ZSET
make lint         # Run ESLint (hard-gated --max-warnings=0)
make typecheck    # Run TypeScript compiler checks
make simulate     # Simulate live leaderboard with earning events
make test         # Run Vitest tests
make help         # List all available targets
```

The client is served at `http://localhost:8080`, and the API at `http://localhost:3000`.
API Documentation (Swagger) is automatically available at `http://localhost:3000/docs`.

**Pre-commit hooks:**

```bash
pip install pre-commit
pre-commit install      # Enforces formatting and security checks on commit
```

## AI-Native Development

I built this project using a documented AI-assisted workflow.

See **[`AI_WORKFLOW.md`](./AI_WORKFLOW.md)** for the tooling map, chronological prompt log, per-phase AI usage, and my overrides.

AI-assisted code is annotated inline with `// AI-assisted (tool): ...` comments. You can `grep` for `AI-assisted` to audit AI contributions.
