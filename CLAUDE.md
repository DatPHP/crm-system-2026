# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Full-stack CRM / order management system, multi-tenant B2B SaaS since Phase C (many companies on one deployment, row-level isolation). Two independent npm projects (no root package.json / workspace):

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
npm run test:e2e           # supertest + socket.io e2e on a REAL DB (test/jest-e2e.json); skipped unless DATABASE_URL has ?schema=<non-public>
npm run platform:admin -- <email> [--revoke]    # grant/revoke platform admin
npm run db:tenant-check    # verify no row has NULL tenantId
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

Playwright E2E requires the backend running at `http://localhost:3000` with the seeded demo account `admin@gmail.com` / `password123`. `e2e/auth.setup.ts` logs in (API first, browser fallback) and writes `e2e/.auth/user.json`, which the `chromium` project reuses as storage state. Tests run serially (1 worker). Playwright is not run in CI; the backend isolation e2e suite is (job `backend-isolation`, Postgres service container).

**Docker:** `docker-compose up --build` from the repo root starts both services in dev mode (builder target, `src/` bind-mounted). Env vars come from root `.env` (see `.env.docker`).

**CI** (`.github/workflows/ci.yml`): backend `prisma generate` + `test:cov`; `backend-isolation` (postgres:16 service with trust auth, random JWT secret generated in the job, `prisma migrate deploy` from empty, `db:tenant-check`, `test:e2e`); frontend `test:cov` + `npm run build`; then Docker builds of both `production` targets. GitGuardian scans PRs — never commit credential-looking literals, even for throwaway CI services. `deploy.yml` hits the Render deploy hook and health-checks both apps.

## Backend architecture

