.DEFAULT_GOAL := help
.PHONY: help install lint format format-check typecheck test up down seed migrate build clean

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
	  awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-14s\033[0m %s\n",$$1,$$2}'

install: ## Install client & server dependencies
	cd server && npm install && cd ../client && npm install

lint: ## Lint both projects (hard gate, --max-warnings=0)
	cd server && npm run lint && cd ../client && npm run lint

format: ## Auto-format both projects with Prettier
	cd server && npm run format && cd ../client && npm run format

format-check: ## Check formatting without writing
	cd server && npm run format:check && cd ../client && npm run format:check

typecheck: ## Type-check both projects
	cd server && npm run typecheck && cd ../client && npm run typecheck

test: ## Run unit tests in both projects and E2E tests
	cd server && npm test && cd ../client && npm test && npm run test:e2e

up: ## Start full local stack (redis/postgres/mongo + apps)
	docker compose up -d --build

down: ## Stop the stack and remove volumes
	docker compose down -v

migrate: ## Run PostgreSQL migrations
	cd server && npm run migrate

seed: ## Seed sample players/earnings + Redis leaderboard
	cd server && npm run seed

simulate: ## Run a live simulation to continuously update leaderboard
	cd server && npm run simulate

build: ## Build production Docker images
	docker compose build

clean: ## Remove build artifacts & volumes
	docker compose down -v && rm -rf server/dist client/dist
