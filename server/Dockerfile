# AI-assisted (Copilot): multi-stage build. ONE image, two roles (RFC §6.1):
#   default CMD runs the API; override with `node dist/worker.js` for the worker.

# ---- build stage ----
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ---- runtime stage ----
FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
# Ship migration SQL files alongside the compiled output so migrate.ts can read them.
# The migration runner resolves paths relative to its own __dirname (dist/db/migrate.js),
# so the migrations dir must sit at dist/db/migrations.
COPY src/db/migrations ./dist/db/migrations

EXPOSE 3000
# Default = API. Override the command to run the worker:
#   docker run ... node dist/worker.js
CMD ["node", "dist/api.js"]