- `main.ts` imports `./instrument` first (Sentry must init before anything else), sets global prefix `/api`, global `ValidationPipe` with `whitelist` + `forbidNonWhitelisted` (unknown DTO fields cause 400), `AllExceptionsFilter`, and the global `AuditInterceptor`. CORS allows `http://localhost:5173` and `FRONTEND_URL`.
- `main.ts` delegates HTTP wiring to `app.setup.ts` `configureApp(app)`, which e2e tests reuse — put new global pipes/filters/interceptors there.
- Feature modules (`orders`, `products`, `customers`, `categories`, `users`, `dashboard`, `export`, `upload`, `notifications`, `audit`, `auth`, `mail`, `platform`) follow controller → service → `PrismaService`.
- **Multi-tenancy (row-level, Phase C):** every business row has `tenantId`. `TenantContext` (`src/tenant/`, nestjs-cls) holds the current tenant; `JwtStrategy` sets it per request. `src/prisma/tenant.extension.ts` (Prisma `$extends`) auto-filters reads/updates/deletes and stamps creates for `User, Customer, Category, Product, Order, Notification, AuditLog`, and **throws if no tenant is set** — use `tenantContext.runWithoutTenant()` for deliberate cross-tenant work (login lookups, platform admin) and `runAsTenant(id, fn)` for background work; `await` inside the callback (PrismaPromise is lazy). Not covered by the extension: nested writes, `$queryRaw`, and unscoped models (`Tenant, TenantSequence, RefreshToken, PasswordResetToken, OrderItem, OrderHistory`) — **validate any client-supplied foreign id through the scoped client** (see `assertCustomerInTenant`, `assertCategoryInTenant`). Raw SQL must be schema-qualified (Neon pooler ignores `?schema=`). Unique keys are compound with `tenantId` (sku, slug, orderCode); user email is global. Order codes come from `tenant_sequences` (atomic upsert), never `count()`. Unit tests use `createTenantContextMock(tenantId)`.
- **Roles are per company**; `users.isPlatformAdmin` + `PlatformAdminGuard` gate `/platform/*` (manage all tenants). `/auth/register` is 410; companies sign up via `/auth/register-company`; members are added by the team endpoints in `users`. Locked user / suspended tenant → 403 with `code` `USER_DEACTIVATED` / `TENANT_SUSPENDED`.
- **Global modules** injectable anywhere without importing: `CacheModule` (`CacheService`), `GatewayModule` (`EventsGateway`), `PrismaModule`, `ConfigModule`.
- **Auth/RBAC:** controllers use `@UseGuards(JwtAuthGuard, RolesGuard)` plus `@Roles('ADMIN', 'SUPER_ADMIN')` per handler; no `@Roles` means any authenticated user. Roles: `SUPER_ADMIN`, `ADMIN`, `STAFF`. `@CurrentUser()` gets the JWT user. Access + refresh token flow (`RefreshToken` model).
- **Caching (`cache/cache.service.ts`):** Upstash REST client; if `UPSTASH_REDIS_REST_*` is unset or Redis errors/times out, every method silently degrades to a no-op/miss. Reads use `cache.getOrSet(key, CacheService.TTL.X, fn)` with keys like `orders:...`, `products:...`, `dashboard:summary`. **Any write must invalidate the affected keys** (e.g. order mutations call `del('dashboard:summary')`, `delPattern('orders:*')`, `delPattern('products:*')` because stock changes).
- **Order write path** (`orders.service.ts`): `prisma.$transaction` validates stock, creates order + items, decrements stock, records `OrderHistory`; then invalidates cache, emits Socket.io events via `EventsGateway` (`order:created`, `order:updated`, `dashboard:updated`, `notification`, to the current company's `tenant:{id}` room only), and calls `NotificationsService.createForAllAdmins` (ADMIN/SUPER_ADMIN of the same company) to persist per-user DB notifications. Order codes come from the per-tenant sequence; stock is decremented with a conditional `updateMany` (count ≠ 1 → 400, no oversell). Status changes to PAID/COMPLETED/CANCELLED produce typed notifications. Emails go via `MailService` (Resend).
- **Audit logging:** `AuditInterceptor` logs every POST/PATCH/PUT/DELETE (skipping auth routes) under the request's tenant, redacting password/token/secret fields. It derives the entity from the URL segment (`orders` → `Order`, … `notifications` → `Notification`, `tenants` → `Tenant` via a hard-coded `ENTITY_MAP`) and the entity id from the first numeric path segment. New audited resources need to be added to that map.
- **Tenant-aware infrastructure:** `CacheService` prefixes every key with `{CACHE_NAMESPACE:}t:{tenantId}:` (callers pass logical keys; no tenant → cache skipped). `EventsGateway` requires a JWT in the socket handshake and emits only to `tenant:{id}` rooms (`emitToCurrentTenant`); `disconnectUser`/`disconnectTenant` on lock/suspend. Cloudinary uploads go to `tenantFolder(tenantId, kind)`; e-mails take the company name and escape all dynamic values.
- Schema: `prisma/schema.prisma` (Tenant, TenantSequence, User, Customer, Category [self-referencing parent/child], Product, Order, OrderItem, OrderHistory, RefreshToken, PasswordResetToken, Notification, AuditLog).

## Frontend architecture

- `src/lib/axios.ts` is the single API client. Base URL is `VITE_API_URL`, **falling back to the production Render URL** if unset, so set `VITE_API_URL=http://localhost:3000/api` for local work. It attaches the `accessToken` from localStorage and on 401 refreshes via `/auth/refresh` (single-flight: parallel 401s share one refresh promise, because the refresh token is one-time and the server claims it atomically) and retries once, else `forceLogout`.
- `src/services/*.service.ts` wrap API calls; pages call them through React Query (`useQuery`/`useMutation`). Query keys are plain resource names (`["orders"]`, `["dashboard"]`, `["order", id]`, `["notifications"]`). Real-time sync depends on them.
- **Session:** `lib/session.ts` `clearLocalSession()` / `forceLogout(reason)` wipe tokens, the persisted store, the shared React Query cache (`lib/queryClient.ts`) and the socket; `lib/axios.ts` calls it on 403 `TENANT_SUSPENDED`/`USER_DEACTIVATED` and the login page shows `?reason=`. `/auth/*` errors are never intercepted.
- **Real-time:** `hooks/useSocket.ts` (singleton Socket.io connection; URL derived from `VITE_API_URL` minus `/api`; sends the access token in the handshake `auth`) → `hooks/useRealtime.ts` subscribes to server events, invalidates matching query keys, and shows Sonner toasts. Mounted through `ConnectionStatus` in the header.
- **State:** Zustand `store/auth.store.ts` (user object incl. role, `tenant` and `isPlatformAdmin` is persisted; `Sidebar` reads it to gate menu items, `routes/RequireRole.tsx` guards `/team` and `/platform`) and `store/theme.store.ts` (toggles `dark` class on `<html>` before React renders).
- Routing: `App.tsx` with `routes/ProtectedRoute.tsx` and `layouts/CRMLayout.tsx` (Sidebar + Header). `@/` aliases `src/`. `components/ui/` is shadcn-generated.

## Business rules (do not break)

- **Permission matrix** (source of truth: controllers): every role reads business data and exports; all writes on orders/products/categories/customers/images are `ADMIN`+; audit logs are `SUPER_ADMIN` only; team endpoints are `ADMIN`+ with `ADMIN` limited to `STAFF` members; nobody locks the owner or themselves; `/platform/*` needs `isPlatformAdmin` and a platform admin can never suspend its own company. Keep `frontend/src/lib/team-rules.ts` in sync with `users.service.ts`.
- **404, never 403, for another company's ids** — do not reveal that a record exists elsewhere.
- **Error codes the frontend depends on:** 403 `TENANT_SUSPENDED` / `USER_DEACTIVATED` (session wipe + login banner). Do not rename them.
- **`tenants.plan`** (`FREE|PRO|ENTERPRISE`) is stored and displayed but **not enforced** — no billing exists yet. Money is currently formatted as `$` in the UI; VND/i18n is a known gap.
- Client-supplied `tenantId` is always rejected by the ValidationPipe (`forbidNonWhitelisted`) — never add it to a DTO.

## Operations

- Production: Render service `srv-d86qq8a8qa3s73fqjrr0` (autodeploy from `main`), Vercel project via Git integration, Neon Postgres (`public` schema). `start:prod` runs `prisma migrate deploy` before boot, so a broken migration keeps the old version serving. Never edit a migration that production has applied — add a new one.
- Before data-rewriting migrations: dump `public` (raw SQL, not the generated client, which may already expect new columns), rehearse on a copy in a separate schema, and include catch-up statements for rows the old instance writes during cutover.
- Test against real Postgres only with a non-`public` schema (`describeWithTestDb`). With the Neon pooler, raw SQL must be schema-qualified; `prisma migrate deploy` can hit a transient `P1002` (advisory lock timeout) — retry.
- Upstash Redis currently does not resolve (instance gone); the app runs without cache. `THROTTLE_DISABLED=true` is for automated tests only — never set it in production.
- Platform admins are granted only via `npm run platform:admin -- <email>`; never to the public demo account.

## Documentation

- `README.md` is the product + architecture document (features, permission matrix, Phase C workflows as Mermaid, ERD, API reference with error contract, ops runbook, vision / commercial operations for Vietnam, review, roadmap). Update it **additively** when behaviour changes: keep existing descriptions, correct facts in place, and keep Mermaid diagrams valid (quote labels containing punctuation).
- Code comments are often Vietnamese; README and CLAUDE.md are English.
