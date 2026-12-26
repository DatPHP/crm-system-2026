# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Full-stack CRM / order management system. Two independent npm projects (no root package.json / workspace):

- `backend/` — NestJS 11 + Prisma 6 (PostgreSQL on Neon), Socket.io gateway, Upstash Redis cache. Deployed to Render (`Procfile`: `npm run start:prod`).
- `frontend/` — React 19 + Vite + TypeScript, React Query v5, Zustand, Tailwind + shadcn/ui. Deployed to Vercel (`vercel.json` handles SPA rewrites).

Code comments are frequently in Vietnamese.

## Commands

Run each from its own directory.

**Backend (`backend/`)**
```bash
npm run start:dev          # watch mode, http://localhost:3000 (Swagger at /api/docs)
npm run build              # nest build -> dist/
npm run lint               # eslint --fix
npm run format             # prettier
npm test                   # Jest unit tests (*.spec.ts under src/)
npx jest src/orders/orders.service.spec.ts      # single test file
npx jest -t "creates an order"                  # single test by name
npm run test:cov           # what CI runs
npm run test:e2e           # supertest e2e (test/jest-e2e.json)
npx prisma generate        # required after schema changes (and before tests in CI)
npx prisma migrate dev --name <name>
```

**Frontend (`frontend/`)**
```bash
npm run dev                # Vite dev server, http://localhost:5173
npm run build              # tsc -b && vite build (this is the type check CI runs)
npm run lint
npm run test:e2e           # Playwright
npx playwright test e2e/orders.spec.ts          # single spec
npm run test:e2e:ui
```

Playwright E2E requires the backend running at `http://localhost:3000` with the seeded demo account `admin@gmail.com` / `password123`. `e2e/auth.setup.ts` logs in (API first, browser fallback) and writes `e2e/.auth/user.json`, which the `chromium` project reuses as storage state. Tests run serially (1 worker). E2E is not run in the root CI.

**Docker:** `docker-compose up --build` from the repo root starts both services in dev mode (builder target, `src/` bind-mounted). Env vars come from root `.env` (see `.env.docker`).

**CI** (`.github/workflows/ci.yml`): backend `prisma generate` + `test:cov`, frontend `npm run build`, then Docker builds of both `production` targets.

## Backend architecture

- `main.ts` imports `./instrument` first (Sentry must init before anything else), sets global prefix `/api`, global `ValidationPipe` with `whitelist` + `forbidNonWhitelisted` (unknown DTO fields cause 400), `AllExceptionsFilter`, and the global `AuditInterceptor`. CORS allows `http://localhost:5173` and `FRONTEND_URL`.
- Feature modules (`orders`, `products`, `customers`, `categories`, `users`, `dashboard`, `export`, `upload`, `notifications`, `audit`, `auth`, `mail`) follow controller → service → `PrismaService`.
- **Global modules** injectable anywhere without importing: `CacheModule` (`CacheService`), `GatewayModule` (`EventsGateway`), `PrismaModule`, `ConfigModule`.
- **Auth/RBAC:** controllers use `@UseGuards(JwtAuthGuard, RolesGuard)` plus `@Roles('ADMIN', 'SUPER_ADMIN')` per handler; no `@Roles` means any authenticated user. Roles: `SUPER_ADMIN`, `ADMIN`, `STAFF`. `@CurrentUser()` gets the JWT user. Access + refresh token flow (`RefreshToken` model).
- **Caching (`cache/cache.service.ts`):** Upstash REST client; if `UPSTASH_REDIS_REST_*` is unset or Redis errors/times out, every method silently degrades to a no-op/miss. Reads use `cache.getOrSet(key, CacheService.TTL.X, fn)` with keys like `orders:...`, `products:...`, `dashboard:summary`. **Any write must invalidate the affected keys** (e.g. order mutations call `del('dashboard:summary')`, `delPattern('orders:*')`, `delPattern('products:*')` because stock changes).
- **Order write path** (`orders.service.ts`): `prisma.$transaction` validates stock, creates order + items, decrements stock, records `OrderHistory`; then invalidates cache, emits Socket.io events via `EventsGateway` (`order:created`, `order:updated`, `dashboard:updated`, `notification`, broadcast to all clients), and calls `NotificationsService.createForAllAdmins` to persist per-user DB notifications. Status changes to PAID/COMPLETED/CANCELLED produce typed notifications. Emails go via `MailService` (Resend).
- **Audit logging:** `AuditInterceptor` logs every POST/PATCH/PUT/DELETE (skipping auth routes). It derives the entity from the URL segment (`orders` → `Order`, etc. via a hard-coded map) and the entity id from the first numeric path segment. New audited resources need to be added to that map.
- Schema: `prisma/schema.prisma` (User, Customer, Category [self-referencing parent/child], Product, Order, OrderItem, OrderHistory, RefreshToken, PasswordResetToken, Notification, AuditLog).

## Frontend architecture

- `src/lib/axios.ts` is the single API client. Base URL is `VITE_API_URL`, **falling back to the production Render URL** if unset, so set `VITE_API_URL=http://localhost:3000/api` for local work. It attaches the `accessToken` from localStorage and on 401 refreshes via `/auth/refresh` once, else redirects to `/login`.
- `src/services/*.service.ts` wrap API calls; pages call them through React Query (`useQuery`/`useMutation`). Query keys are plain resource names (`["orders"]`, `["dashboard"]`, `["order", id]`, `["notifications"]`). Real-time sync depends on them.
- **Real-time:** `hooks/useSocket.ts` (singleton Socket.io connection; URL derived from `VITE_API_URL` minus `/api`) → `hooks/useRealtime.ts` subscribes to server events, invalidates matching query keys, and shows Sonner toasts. Mounted through `ConnectionStatus` in the header.
- **State:** Zustand `store/auth.store.ts` (user object incl. role is persisted, and `Sidebar` reads it to gate menu items) and `store/theme.store.ts` (toggles `dark` class on `<html>` before React renders).
- Routing: `App.tsx` with `routes/ProtectedRoute.tsx` and `layouts/CRMLayout.tsx` (Sidebar + Header). `@/` aliases `src/`. `components/ui/` is shadcn-generated.
