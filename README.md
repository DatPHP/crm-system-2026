# 🚀 CRM Order Management System

<div align="center">
  <img src="https://img.shields.io/badge/Status-Active-success?style=for-the-badge" alt="Status Active" />
  <img src="https://img.shields.io/badge/License-MIT-blue?style=for-the-badge" alt="License MIT" />
  <img src="https://img.shields.io/badge/PRs-Welcome-brightgreen?style=for-the-badge" alt="PRs Welcome" />
  <img src="https://img.shields.io/badge/Docker-Enabled-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker Enabled" />
  <img src="https://img.shields.io/badge/CI%2FCD-GitHub_Actions-2088FF?style=for-the-badge&logo=github-actions&logoColor=white" alt="CI/CD" />
  <img src="https://img.shields.io/badge/Redis-Upstash-DC382D?style=for-the-badge&logo=redis&logoColor=white" alt="Redis Upstash" />
  <img src="https://img.shields.io/badge/WebSocket-Socket.io-010101?style=for-the-badge&logo=socket.io&logoColor=white" alt="WebSocket Socket.io" />
</div>

<br/>

A full-stack CRM system for managing orders, products, customers, and categories — built with modern web technologies as a portfolio project. Features **real-time updates via WebSocket**, a **Redis caching layer** for high-performance reads, a **persistent in-app notification system**, and a **dark / light mode** UI toggle.

Since **Phase C** the product is a **multi-tenant B2B SaaS**: any business can sign up its own company in one step, invite its team and run its orders in a workspace that is isolated from every other company — on a single shared deployment. A platform operator can see and suspend companies from a dedicated console.

> **What's new in Phase C (multi-tenancy) at a glance**
>
> | Area | Before | Now |
> | --- | --- | --- |
> | Who can use it | One company, public self-registration (everyone joined the same data) | Unlimited companies; **Register your company** creates a workspace + owner |
> | Data isolation | None | Every business row carries `tenantId`; Prisma extension filters automatically and **fails closed** |
> | Team | Users could only self-register | Owner/Admin **invite, lock, unlock** members from the Team page |
> | Operations | No operator view | **Platform console**: list companies with usage counts, suspend / reactivate instantly |
> | Real-time | Broadcast to every connected browser | JWT-authenticated sockets, events only reach the **same company** |
> | Order numbers | `count()`-based, could collide under load | Per-company atomic sequence; conditional stock decrement prevents overselling |
> | Cache / files / e-mail | Shared keys and folders, generic branding | Tenant-prefixed keys, `crm/{tenantId}/…` folders, company-branded, HTML-escaped e-mails |
> | Security | Plain-text passwords could reach the audit log | Secrets redacted; locked user / suspended company is cut off on the next request and socket |
> | Quality gate | Unit tests | + two-company isolation e2e (HTTP + WebSocket + real PostgreSQL) on every PR |

🌐 **Live Demo:** [https://crm-system-2026.vercel.app](https://crm-system-2026.vercel.app)

> **Demo Account**
>
> - **Email:** `admin@gmail.com`
> - **Password:** `password123`
>
> The demo account is the owner (`SUPER_ADMIN`) of **Default Company**, the tenant that holds all data created before Phase C.

> **Try multi-tenancy:** open [/register](https://crm-system-2026.vercel.app/register), create your own company, and you will start with an empty workspace — none of the demo company's data is visible to you, and vice versa.

<details>
<summary><b>📚 Table of contents</b></summary>

- [Tech Stack](#️-tech-stack) · [Key Features](#-key-features) · [Architecture](#️-architecture-diagram)
- [WebSocket Real-Time](#-websocket-real-time) · [Notifications](#-persistent-notification-system) · [Dark / Light Mode](#-dark--light-mode) · [Redis Cache](#-redis-caching-layer)
- [RBAC & permission matrix](#-role-based-access-control-rbac) · [Multi-Tenancy (Phase C)](#-multi-tenancy-phase-c) · [Business workflows](#-business-workflows-phase-c)
- [Database ERD](#️-database-erd-entity-relationship-diagram) · [API Request Flow](#-api-request-flow) · [API Reference](#-api-reference) · [Folder Structure](#-folder-structure)
- [Local Development](#-environment-setup--local-development) · [Deployment & Operations](#️-deployment-architecture)
- [Product Vision & Commercial Operations](#-product-vision--commercial-operations-vietnam) · [Technical & Product Review](#-technical--product-review-phase-c) · [Roadmap](#️-roadmap)

</details>

---

## 📸 Feature Screenshots

<div align="center">
  <img src="https://drive.google.com/file/d/1mR2IG6JJ0sOaG0OPiuFxPHAqYrwa279U/view?text=Dashboard+Overview" alt="Dashboard" width="800" />
  <br/>
  <i>Dashboard Overview & Analytics</i>
</div>

<br/>

<div align="center">
  <img src="https://drive.google.com/file/d/10uLKm9kOIhz4SjD_CXA2Z_7IpQ_IFVto/view" alt="Orders" width="800" />
  <br/>
  <i>Order Management & Tracking</i>
</div>

---

## 🛠️ Tech Stack

Our tech stack is carefully chosen to ensure scalability, type safety, and an excellent developer experience.

### 💻 Frontend

![React](https://img.shields.io/badge/React_19-%2320232a.svg?style=for-the-badge&logo=react&logoColor=%2361DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite_8-B73BFE?style=for-the-badge&logo=vite&logoColor=FFD62E)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)
![React Query](https://img.shields.io/badge/React_Query_v5-FF4154?style=for-the-badge&logo=ReactQuery&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand_v5-20232A?style=for-the-badge&logo=react&logoColor=white)
![Socket.io](https://img.shields.io/badge/Socket.io_Client-010101?style=for-the-badge&logo=socket.io&logoColor=white)
![Sentry](https://img.shields.io/badge/Sentry-362D59?style=for-the-badge&logo=sentry&logoColor=white)

| Library                               | Version | Purpose                            |
| ------------------------------------- | ------- | ---------------------------------- |
| React                                 | 19      | UI framework                       |
| TypeScript                            | 6       | Type safety                        |
| Vite                                  | 8       | Build tool & dev server            |
| TailwindCSS                           | 3       | Utility-first CSS                  |
| React Query (`@tanstack/react-query`) | 5       | Server-state, caching, mutations   |
| Zustand                               | 5       | Global client-state (auth + theme) |
| Socket.io Client                      | 4.8     | WebSocket real-time connection     |
| React Router DOM                      | 7       | Client-side routing                |
| React Hook Form + Zod                 | 7 / 4   | Form management & validation       |
| shadcn/ui + Radix UI                  | 4       | Accessible component primitives    |
| Sonner                                | 2       | Toast notifications                |
| Lucide React                          | 1.16    | Icon library                       |
| Geist Variable Font                   | –       | Typography                         |
| Axios                                 | 1       | HTTP client                        |
| Playwright                            | 1.60    | End-to-end testing                 |
| Sentry React                          | 10      | Error tracking & performance       |

### ⚙️ Backend

![NestJS](https://img.shields.io/badge/NestJS_11-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma_6-3982CE?style=for-the-badge&logo=Prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white)
![JWT](https://img.shields.io/badge/JWT-black?style=for-the-badge&logo=JSON%20web%20tokens)
![Swagger](https://img.shields.io/badge/-Swagger-%23Clojure?style=for-the-badge&logo=swagger&logoColor=white)
![Resend](https://img.shields.io/badge/Resend-black?style=for-the-badge&logo=minutemailer&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-Upstash-DC382D?style=for-the-badge&logo=redis&logoColor=white)
![Socket.io](https://img.shields.io/badge/Socket.io_Server-010101?style=for-the-badge&logo=socket.io&logoColor=white)
![Sentry](https://img.shields.io/badge/Sentry-362D59?style=for-the-badge&logo=sentry&logoColor=white)

| Library                          | Version  | Purpose                         |
| -------------------------------- | -------- | ------------------------------- |
| NestJS                           | 11       | Backend framework               |
| Prisma ORM                       | 6        | Database ORM & migrations       |
| PostgreSQL (Neon)                | –        | Primary database                |
| JWT / Passport                   | 11       | Authentication & refresh tokens |
| `@nestjs/websockets` + Socket.io | 11       | WebSocket gateway               |
| `@upstash/redis`                 | 1.38     | Serverless Redis cache client   |
| Resend                           | 6        | Transactional email delivery    |
| Cloudinary                       | 2        | Image upload & transformation   |
| Swagger / OpenAPI                | 11       | Interactive API documentation   |
| ExcelJS / PDFKit                 | 4 / 0.18 | Export reports                  |
| bcrypt                           | 6        | Password hashing                |
| Helmet                           | 8        | HTTP security headers           |
| `@nestjs/throttler`              | 6        | Rate limiting                   |
| Jest                             | 30       | Unit & E2E testing              |
| Sentry NestJS                    | 10       | Error tracking & profiling      |

### ☁️ Infrastructure & Tools

![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=for-the-badge&logo=github-actions&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)
![Render](https://img.shields.io/badge/Render-46E3B7?style=for-the-badge&logo=render&logoColor=white)
![Neon](https://img.shields.io/badge/Neon-00E599?style=for-the-badge&logo=postgresql&logoColor=white)
![Upstash](https://img.shields.io/badge/Upstash-00E9A3?style=for-the-badge&logo=upstash&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-2EAD33?style=for-the-badge&logo=playwright&logoColor=white)

---

## ✨ Key Features

| Feature                               | Description                                                                                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 🏢 **Multi-Tenancy (SaaS)**           | Many companies on one deployment with row-level isolation: tenant-scoped Prisma extension, tenant-prefixed cache, per-company WebSocket rooms, per-company order numbers, team & platform admin |
| 🏗️ **Self-service Company Sign-up**   | `Register your company` creates a tenant, its order sequence and the owner (`SUPER_ADMIN`) in one transaction; the old public self-register is closed (410) |
| 👥 **Team Management**                | Owner/Admin invite members (Admin may only add Staff), lock / unlock accounts; locking revokes refresh tokens and drops live sockets immediately |
| 🛰️ **Platform Console**               | Platform admins list every company with users / customers / orders counts and suspend or reactivate a company in one click |
| 🔒 **Graceful Session Security**      | Suspended company / locked user → the app wipes tokens, cache and socket and explains why on the login page; parallel token refreshes are de-duplicated |
| 🔢 **Per-company Order Numbering**    | `ORD-YYYYMMDD-NNN` from an atomic per-tenant sequence; stock is decremented conditionally so concurrent orders can never oversell |
| 🛡️ **Error Tracking**                 | Sentry integration on both frontend and backend for real-time error tracking and performance profiling                          |
| 🕵️ **Audit Logs**                     | Detailed tracking of all entity mutations (create/update/delete) with before/after state capture                                |
| 🔐 **JWT Auth + RBAC**                | Access/refresh token flow. Three roles: `SUPER_ADMIN`, `ADMIN`, `STAFF`                                                         |
| 🛒 **Order Management**               | Create orders with multi-item transactions, stock validation, order history audit log                                           |
| 📦 **Product & Category Management**  | Hierarchical categories (parent/child), Cloudinary image uploads, stock tracking                                                |
| 👥 **Customer Management**            | Full customer CRM with contact details and order history                                                                        |
| 📊 **Analytics Dashboard**            | Real-time stats: total orders, products, customers, revenue, recent orders, orders-by-status                                    |
| 🔔 **Persistent Notification System** | DB-backed per-user notifications for every order lifecycle event; bell icon with unread badge, mark-as-read, delete, clear-read |
| 🌗 **Dark / Light Mode**              | One-click theme toggle persisted to `localStorage`; respects `prefers-color-scheme` on first load                               |
| 🔴 **Real-Time WebSocket**            | Socket.io (JWT handshake) pushes live `order:created`, `order:updated`, `dashboard:updated`, and `notification` events to the users of the same company |
| ⚡ **Redis Caching**                  | Upstash Redis reduces DB load on hot read paths with configurable TTL per resource                                              |
| 📤 **Export Reports**                 | Download orders/products as Excel (`.xlsx`) or PDF                                                                              |
| 📧 **Transactional Email**            | Order confirmation & status-update emails sent via Resend                                                                       |
| 🖼️ **Avatar & Profile**               | Users can upload/change their avatar (stored on Cloudinary); profile page for name & password management                        |
| 🔑 **Forgot / Reset Password**        | Token-based password reset flow with expiry, delivered via email                                                                |
| 📱 **Responsive Layout**              | Collapsible sidebar (desktop) + slide-in drawer (mobile)                                                                        |
| 🐳 **Docker Support**                 | Single `docker-compose up --build` starts both services locally                                                                 |
| 🧪 **Testing**                        | Jest unit tests for services; Playwright E2E test suite for the frontend; two-company isolation e2e (HTTP + WebSocket + real PostgreSQL) gating every PR |

---

## 🏗️ Architecture Diagram

The system follows a modern decoupled architecture. A Redis cache layer (Upstash) reduces database load on hot read paths, while a Socket.io WebSocket gateway pushes real-time events to all connected clients without polling. A dedicated `notifications` module persists per-user notification records in PostgreSQL, fed by business-logic services on every significant order event.

```mermaid
graph TD
    Client[Web Browser] -->|HTTPS / REST| CDN[Vercel CDN - Frontend]
    Client -->|HTTPS / REST| API[Render - NestJS Backend]
    Client <-->|WebSocket / Socket.io| WS[Render - NestJS Backend]

    subgraph Frontend [React 19 SPA]
        CDN --> ThemeStore[useThemeStore - Zustand]
        CDN --> ReactQuery[React Query v5 Cache]
        ReactQuery --> Components[UI Components]
        Components --> AuthStore[useAuthStore - Zustand]
        Components --> useSocket[useSocket Hook]
        useSocket --> useRealtime[useRealtime Hook]
        useRealtime -->|invalidateQueries + toast| ReactQuery
        Components --> NotificationBell[NotificationBell Component]
        Components --> ThemeToggle[ThemeToggle Component]
        NotificationBell -->|GET /notifications| ReactQuery
    end

    subgraph Backend [NestJS 11 Server]
        API --> Guards[JWT Auth & RBAC Guards]
        Guards --> Controllers[Controllers]
        Controllers --> Services[Business Logic Services]
        Services --> Cache[CacheService]
        Cache -->|Cache HIT| Services
        Cache -->|Cache MISS| Prisma[Prisma ORM]
        Services --> Prisma
        Services -->|emit events| Gateway[EventsGateway]
        Gateway -->|broadcast| WS
        Services --> NotifService[NotificationsService]
        NotifService --> Prisma
    end

    subgraph External Services
        Services -->|Upload Image| Cloudinary[Cloudinary]
        Services -->|Send Email| Resend[Resend API]
        Cache -->|GET / SET / DEL| Redis[(Upstash Redis)]
        API -->|Error Tracking| Sentry[Sentry]
        Components -->|Error Tracking| Sentry
    end

    subgraph Database
        Prisma -->|TCP / Connection Pool| DB[(Neon Serverless PostgreSQL)]
    end
```

> Since Phase C the gateway no longer broadcasts to every client: events go to the `tenant:{id}` room of the company that produced them (see below).

### Multi-tenant request path (Phase C)

Every request is resolved to exactly one company **before** any business code runs, and every layer below uses that company implicitly — services never pass `tenantId` around by hand.

```mermaid
graph LR
    subgraph Browser
        UI["React SPA<br/>auth store: user + tenant"]
        SOCK["Socket.io client<br/>auth: { token }"]
    end

    subgraph NestJS
        JWT["JwtStrategy<br/>reload user + tenant,<br/>reject locked / suspended"]
        CLS["TenantContext<br/>nestjs-cls (AsyncLocalStorage)"]
        SVC["Services"]
        EXT["Prisma tenant extension<br/>where tenantId = ctx<br/>data.tenantId = ctx"]
        CACHE["CacheService<br/>key = ns:t:{tenantId}:key"]
        GW["EventsGateway<br/>rooms tenant:{id} / user:{id}"]
        AUD["AuditInterceptor<br/>runAsTenant + redaction"]
    end

    DB[("PostgreSQL<br/>tenantId NOT NULL<br/>fail-closed DEFAULT")]
    R[("Redis")]
    CDN["Cloudinary<br/>crm/{tenantId}/..."]

    UI -->|"Bearer JWT (tenantId claim)"| JWT --> CLS --> SVC
    SVC --> EXT --> DB
    SVC --> CACHE --> R
    SVC -->|emitToCurrentTenant| GW
    SVC --> CDN
    SOCK -->|"handshake JWT"| GW
    GW -->|"only same company"| SOCK
    AUD --> EXT
```

---

## 🔴 WebSocket Real-Time

The system uses **Socket.io** (via `@nestjs/websockets`) to push live events to every connected browser — no polling required.

### Backend: `EventsGateway`

A single `@Global()` `GatewayModule` registers the `EventsGateway` and exports it so any service can inject it and fire events. The gateway also tracks connected client count for observability.

```typescript
// backend/src/gateway/events.gateway.ts
@WebSocketGateway({
  cors: {
    origin: ["http://localhost:5173", process.env.FRONTEND_URL || ""],
    credentials: true,
  },
})
export class EventsGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer() server!: Server;
  private connectedClients = 0;

  // Tracks active connections in server logs
  handleConnection(client: Socket) {
    this.connectedClients++;
  }
  handleDisconnect(client: Socket) {
    this.connectedClients--;
  }

  emitOrderCreated(order: { id; orderCode; totalPrice; customerName }) {
    this.server.emit("order:created", {
      ...order,
      timestamp: new Date().toISOString(),
    });
  }

  emitOrderUpdated(order: { id; orderCode; status }) {
    this.server.emit("order:updated", {
      ...order,
      timestamp: new Date().toISOString(),
    });
  }

  emitDashboardUpdated(stats: {
    totalOrders;
    totalProducts;
    totalCustomers;
    revenue;
  }) {
    this.server.emit("dashboard:updated", {
      ...stats,
      timestamp: new Date().toISOString(),
    });
  }

  emitNotification(message: string, type: "success" | "info" | "warning") {
    this.server.emit("notification", {
      message,
      type,
      timestamp: new Date().toISOString(),
    });
  }
}
```

### Socket events reference

| Event               | Direction            | Payload                                                              | Triggered by                                                     |
| ------------------- | -------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `order:created`     | Server → company room | `{ id, orderCode, totalPrice, customerName, timestamp }`             | `POST /api/orders`                                               |
| `order:updated`     | Server → company room | `{ id, orderCode, status, timestamp }`                               | `PATCH /api/orders/:id` (status change)                          |
| `dashboard:updated` | Server → company room | `{ totalOrders, totalProducts, totalCustomers, revenue, timestamp }` | Dashboard data change                                            |
| `notification`      | Server → company room | `{ message, type, timestamp }`                                       | `POST /api/orders` and `PATCH /api/orders/:id` (transient toast) |
| `auth:error`        | Server → that socket  | `{ message }`                                                        | Handshake without a valid token / locked user / suspended company |

> Every socket must authenticate in the handshake (`io(url, { auth: { token } })`). It joins `tenant:{tenantId}` and `user:{userId}`; the server never broadcasts to all clients.

### Frontend: hooks & components

**`useSocket`** — manages the singleton Socket.io connection with automatic reconnection:

```typescript
// frontend/src/hooks/useSocket.ts
const SOCKET_URL =
  import.meta.env.VITE_API_URL?.replace("/api", "") || "http://localhost:3000";

export function useSocket() {
  // transports: ['websocket', 'polling']
  // reconnectionAttempts: 5, reconnectionDelay: 1000ms
  return { socket, connected };
}
```

**`useRealtime`** — subscribes to all server events, invalidates React Query caches (including `notifications`), and fires Sonner toast notifications:

```typescript
// frontend/src/hooks/useRealtime.ts
export function useRealtime() {
  const { socket, connected } = useSocket();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!socket) return;

    socket.on("order:created", (data) => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] }); // ← syncs bell
      toast.success(`🛒 New order: ${data.orderCode}`, {
        description: `$${Number(data.totalPrice).toLocaleString()} — ${data.customerName}`,
        duration: 5000,
      });
    });

    socket.on("order:updated", (data) => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["order", String(data.id)] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] }); // ← syncs bell
      toast.info(`📦 Order ${data.orderCode}: ${data.status}`, {
        duration: 4000,
      });
    });

    socket.on("dashboard:updated", () =>
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    );

    socket.on("notification", (data) => {
      if (data.type === "success") toast.success(data.message);
      if (data.type === "warning") toast.warning(data.message);
      if (data.type === "info") toast.info(data.message);
    });

    return () => {
      socket.off("order:created");
      socket.off("order:updated");
      socket.off("dashboard:updated");
      socket.off("notification");
    };
  }, [socket, queryClient]);

  return { connected };
}
```

**`ConnectionStatus`** — a live WebSocket indicator in the header:

```tsx
// frontend/src/components/ConnectionStatus.tsx
export default function ConnectionStatus() {
  const { connected } = useRealtime();
  return (
    <div title={connected ? "Real-time connected" : "Connecting..."}>
      <div
        className={`w-2 h-2 rounded-full ${connected ? "bg-green-500 animate-pulse" : "bg-gray-400"}`}
      />
      <span>{connected ? "Live" : "Connecting..."}</span>
    </div>
  );
}
```

### Real-time flow: creating an order

```mermaid
sequenceDiagram
    participant ClientA as Browser A (Staff)
    participant ClientB as Browser B (Admin)
    participant API as NestJS REST API
    participant GW as EventsGateway (Socket.io)
    participant DB as Prisma / PostgreSQL
    participant Cache as CacheService (Redis)
    participant Notif as NotificationsService

    ClientA->>API: POST /api/orders { items, customerId }
    API->>DB: BEGIN TRANSACTION
    DB-->>API: Validate stock, insert order & items, decrement stock
    API->>DB: COMMIT
    DB-->>API: Order created ✅

    API->>GW: emitOrderCreated({ orderCode, totalPrice, customerName })
    API->>GW: emitNotification("New order created!", "success")
    GW-->>ClientA: order:created event + notification toast
    GW-->>ClientB: order:created event + notification toast

    API->>Notif: createForAllAdmins({ title, message, type: "order_created", metadata })
    Notif->>DB: INSERT INTO notifications (for each ADMIN/SUPER_ADMIN)
    Note over ClientA,ClientB: NotificationBell refetches — unread badge increments

    API->>Cache: del("dashboard:summary")
    API->>Cache: delPattern("orders:*")
    API->>Cache: delPattern("products:*")

    API-->>ClientA: 201 Created (JSON)
```

---

## 🔔 Persistent Notification System

Beyond transient toast pop-ups, the system stores a permanent per-user notification record in the database for every significant order event. Admins see a bell icon (🔔) in the header with an animated unread count badge.

### Backend: `NotificationsModule`

The `NotificationsService` is injected into `OrdersService` and creates notifications for **all active ADMIN / SUPER_ADMIN users** on order lifecycle changes:

| Order Event        | Notification type | Triggered in             |
| ------------------ | ----------------- | ------------------------ |
| Order created      | `order_created`   | `OrdersService.create()` |
| Status → PAID      | `order_paid`      | `OrdersService.update()` |
| Status → COMPLETED | `order_completed` | `OrdersService.update()` |
| Status → CANCELLED | `order_cancelled` | `OrdersService.update()` |

**Notification API endpoints** (`/api/notifications`, all require JWT):

| Method   | Path                        | Description                                               |
| -------- | --------------------------- | --------------------------------------------------------- |
| `GET`    | `/notifications`            | Get all notifications + unread count for the current user |
| `PATCH`  | `/notifications/:id/read`   | Mark one notification as read                             |
| `PATCH`  | `/notifications/read-all`   | Mark all notifications as read                            |
| `DELETE` | `/notifications/:id`        | Delete a single notification                              |
| `DELETE` | `/notifications/clear/read` | Delete all read notifications                             |

```typescript
// backend/src/notifications/notifications.service.ts (key methods)
async createForAllAdmins(data: Omit<CreateNotificationDto, 'userId'>) {
  const admins = await this.prisma.user.findMany({
    where: { role: { in: ['ADMIN', 'SUPER_ADMIN'] }, isActive: true },
    select: { id: true },
  });
  await Promise.all(admins.map((admin) => this.create({ ...data, userId: admin.id })));
}

async findAll(userId: number) {
  const [notifications, unreadCount] = await Promise.all([
    this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    this.prisma.notification.count({ where: { userId, isRead: false } }),
  ]);
  return { notifications, unreadCount };
}
```

### Frontend: `NotificationBell`

The `NotificationBell` component in the header:

- Polls every **30 seconds** via React Query for fresh data
- Also **reacts immediately** to `order:created` / `order:updated` WebSocket events by invalidating the `notifications` query key
- Shows a **red animated badge** for unread count (capped display at `99+`)
- Displays a **dropdown panel** with up to 50 notifications, colour-coded by type:

| Type              | Icon            | Colour |
| ----------------- | --------------- | ------ |
| `order_created`   | 🛒 ShoppingCart | Blue   |
| `order_paid`      | 💳 CreditCard   | Green  |
| `order_completed` | ✅ Check        | Purple |
| `order_cancelled` | ❌ XCircle      | Red    |

- Clicking a notification **marks it as read** and **navigates** to the relevant order (`/orders/:id`) if `metadata.orderId` is present
- Header actions: **Mark all as read** (CheckCheck icon), **Clear read** (Trash2 icon)

---

## 🌗 Dark / Light Mode

The UI supports a full dark / light theme toggle powered by **Zustand** (`useThemeStore`) and **Tailwind CSS** `dark:` variants.

### How it works

1. On app load, `theme.store.ts` reads the saved preference from `localStorage` (`"theme"` key).
2. If no preference is found, it falls back to the system's `prefers-color-scheme` media query.
3. The resolved theme is applied immediately by toggling the `dark` class on `<html>` before React renders — **no flash of wrong theme**.
4. Clicking `ThemeToggle` (☀️ / 🌙 button in the header) calls `toggle()`, which flips the class and persists the new value to `localStorage`.

```typescript
// frontend/src/store/theme.store.ts
function applyTheme(theme: "light" | "dark") {
  document.documentElement.classList.toggle("dark", theme === "dark");
  localStorage.setItem("theme", theme);
}

function getInitialTheme(): "light" | "dark" {
  const saved = localStorage.getItem("theme");
  if (saved) return saved as "light" | "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

// Applied before React hydrates — eliminates FOUC
const initialTheme = getInitialTheme();
applyTheme(initialTheme);
```

### Theme-aware global CSS

`index.css` provides smooth cross-component transitions and a styled dark-mode scrollbar:

```css
/* Smooth theme transition on every element */
*,
*::before,
*::after {
  transition-property: background-color, border-color, color;
  transition-duration: 150ms;
  transition-timing-function: ease;
}

/* Dark mode custom scrollbar */
.dark ::-webkit-scrollbar {
  width: 6px;
}
.dark ::-webkit-scrollbar-track {
  background: #1e293b;
}
.dark ::-webkit-scrollbar-thumb {
  background: #475569;
  border-radius: 3px;
}
```

The entire component library uses Tailwind's `dark:` variants (e.g. `bg-white dark:bg-gray-800`, `text-gray-900 dark:text-white`), ensuring consistent theming across the Sidebar, Header, all pages, and every dropdown/modal.

---

## ⚡ Redis Caching Layer

The backend features a global **`CacheModule`** powered by [Upstash Redis](https://upstash.com/) — a serverless Redis service that works seamlessly with Render deployments without any self-hosted infrastructure.

### How it works

The `CacheService` wraps Upstash's HTTP-based Redis client and is registered as a **`@Global()`** NestJS module, making it injectable anywhere in the application without extra imports.

```typescript
// Predefined TTL constants (seconds)
static readonly TTL = {
  DASHBOARD: 60 * 5,    // 5 minutes
  CATEGORIES: 60 * 30,  // 30 minutes
  PRODUCTS: 60 * 5,     // 5 minutes
  ORDERS: 60 * 2,       // 2 minutes
  CUSTOMERS: 60 * 5,    // 5 minutes
};
```

### Cache operations

| Method                        | Description                                                                                    |
| ----------------------------- | ---------------------------------------------------------------------------------------------- |
| `get<T>(key)`                 | Read a value from Redis. Returns `null` on miss or error.                                      |
| `set(key, value, ttl)`        | Write a value with a TTL using `SETEX`.                                                        |
| `del(key)`                    | Invalidate a single cache key.                                                                 |
| `delPattern(pattern)`         | Invalidate all keys matching a glob pattern (e.g. `orders:*`).                                 |
| `getOrSet(key, ttl, fetcher)` | Read-through helper: returns cached value or calls `fetcher()`, stores result, and returns it. |

### Cache strategy per module

| Module         | Keys                                            | TTL    | Invalidated on                    |
| -------------- | ----------------------------------------------- | ------ | --------------------------------- |
| **Dashboard**  | `dashboard:summary`                             | 5 min  | Order create / update / delete    |
| **Orders**     | `orders:<search>:<page>:<limit>`, `orders:<id>` | 2 min  | Order create / update / cancel    |
| **Products**   | `products:list:*`, `products:detail:*`          | 5 min  | Product create / update / delete  |
| **Categories** | `categories:all`, `categories:<id>`             | 30 min | Category / product mutation       |
| **Customers**  | `customers:*`                                   | 5 min  | Customer create / update / delete |

> **Tenant-scoped keys:** services use logical keys (`orders:*`, `dashboard:summary`); `CacheService` stores them as `{CACHE_NAMESPACE:}t:{tenantId}:<key>`, and `delPattern` only ever matches the current company's keys. With no tenant in context the cache is skipped.
>
> **Graceful degradation:** If `UPSTASH_REDIS_REST_URL` or `UPSTASH_REDIS_REST_TOKEN` are not set, `CacheService` silently disables itself — the application continues to work normally without caching.

---

## 🔐 Role-Based Access Control (RBAC)

The system enforces security using a strict JWT-based Role-Based Access Control mechanism.

We define three primary roles:

- **`SUPER_ADMIN`**: Complete access to all system features, including system configuration and promoting users.
- **`ADMIN`**: Can manage orders, products, categories, and customers. Receives all in-app notifications.
- **`STAFF`**: Restricted access. Can view orders and create new ones, but cannot delete records or manage users.

**Implementation Highlight:**

```typescript
// Roles are enforced at the controller level using custom decorators
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Delete(':id')
remove(@Param('id') id: string) {
  return this.productsService.remove(+id);
}
```

> **Notifications are role-scoped:** `NotificationsService.createForAllAdmins()` queries `users` filtered by `role: { in: ['ADMIN', 'SUPER_ADMIN'] }` and `isActive: true` — within the current company only — so `STAFF` users never receive admin-level notifications.

Roles are **per company**: the `SUPER_ADMIN` is the owner of one company. Operating the whole platform is a separate flag, `users.isPlatformAdmin` (see below).

### Permission matrix (verified against the controllers)

Roles apply **inside one company**. `isPlatformAdmin` is an independent flag for operating the platform.

| Capability | STAFF | ADMIN | SUPER_ADMIN (owner) | Platform admin |
| --- | :---: | :---: | :---: | :---: |
| View dashboard, orders, products, customers, categories | ✅ | ✅ | ✅ | – (own company only) |
| Create / edit / cancel orders | ❌ | ✅ | ✅ | – |
| Create / edit / delete products, categories, customers; product images | ❌ | ✅ | ✅ | – |
| Export Excel / PDF, download invoices | ✅ | ✅ | ✅ | – |
| Own profile, avatar, password, notification bell | ✅ | ✅ | ✅ | – |
| Receive order notifications (persistent) | ❌ | ✅ | ✅ | – |
| Team: list members | ❌ | ✅ | ✅ | – |
| Team: invite | ❌ | STAFF only | STAFF / ADMIN | – |
| Team: lock / unlock | ❌ | STAFF only | everyone except self | – |
| Audit logs | ❌ | ❌ | ✅ (own company) | – |
| List all companies, suspend / reactivate | ❌ | ❌ | ❌ | ✅ (never its own company) |

> **Note on `STAFF`:** since the hardening release (PR #5) order creation and every write on business data require `ADMIN` or higher; `STAFF` is a read-and-export role. The bullet list above describes the original intent and is kept for history.
> Nobody can lock the company owner, change their own status, or create another `SUPER_ADMIN`.

---

## 🏢 Multi-Tenancy (Phase C)

One deployment serves many companies (tenants). Every business row carries a `tenantId`; existing data was migrated into **Default Company** (the demo account lives there).

### How isolation is enforced

| Layer | Mechanism |
| --- | --- |
| Request context | `nestjs-cls` (AsyncLocalStorage). `JwtStrategy` reloads the user + tenant on every request, rejects locked users / suspended companies (403 with `code`), then sets the tenant for the request. |
| Database | Prisma `$extends` extension (`src/prisma/tenant.extension.ts`) adds `where.tenantId` to every read/update/delete and stamps `tenantId` on every create for `User, Customer, Category, Product, Order, Notification, AuditLog`. No tenant in context → the query throws (fail closed). The column default is `current_setting('app.tenant_id')`, which the app never sets, so a raw unscoped `INSERT` fails with `NOT NULL`. |
| Foreign keys from the client | `customerId`, `productId`, `categoryId`, `parentId` are looked up through the scoped client before writing → another company's id is a 404. |
| Uniqueness | `@@unique([tenantId, sku])`, `@@unique([tenantId, slug])`, `@@unique([tenantId, orderCode])`; user e-mail stays globally unique (login does not ask for a company). |
| Order numbers | `tenant_sequences` row per company, incremented atomically inside the order transaction (`ORD-YYYYMMDD-NNN`, no `count()` race). Stock is decremented conditionally, so concurrent orders cannot oversell. |
| Cache | Keys prefixed `t:{tenantId}:` inside `CacheService`. |
| WebSocket | JWT handshake, rooms `tenant:{id}` / `user:{id}`; locking a user or suspending a company disconnects their sockets. |
| Audit log | Written with the request's tenant; passwords / tokens / secrets are redacted. A company's `SUPER_ADMIN` sees only its own logs. |
| Files & e-mail | Cloudinary folders `crm/{tenantId}/products|avatars`; customer e-mails are branded with the company name and HTML-escaped. |
| Frontend | React Query cache is cleared on login/logout; 403 `TENANT_SUSPENDED` / `USER_DEACTIVATED` wipes the session and shows the reason on the login page. |

### Accounts and roles

- **`POST /api/auth/register-company`** creates a company and its owner (`SUPER_ADMIN`) in one transaction. The old `/api/auth/register` returns **410** — nobody can self-join an existing company.
- **Team** (`/team`, `GET/POST /api/users`, `PATCH /api/users/:id/status`): the owner adds `ADMIN`/`STAFF`, an `ADMIN` adds only `STAFF`; nobody can lock themselves or the owner; locking revokes refresh tokens immediately.
- **Platform admin** (`/platform`, `GET /api/platform/tenants`, `PATCH /api/platform/tenants/:id/status`): lists companies with counts and suspends / reactivates them (never your own). The flag is granted only from the command line:

```bash
cd backend
npm run platform:admin -- owner@example.com            # grant
npm run platform:admin -- owner@example.com --revoke   # revoke
```

> Do not grant it to the public demo account.

### Migration (already applied in production)

Three migrations run by `prisma migrate deploy` (part of `npm run start:prod`): add nullable `tenantId` columns → backfill **Default Company** → make `tenantId` required and switch to tenant-compound unique indexes. `npm run db:tenant-check` verifies that no row is left without a tenant.

### Tests

- Unit tests mock `TenantContext` with `createTenantContextMock()` (`src/tenant/tenant-context.mock.ts`).
- `npm run test:e2e` runs two-company isolation tests over **real HTTP + WebSocket + PostgreSQL** (cross-company GET/PATCH/DELETE → 404, foreign ids rejected, dashboards/notifications/audit/sockets never cross, same SKU allowed across companies only, suspension). They only run when `DATABASE_URL` points at a non-`public` schema; CI runs them against a Postgres service container.

### ⚠️ Known limitation

Isolation is **row-level in application code**. It is only as correct as that code: a raw SQL query, a nested Prisma write that bypasses the extension, or a forgotten foreign-key check could leak data. The automated isolation tests guard the known paths. A planned hardening step is **PostgreSQL Row-Level Security** (policies on `tenantId = current_setting('app.tenant_id')`, set per transaction) as a second, database-enforced line of defence.

---

## 🔀 Business Workflows (Phase C)

The flows below are the ones that changed or were introduced with multi-tenancy. Each one is covered by an automated test (`backend/test/tenant-isolation.e2e-spec.ts`, unit specs) and was accepted manually in the browser.

### 1. Company onboarding — from visitor to first order

```mermaid
sequenceDiagram
    actor Owner as Visitor (future owner)
    participant FE as RegisterPage
    participant API as POST /auth/register-company
    participant DB as PostgreSQL (transaction)

    Owner->>FE: company name, name, e-mail, password (8–72)
    FE->>API: submit (rate limit 5 / 10 min / IP)
    API->>DB: e-mail globally unique?
    alt e-mail taken
        API-->>FE: 409 Conflict
    else
        API->>DB: INSERT tenants (slug from name, plan FREE)
        API->>DB: INSERT tenant_sequences (order, 0)
        API->>DB: INSERT users (role SUPER_ADMIN, tenantId)
        DB-->>API: COMMIT
        API-->>FE: access + refresh token, user { role, tenant }
        FE->>FE: clear React Query cache, store user + tenant
        FE-->>Owner: empty dashboard, company name in header
    end
    Note over Owner,FE: Activation path: add categories → products → customers → first order → invite team
```

### 2. Request lifecycle — how a request is pinned to one company

```mermaid
sequenceDiagram
    participant C as Client
    participant G as JwtAuthGuard / JwtStrategy
    participant T as TenantContext (CLS)
    participant S as Service
    participant P as Prisma + tenant extension
    participant DB as PostgreSQL

    C->>G: GET /api/customers (Bearer JWT with tenantId)
    G->>P: runWithoutTenant: load user + tenant by id
    alt token tenantId ≠ user.tenantId
        G-->>C: 401
    else user locked / company suspended
        G-->>C: 403 { code: USER_DEACTIVATED | TENANT_SUSPENDED }
    else ok
        G->>T: setTenantId(user.tenantId)
        G->>S: handler(request.user)
        S->>P: customer.findMany({ where: { search } })
        P->>DB: ... WHERE tenantId = 7 AND (search)
        DB-->>C: only company 7 rows
    end
    Note over P: no tenant in context → TenantContextMissingError (fail closed)
```

### 3. Team management — invite, lock, unlock

```mermaid
flowchart TD
    A["Owner / Admin opens Team page"] --> B{"Action"}
    B -->|Invite| C["POST /users {name, email, password, role}"]
    C --> D{"actor = ADMIN and role ≠ STAFF?"}
    D -->|yes| E["403 ADMIN can only invite STAFF"]
    D -->|no| F["User created in actor's company<br/>(e-mail must be globally unique)"]
    B -->|Lock| G["PATCH /users/:id/status {isActive:false}"]
    G --> H{"self? owner? ADMIN on non-STAFF?"}
    H -->|yes| I["403"]
    H -->|no| J["isActive = false<br/>delete refresh tokens<br/>disconnect user sockets"]
    J --> K["Member's next API call → 403 USER_DEACTIVATED<br/>frontend wipes session → /login?reason=USER_DEACTIVATED"]
    B -->|Unlock| L["PATCH /users/:id/status {isActive:true}<br/>member can log in again"]
```

### 4. Platform operations — suspend and reactivate a company

```mermaid
sequenceDiagram
    actor Op as Platform admin
    participant API as /platform/tenants
    participant DB as PostgreSQL
    participant GW as EventsGateway
    actor U as Users of company B

    Op->>API: GET /platform/tenants
    API-->>Op: companies + users / customers / orders counts
    Op->>API: PATCH /platform/tenants/B/status {isActive:false}
    alt B is the operator's own company
        API-->>Op: 403
    else
        API->>DB: tenants.isActive = false
        API->>DB: DELETE refresh_tokens WHERE tenantId = B
        API->>GW: disconnectTenant(B)
        GW-->>U: sockets closed
        U->>API: any request → 403 TENANT_SUSPENDED → login page explains why
        Op->>API: PATCH ... {isActive:true} → company B can log in again, data intact
    end
```

### 5. Order creation — per-company numbering, no overselling

```mermaid
sequenceDiagram
    participant C as Admin
    participant S as OrdersService
    participant DB as PostgreSQL (transaction)
    participant GW as EventsGateway
    participant N as NotificationsService

    C->>S: POST /orders { customerId, items }
    S->>DB: customer exists in this company? (else 404)
    S->>DB: products exist in this company? (else 404)
    S->>DB: UPSERT tenant_sequences SET value = value + 1 RETURNING value
    S->>DB: INSERT order ORD-YYYYMMDD-NNN + items + history
    loop each item
        S->>DB: UPDATE products SET stock = stock - q WHERE id AND stock >= q
        alt 0 rows updated
            DB-->>C: ROLLBACK → 400 "no longer has enough stock"
        end
    end
    DB-->>S: COMMIT
    S->>GW: order:created → room tenant:{id} only
    S->>N: notify ADMIN / SUPER_ADMIN of this company
    S-->>C: 201 + branded confirmation e-mail to the customer (async)
```

### 6. Real-time connection — authenticated sockets and company rooms

```mermaid
sequenceDiagram
    participant B as Browser
    participant GW as EventsGateway
    participant DB as PostgreSQL

    B->>GW: connect { auth: { token } } (read fresh on every reconnect)
    GW->>GW: verify JWT
    GW->>DB: user active? company active? tenant matches?
    alt invalid
        GW-->>B: auth:error, disconnect
    else valid
        GW->>GW: join tenant:{tenantId}, user:{userId}
        GW-->>B: events of this company only
    end
```

### 7. Session end and token refresh

```mermaid
flowchart LR
    A["Several requests get 401<br/>(access token expired)"] --> B["ONE shared POST /auth/refresh<br/>(single-flight)"]
    B -->|200| C["store rotated tokens<br/>retry every waiting request"]
    B -->|"401 / 403"| D["forceLogout(reason)"]
    E["Any request → 403 TENANT_SUSPENDED / USER_DEACTIVATED"] --> D
    D --> F["clear tokens, persisted store,<br/>React Query cache, socket"]
    F --> G["/login?reason=… banner"]
```

On the server the refresh token is **claimed atomically** (`deleteMany` + `count`): of N parallel refreshes with one token exactly one succeeds, the others get a clean 401.

### 8. Zero-surprise schema migration on deploy

```mermaid
flowchart TD
    A["merge to main"] --> B["Render build"]
    B --> C["start: prisma migrate deploy"]
    C --> D["Step 1: add tenants, tenant_sequences,<br/>nullable tenantId columns"]
    D --> E["Step 2: create Default Company,<br/>backfill all rows, seed order counter"]
    E --> F["Step 3: catch up rows written by the old instance,<br/>bump counter, assert no NULL,<br/>NOT NULL + fail-closed DEFAULT,<br/>tenant-compound unique indexes"]
    F --> G["node dist/main.js"]
    G --> H["smoke test + Render logs"]
    C -.->|"migration fails"| X["new instance never starts,<br/>old version keeps serving"]
```

Rehearsed on a copy of production data (including simulated writes from the old instance between steps 2 and 3) before the real run; a JSON backup of the `public` schema was taken first and Neon point-in-time restore is the second safety net.

---

## 🗄️ Database ERD (Entity Relationship Diagram)

> Updated for Phase C: `tenants` and `tenant_sequences` are new, and every business table carries `tenantId`.

```mermaid
erDiagram
    tenants {
        Int id PK
        String name
        String slug UK
        String plan
        Boolean isActive
        DateTime createdAt
        DateTime updatedAt
    }

    tenant_sequences {
        Int tenantId PK,FK
        String name PK
        Int value
    }

    users {
        Int id PK
        Int tenantId FK
        Boolean isPlatformAdmin
        String name
        String email
        String password
        Role role
        String avatar
        Boolean isActive
        DateTime createdAt
        DateTime updatedAt
    }

    customers {
        Int id PK
        Int tenantId FK
        String fullName
        String email
        String phone
        String address
        String note
        DateTime createdAt
        DateTime updatedAt
    }

    categories {
        Int id PK
        Int tenantId FK
        String name
        String slug
        String description
        Int parentId FK
        DateTime createdAt
    }

    products {
        Int id PK
        Int tenantId FK
        String title
        String sku
        String description
        String image
        String imagePublicId
        String thumbnail
        Decimal price
        Int stockQuantity
        Boolean isActive
        Int categoryId FK
        DateTime createdAt
        DateTime updatedAt
    }

    orders {
        Int id PK
        Int tenantId FK
        String orderCode
        Decimal totalPrice
        OrderStatus status
        Int customerId FK
        Int createdById FK
        DateTime createdAt
        DateTime updatedAt
    }

    order_items {
        Int id PK
        Int quantity
        Decimal unitPrice
        Decimal subtotal
        Int orderId FK
        Int productId FK
    }

    order_histories {
        Int id PK
        String action
        String description
        Int orderId FK
        Int createdById FK
        DateTime createdAt
    }

    refresh_tokens {
        Int id PK
        String token
        Int userId FK
        Int tenantId
        DateTime expiresAt
        DateTime createdAt
    }

    password_reset_tokens {
        Int id PK
        String token
        Int userId FK
        DateTime expiresAt
        DateTime createdAt
    }

    notifications {
        Int id PK
        Int tenantId FK
        String title
        String message
        String type
        Boolean isRead
        Json metadata
        Int userId FK
        DateTime createdAt
    }

    audit_logs {
        Int id PK
        Int tenantId FK
        String action
        String entity
        Int entityId
        Json before
        Json after
        String ipAddress
        String userAgent
        DateTime createdAt
        Int userId FK
        String userName
        String userRole
    }

    tenants ||--o{ users : "employs"
    tenants ||--o{ customers : "owns"
    tenants ||--o{ categories : "owns"
    tenants ||--o{ products : "owns"
    tenants ||--o{ orders : "owns"
    tenants ||--o{ notifications : "scopes"
    tenants ||--o{ audit_logs : "scopes"
    tenants ||--o{ tenant_sequences : "numbers"

    users ||--o{ orders : "creates"
    users ||--o{ audit_logs : "performs"
    users ||--o{ order_histories : "logs"
    users ||--o{ refresh_tokens : "owns"
    users ||--o| password_reset_tokens : "owns"
    users ||--o{ notifications : "receives"

    customers ||--o{ orders : "places"

    categories ||--o{ categories : "parent/child"
    categories ||--o{ products : "contains"

    products ||--o{ order_items : "included_in"

    orders ||--|{ order_items : "has"
    orders ||--o{ order_histories : "tracks"
```

### `notifications` table — new in this release

| Column      | Type       | Description                                                                     |
| ----------- | ---------- | ------------------------------------------------------------------------------- |
| `id`        | `Int PK`   | Auto-increment primary key                                                      |
| `title`     | `String`   | Short notification title (e.g. `"🛒 New Order Received"`)                       |
| `message`   | `String`   | Full human-readable message                                                     |
| `type`      | `String`   | Event type: `order_created`, `order_paid`, `order_completed`, `order_cancelled` |
| `isRead`    | `Boolean`  | Read/unread flag, defaults to `false`                                           |
| `metadata`  | `Json?`    | Arbitrary context — e.g. `{ orderId, orderCode, status }` for navigation        |
| `userId`    | `Int FK`   | Recipient user (cascades on user delete)                                        |
| `createdAt` | `DateTime` | Timestamp                                                                       |

### `audit_logs` table — new in this release

| Column      | Type       | Description                                                                     |
| ----------- | ---------- | ------------------------------------------------------------------------------- |
| `id`        | `Int PK`   | Auto-increment primary key                                                      |
| `action`    | `String`   | Event type: `CREATE`, `UPDATE`, `DELETE`                                        |
| `entity`    | `String`   | Entity name (e.g. `Order`, `Product`, `Customer`)                               |
| `entityId`  | `Int?`     | ID of the entity that was mutated                                               |
| `before`    | `Json?`    | State of the entity before mutation                                             |
| `after`     | `Json?`    | State of the entity after mutation                                              |
| `ipAddress` | `String?`  | IP address of the user who performed the action                                 |
| `userAgent` | `String?`  | User agent string of the user who performed the action                          |
| `createdAt` | `DateTime` | Timestamp                                                                       |
| `userId`    | `Int FK`   | User who performed the action                                                   |
| `userName`  | `String`   | Name of the user (denormalized for safety)                                      |
| `userRole`  | `String`   | Role of the user at the time of action                                          |
| `tenantId`  | `Int FK`   | Company the action belongs to (Phase C); secrets in `before`/`after` are redacted |

### `tenants` table — new in Phase C

| Column      | Type       | Description                                                                 |
| ----------- | ---------- | --------------------------------------------------------------------------- |
| `id`        | `Int PK`   | Company id — the value carried in the JWT `tenantId` claim                  |
| `name`      | `String`   | Display name (header, sidebar, e-mail branding)                             |
| `slug`      | `String`   | Globally unique, generated from the name (`cong-ty-alpha-2`)                |
| `plan`      | `String`   | `FREE` \| `PRO` \| `ENTERPRISE` — stored and shown, **not enforced yet**     |
| `isActive`  | `Boolean`  | `false` = suspended by a platform admin: every request returns 403          |
| `createdAt` / `updatedAt` | `DateTime` | Timestamps                                                     |

### `tenant_sequences` table — new in Phase C

| Column     | Type          | Description                                                                 |
| ---------- | ------------- | --------------------------------------------------------------------------- |
| `tenantId` | `Int PK, FK`  | Company (cascade delete)                                                    |
| `name`     | `String PK`   | Counter name — currently `order`                                            |
| `value`    | `Int`         | Last value handed out; incremented with one atomic `UPSERT … RETURNING`     |

### Tenant scope per table

| Table | `tenantId` | Filtered automatically | Unique keys | How it stays isolated |
| --- | :---: | :---: | --- | --- |
| `users` | ✅ | ✅ | `email` (global) | extension; login looks up by e-mail with an explicit bypass |
| `customers` | ✅ | ✅ | – | extension |
| `categories` | ✅ | ✅ | `(tenantId, slug)` | extension + parent must belong to the same company |
| `products` | ✅ | ✅ | `(tenantId, sku)` | extension + category checked on create / move |
| `orders` | ✅ | ✅ | `(tenantId, orderCode)` | extension + customer / products checked |
| `notifications` | ✅ | ✅ | – | extension |
| `audit_logs` | ✅ | ✅ | – | written with `runAsTenant` |
| `order_items`, `order_histories` | – | – | – | only reached through a scoped `order` |
| `refresh_tokens` | nullable | – | `token` | looked up by token, then tenant re-checked |
| `password_reset_tokens` | – | – | `token`, `userId` | looked up by token |
| `tenants`, `tenant_sequences` | – | – | `slug` / `(tenantId, name)` | platform service / order service only |

> The `tenantId` column default is `NULLIF(current_setting('app.tenant_id', true), '')::int`. The application never sets that variable, so any raw `INSERT` that forgets the tenant fails with `NOT NULL` instead of silently landing in the wrong company.

---

## 🔄 API Request Flow

### Cached read (e.g. listing orders)

```mermaid
sequenceDiagram
    participant Client as React App
    participant Guard as JWT & RBAC Guard
    participant Service as OrdersService
    participant Cache as CacheService (Redis)
    participant DB as Prisma (PostgreSQL)

    Client->>Guard: GET /api/orders (JWT Token)
    Guard-->>Client: 401 Unauthorized (if invalid)
    Guard->>Service: Token valid

    Service->>Cache: get("orders:all:1:10")
    alt Cache HIT
        Cache-->>Service: Cached JSON ✅
        Service-->>Client: 200 OK (from cache, ~5ms)
    else Cache MISS
        Cache-->>Service: null
        Service->>DB: SELECT orders ...
        DB-->>Service: Rows
        Service->>Cache: set("orders:all:1:10", data, 120s)
        Service-->>Client: 200 OK (from DB)
    end
```

### Write path (create order → invalidate cache → emit WebSocket → persist notification)

```mermaid
sequenceDiagram
    participant Client as React App
    participant Guard as JWT & RBAC Guard
    participant Controller as OrdersController
    participant Service as OrdersService
    participant DB as Prisma (PostgreSQL)
    participant Cache as CacheService (Redis)
    participant GW as EventsGateway
    participant Notif as NotificationsService
    participant Mail as MailService

    Client->>Guard: POST /api/orders (JWT Token)
    Guard->>Controller: Token Valid
    Controller->>Service: createOrder(dto, userId)

    Service->>DB: BEGIN TRANSACTION
    DB-->>Service: Validate customer, validate stock per item
    Service->>DB: INSERT order + order_items, DECREMENT stock, INSERT order_history
    Service->>DB: COMMIT
    DB-->>Service: Order ✅

    Service->>GW: emitOrderCreated(...)
    Service->>GW: emitNotification("New order created!", "success")
    GW-->>Client: order:created (WebSocket broadcast to all tabs)

    Service->>Notif: createForAllAdmins({ title, message, type, metadata })
    Notif->>DB: INSERT notifications (one row per ADMIN/SUPER_ADMIN)

    Service->>Mail: sendOrderConfirmation(customer.email, ...) [async, fire-and-forget]

    Service->>Cache: del("dashboard:summary")
    Service->>Cache: delPattern("orders:*")
    Service->>Cache: delPattern("products:*")

    Service-->>Controller: Return Order
    Controller-->>Client: 201 Created (JSON)
```

> **Phase C changes to both flows:** cache keys are logical in code (`orders:all:1:10`) but stored as `{CACHE_NAMESPACE:}t:{tenantId}:orders:all:1:10`, so `delPattern('orders:*')` only clears the caller's company; every Prisma query above runs through the tenant extension; the WebSocket events go to the company room `tenant:{id}` instead of all tabs; notifications reach only the admins of that company; the order code comes from the per-company sequence. The detailed version is [workflow 5](#5-order-creation--per-company-numbering-no-overselling).

---

## 📖 API Reference

Interactive documentation: **`/api/docs`** (Swagger). All routes are prefixed with `/api`; all except `/auth/*` need `Authorization: Bearer <accessToken>`. Every route below is automatically scoped to the caller's company.

| Area | Endpoint | Roles | Notes |
| --- | --- | --- | --- |
| Auth | `POST /auth/register-company` | public | Creates company + owner. 5 req / 10 min / IP |
| | `POST /auth/login` | public | 20 req / min. Locked user / suspended company → 403 with `code` |
| | `POST /auth/refresh` | public | Rotating, one-time refresh token. 60 req / min |
| | `POST /auth/logout` | public | Revokes the refresh token |
| | `POST /auth/forgot-password`, `POST /auth/reset-password` | public | Token e-mailed via Resend |
| | `POST /auth/register` | – | **410 Gone** (replaced by register-company) |
| Users & team | `GET/PATCH /users/profile`, `PATCH /users/avatar`, `PATCH /users/password` | any | Own account |
| | `GET /users`, `POST /users`, `PATCH /users/:id/status` | ADMIN+ | Team list / invite / lock-unlock (rules in the permission matrix) |
| Platform | `GET /platform/tenants` | platform admin | Companies with counts |
| | `PATCH /platform/tenants/:id/status` | platform admin | Suspend / reactivate (not your own) |
| Business data | `GET /customers`, `/products`, `/categories`, `/orders` (+ `/:id`) | any | Search + pagination |
| | `POST/PATCH/DELETE` on the same resources, `PATCH /orders/:id/cancel` | ADMIN+ | Foreign ids from another company → 404 |
| | `POST/DELETE /upload/products/:id/image` | ADMIN+ | Cloudinary `crm/{tenantId}/products` |
| Insights | `GET /dashboard/summary` | any | Cached per company |
| | `GET /export/{customers,products,orders}/excel`, `/export/orders/pdf`, `/export/orders/:id/invoice` | any | Only the caller's company |
| | `GET /audit-logs`, `GET /audit-logs/stats` | SUPER_ADMIN | Own company only, secrets redacted |
| Notifications | `GET /notifications`, `PATCH /:id/read`, `PATCH /read-all`, `DELETE /:id`, `DELETE /clear/read` | any | Own notifications |

**Error contract used by the frontend**

| Status | `code` | Meaning | Frontend behaviour |
| --- | --- | --- | --- |
| 400 | – | Validation failed, unknown field (incl. a client-sent `tenantId`), out of stock | Toast with the message |
| 401 | – | Missing / expired / foreign token | One shared refresh, then retry; else logout |
| 403 | `TENANT_SUSPENDED` | Company suspended by the platform | Wipe session → login banner |
| 403 | `USER_DEACTIVATED` | Account locked by the company | Wipe session → login banner |
| 403 | – | Role not allowed | Toast, stay on page |
| 404 | – | Not found **or belongs to another company** (never reveals existence) | Toast / empty state |
| 409 | – | Duplicate e-mail / SKU / slug | Toast |
| 410 | – | `/auth/register` retired | Register page uses register-company |
| 429 | – | Rate limit | Toast |

---


## 📁 Folder Structure

```text
crm-system/
├── docker-compose.yml            # Local dev: spins up frontend + backend
├── .env                          # Root-level env (Docker references)
├── .env.docker                   # Docker-specific env overrides
│
├── frontend/                     # React 19 + Vite 8 SPA
│   ├── e2e/                      # Playwright E2E test specs
│   ├── public/                   # Static public assets
│   ├── src/
│   │   ├── App.tsx               # Root router (BrowserRouter + QueryClientProvider)
│   │   ├── main.tsx              # React entry point
│   │   ├── index.css             # Global CSS, Tailwind layers, dark-mode scrollbar
│   │   │
│   │   ├── assets/               # Static assets & icons
│   │   │
│   │   ├── components/           # Reusable UI components
│   │   │   ├── ConnectionStatus.tsx  # 🔴 Live WebSocket indicator (green pulse / gray)
│   │   │   ├── DataTable.tsx         # Generic sortable table
│   │   │   ├── EmptyState.tsx        # Empty-list placeholder
│   │   │   ├── ErrorBoundary.tsx     # React error boundary wrapper
│   │   │   ├── ExportButton.tsx      # Excel / PDF export trigger
│   │   │   ├── Header.tsx            # Top bar: menu toggle, ConnectionStatus,
│   │   │   │                         #   ThemeToggle, NotificationBell, avatar dropdown
│   │   │   ├── LoadingSpinner.tsx    # Spinner for async states
│   │   │   ├── NotificationBell.tsx  # 🔔 Bell icon, unread badge, dropdown panel
│   │   │   ├── Pagination.tsx        # Page navigation control
│   │   │   ├── SearchInput.tsx       # Debounced search field
│   │   │   ├── Sidebar.tsx           # Collapsible navigation sidebar (dark bg)
│   │   │   ├── ThemeToggle.tsx       # 🌗 Sun/Moon toggle button
│   │   │   └── ui/                   # shadcn/ui primitive components
│   │   │
│   │   ├── hooks/                # Custom React hooks
│   │   │   ├── useSocket.ts      # 🔌 Singleton Socket.io connection manager
│   │   │   ├── useRealtime.ts    # 📡 Event subscriptions, query invalidation, toasts
│   │   │   └── useDebounce.ts    # Search input debounce utility
│   │   │
│   │   ├── layouts/
│   │   │   └── CRMLayout.tsx     # Shell: Sidebar (desktop/mobile) + Header + <Outlet>
│   │   │
│   │   ├── lib/                  # Shared utilities
│   │   │   ├── axios.ts          # Axios instance with base URL + JWT interceptors
│   │   │   │                     #   (single-flight refresh, 403 lock → forceLogout)
│   │   │   ├── session.ts        # 🔒 clearLocalSession / forceLogout(reason) / logout messages
│   │   │   ├── queryClient.ts    # Shared React Query client (cleared on login/logout)
│   │   │   ├── team-rules.ts     # canManage(actor, member) — mirrors the API rules
│   │   │   └── api-error.ts      # apiErrorMessage / apiErrorCode helpers
│   │   │
│   │   ├── pages/                # Route-level page components
│   │   │   ├── DashboardPage.tsx     # Stats cards + recent orders + orders by status
│   │   │   ├── CategoriesPage.tsx    # Category CRUD with parent/child hierarchy
│   │   │   ├── ProductsPage.tsx      # Product CRUD with image upload
│   │   │   ├── CustomersPage.tsx     # Customer management
│   │   │   ├── OrdersPage.tsx        # Order list with search & pagination
│   │   │   ├── CreateOrderPage.tsx   # Multi-item order creation wizard
│   │   │   ├── OrderDetailPage.tsx   # Order detail, status change, history timeline
│   │   │   ├── ProfilePage.tsx       # Avatar upload, name edit, password change
│   │   │   ├── LoginPage.tsx         # Email/password login
│   │   │   ├── RegisterPage.tsx      # Register a new company (tenant + owner)
│   │   │   ├── TeamPage.tsx          # 👥 Team members: invite, lock / unlock (ADMIN+)
│   │   │   ├── PlatformPage.tsx      # 🛰️ Companies console: counts, suspend / activate
│   │   │   ├── AuditLogsPage.tsx     # 🕵️ Audit trail (SUPER_ADMIN)
│   │   │   ├── ForgotPasswordPage.tsx  # Request password reset email
│   │   │   └── ResetPasswordPage.tsx   # Token-based password reset
│   │   │
│   │   ├── routes/
│   │   │   ├── ProtectedRoute.tsx    # Guards authenticated pages; redirects to /login
│   │   │   └── RequireRole.tsx       # Role / platform-admin gate for /team and /platform
│   │   │
│   │   ├── services/             # API communication layer (Axios wrappers)
│   │   │   ├── category.service.ts
│   │   │   ├── customer.service.ts
│   │   │   ├── dashboard.service.ts
│   │   │   ├── notification.service.ts  # 🔔 GET, mark-read, delete notifications
│   │   │   ├── order.service.ts
│   │   │   ├── product.service.ts
│   │   │   ├── user.service.ts          # Profile, avatar, password change
│   │   │   ├── team.service.ts          # 👥 List / invite / lock team members
│   │   │   ├── platform.service.ts      # 🛰️ Companies list, suspend / activate
│   │   │   └── audit.service.ts         # Audit log queries
│   │   │
│   │   ├── store/                # Zustand global state
│   │   │   ├── auth.store.ts     # User session: user (role, tenant, isPlatformAdmin), login/logout
│   │   │   └── theme.store.ts    # 🌗 Theme: light/dark, persist to localStorage
│   │   │
│   │   ├── types/                # Shared TypeScript interfaces & enums
│   │   └── utils/                # Helper utilities (formatting, etc.)
│   │
│   ├── playwright.config.ts      # E2E test configuration
│   ├── tailwind.config.js        # Tailwind config (dark mode: 'class')
│   ├── vite.config.ts            # Vite build configuration
│   └── nginx.conf                # Nginx config for production Docker image
│
└── backend/                      # NestJS 11 application
    ├── prisma/
    │   ├── schema.prisma         # Database schema & enums (all models)
    │   ├── migrations/           # Prisma migration history (incl. 3-step tenant migration)
    │   ├── seed-tenant-migration.ts   # Backfill / --check that no row lacks a tenant
    │   └── promote-platform-admin.ts  # npm run platform:admin -- <email> [--revoke]
    ├── src/
    │   ├── main.ts               # Bootstrap: Swagger, CORS, pipes, Helmet
    │   ├── app.setup.ts          # configureApp(): prefix, Helmet, CORS, pipes, filter,
    │   │                         #   audit interceptor — shared by main.ts and e2e tests
    │   ├── app.module.ts         # Root module (imports all feature modules)
    │   ├── instrument.ts         # 🛡️ Sentry profiling & tracing setup
    │   │
    │   ├── audit/                # 🕵️ Audit log tracking (mutations)
    │   ├── auth/                 # JWT auth: login, register, refresh, forgot/reset password
    │   ├── cache/                # ⚡ Global Redis cache (Upstash)
    │   │   ├── cache.module.ts   #   @Global() module
    │   │   └── cache.service.ts  #   get / set / del / delPattern / getOrSet
    │   ├── categories/           # Category CRUD (parent/child hierarchy)
    │   ├── common/               # Shared DTOs, pagination helpers, interfaces
    │   ├── config/               # Environment & Cloudinary configuration
    │   ├── customers/            # Customer CRUD
    │   ├── dashboard/            # Analytics aggregation (stats, recent orders)
    │   ├── decorators/           # @CurrentUser(), @Roles()
    │   ├── export/               # Excel (.xlsx) & PDF generation
    │   ├── filters/              # Global HTTP exception filter
    │   ├── gateway/              # 🔴 WebSocket real-time (Socket.io)
    │   │   ├── gateway.module.ts #   @Global() module
    │   │   └── events.gateway.ts #   emitOrderCreated / emitOrderUpdated /
    │   │                         #   emitDashboardUpdated / emitNotification
    │   ├── guards/               # JwtAuthGuard, JwtStrategy (tenant + lock checks),
    │   │                         #   RolesGuard, PlatformAdminGuard
    │   ├── mail/                 # Transactional email (Resend) + HTML templates
    │   ├── notifications/        # 🔔 Persistent notification system
    │   │   ├── notifications.module.ts
    │   │   ├── notifications.service.ts  # create / createForAllAdmins / findAll /
    │   │   │                             # markAsRead / markAllAsRead / remove / clearRead
    │   │   ├── notifications.controller.ts  # REST endpoints for the notification bell
    │   │   ├── notifications.controller.spec.ts
    │   │   └── notifications.service.spec.ts
    │   ├── orders/               # Order lifecycle (create tx, update, cancel, history)
    │   ├── platform/             # 🛰️ Platform admin: list companies, suspend / activate
    │   ├── prisma/               # PrismaService wrapper
    │   │   └── tenant.extension.ts   # 🏢 Automatic tenant filtering (fail closed)
    │   ├── tenant/               # 🏢 TenantContext (nestjs-cls) + test mock
    │   ├── products/             # Product CRUD + Cloudinary image management
    │   ├── upload/               # Multipart image upload handling (Multer)
    │   └── users/                # User management, profile, avatar, password
    └── test/                     # Jest E2E integration tests (real PostgreSQL, non-public schema)
        ├── tenant-isolation.e2e-spec.ts  # Two companies over HTTP + WebSocket
        ├── tenant-prisma.e2e-spec.ts     # Extension isolation at the Prisma layer
        └── app.e2e-spec.ts               # Smoke: auth required, 410, validation
```

---

## 🚀 Environment Setup & Local Development

### 1. Prerequisites

- **Node.js** (v18 or higher)
- **PostgreSQL** database (Local or Neon)
- **Docker** and **Docker Compose** (optional, for containerized setup)
- **Cloudinary** account (for image uploads)
- **Upstash** account (optional, for Redis caching)

### 2. Quick Start with Docker 🐳

The easiest way to run the application locally is using Docker Compose.

```bash
# 1. Copy the Docker environment file
cp .env.docker .env

# 2. Start the application (builds both services)
docker-compose up --build
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:3000/api`
- Swagger Docs: `http://localhost:3000/api/docs`
- WebSocket: `ws://localhost:3000`

### 3. Manual Setup (Without Docker)

#### Backend Setup

```bash
cd backend
npm install
cp .env.example .env   # then fill in values below
```

**Required `.env` variables (Backend):**

```env
DATABASE_URL="postgresql://user:pass@localhost:5432/crm?schema=public"
JWT_SECRET="your_super_secret_jwt_key"
JWT_EXPIRES_IN="1d"
JWT_REFRESH_SECRET="your_refresh_secret"
JWT_REFRESH_EXPIRES_IN="7d"

# Cloudinary (for product & avatar images)
CLOUDINARY_CLOUD_NAME="your_cloud_name"
CLOUDINARY_API_KEY="your_api_key"
CLOUDINARY_API_SECRET="your_api_secret"

# Resend API (for order confirmation & status emails)
RESEND_API_KEY="re_123456789"
MAIL_FROM="CRM System <onboarding@resend.dev>"
FRONTEND_URL="http://localhost:5173"

# Upstash Redis (optional — caching is disabled gracefully if omitted)
UPSTASH_REDIS_REST_URL="https://<your-db>.upstash.io"
UPSTASH_REDIS_REST_TOKEN="your_upstash_token"
# Optional prefix so local/staging can share a Redis with production safely
CACHE_NAMESPACE="local"
```

> **Note:** `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are **optional**. If omitted, `CacheService` logs a warning and the app runs normally without caching.
>
> **WebSocket** requires no extra configuration — it shares the same HTTP port as the REST API.

**Run Database Migrations & Start Server:**

```bash
npx prisma migrate dev --name init
npx prisma db seed        # optional seed script
npm run start:dev
```

- API: `http://localhost:3000/api`
- Swagger Docs: `http://localhost:3000/api/docs`
- WebSocket: `ws://localhost:3000`

#### Frontend Setup

```bash
cd frontend
npm install
cp .env.example .env.local   # then fill in values below
```

**Required `.env.local` variables (Frontend):**

```env
VITE_API_URL="http://localhost:3000/api"
```

> The WebSocket URL is derived automatically from `VITE_API_URL` by stripping `/api` — no extra variable needed.

**Start the Development Server:**

```bash
npm run dev
```

- App: `http://localhost:5173`

#### Running Tests

```bash
# Backend unit tests
cd backend && npm test

# Backend unit tests with coverage
cd backend && npm run test:cov

# Two-company isolation tests (real DB — use a NON-public schema!)
cd backend && DATABASE_URL="postgresql://...&schema=crm_test" npx prisma migrate deploy
cd backend && DATABASE_URL="postgresql://...&schema=crm_test" npm run test:e2e

# Frontend unit tests
cd frontend && npm test

# Frontend E2E tests (requires a running app)
cd frontend && npm run test:e2e
```

---

## 🛳️ Deployment Architecture

We utilize continuous deployment mechanisms and GitHub Actions for rapid and safe delivery:

- **CI/CD (GitHub Actions):** Automated workflows (`ci.yml`, `deploy.yml`) run on every push and pull request to ensure code quality (linting, tests) and trigger deployments. Since Phase C, `ci.yml` also runs the **`backend-isolation`** job: a throwaway `postgres:16` container, `prisma migrate deploy` from an empty database, `db:tenant-check`, then the two-company e2e suite — the Docker build only runs if it passes. GitGuardian scans every pull request for secrets.
- **Frontend (Vercel):** Automatically builds and deploys the React SPA on every push to the `main` branch. Environment variables for production are managed in the Vercel dashboard. `vercel.json` handles SPA routing rewrites.
- **Backend (Render):** Connected to the GitHub repository. Builds the NestJS app, runs Prisma migrations, and serves both the REST API and the WebSocket server on the same port. Migrations run at **start** (`start:prod` = `prisma migrate deploy && node dist/main.js`), so a failing migration never replaces the running version.
- **Database (Neon.tech):** Serverless Postgres scales automatically and connects to the Render backend via secure connection pooling.
- **Cache (Upstash):** Serverless Redis accessed over HTTPS REST API. Set two environment variables in Render and caching is enabled automatically.
- **Image Storage (Cloudinary):** Product images and user avatars are uploaded to Cloudinary. Public IDs are stored in the database for deletion management.
- **WebSocket:** Served by the same NestJS process on Render — no additional infrastructure needed. Socket.io falls back to HTTP long-polling if WebSocket connections are restricted.

```mermaid
graph LR
    GitHub -->|push to main| GH_Actions[GitHub Actions CI/CD]
    GH_Actions -->|deploy| Vercel[Vercel - Frontend]
    GH_Actions -->|deploy| Render[Render - Backend]
    Vercel -->|API calls| Render
    Render -->|query| Neon[(Neon PostgreSQL)]
    Render -->|cache| Upstash[(Upstash Redis)]
    Render -->|images| Cloudinary[Cloudinary]
    Render -->|emails| Resend[Resend]
```

### Operations runbook (Phase C)

| Topic | Current setup | How to operate |
| --- | --- | --- |
| Deploy | Merge to `main` → Render auto-deploy (commit trigger **and** the `deploy.yml` hook; one of the two is cancelled) · Vercel Git integration | Watch the Render deploy reach `live`, then run the smoke test below |
| Migrations | `start:prod` = `prisma migrate deploy && node dist/main.js` | A failing migration stops the new instance; the old one keeps serving. Fix forward with a new migration; never edit an applied one |
| Pre-deploy backup | JSON dump of every `public` table + Neon point-in-time restore | Take a dump before any migration that rewrites data |
| Verify data | `npm run db:tenant-check` | Must print `No NULL tenantId left` |
| Smoke test | login demo → dashboard → register a throwaway company → cross-company GET returns 404 → socket connects | Same checks as `tenant-isolation.e2e-spec.ts`, against production |
| Platform admin | `npm run platform:admin -- <email> [--revoke]` (needs production `DATABASE_URL`) | Grant to named operators only; never to the public demo account |
| Suspend a company | Platform page or `PATCH /api/platform/tenants/:id/status` | Takes effect on the next request; sockets dropped immediately |
| Observability | Sentry (frontend + backend, replays mask all text and media), Render logs | Alert on new 5xx; `AllExceptionsFilter` logs method + path |
| Cache | Upstash Redis, optional, keys `{CACHE_NAMESPACE:}t:{tenantId}:…` | If Redis is unreachable the app keeps working without cache (current state: the Upstash database must be recreated) |
| Secrets | Render / Vercel dashboards; CI uses a throwaway Postgres with trust auth and a random JWT secret | GitGuardian scans every PR |

---

## 🧭 Product Vision & Commercial Operations (Vietnam)

### Vision

> **The order-and-customer operating system for Vietnamese SMEs — simple enough for a 5-person shop, safe enough for a 200-person distributor, and AI-native from day one.**

Phase C turns a single-company demo into a platform: one deployment, many companies, strict isolation, self-service onboarding and an operator console. That is the minimum foundation for selling the product as SaaS.

### Who it is for

| Segment | Typical profile | Pain today | Why this product |
| --- | --- | --- | --- |
| Social-commerce & online shops | 2–20 staff selling through Facebook, Zalo, TikTok Shop, Shopee | Orders scattered in chats and spreadsheets, stock mistakes, no customer history | One order book with real-time stock, customer history, export to Excel |
| B2B distributors / wholesalers | 10–200 staff, sales team + warehouse | Overselling, no audit trail, owner cannot see who changed what | Atomic stock, per-company order numbers, audit log, roles |
| Service SMEs (spa, education, repair) | 5–50 staff, repeat customers | No CRM, manual reminders | Customer records, notifications, team roles |
| Agencies / franchises (later) | Several branches or client companies | Separate tools per branch | Multi-company accounts on the same platform |

Vietnamese enterprises are overwhelmingly small and medium-sized, mobile-first, and already pay monthly for POS/accounting tools — the willingness to pay for a focused, local, affordable tool exists; the gap is products that are **simple, Vietnamese-first and trustworthy with data**.

### Positioning against the market

| | Global CRMs (HubSpot, Salesforce, Zoho) | Local suites (e.g. MISA AMIS, Base.vn, Getfly, KiotViet, Sapo) | **This product** |
| --- | --- | --- | --- |
| Price for a small team | High, USD | Medium, bundled suites | Low entry (free tier), VND pricing |
| Fit for VN workflows (Zalo, COD, e-invoice) | Weak | Strong | Planned as first-class integrations |
| Time to first value | Days–weeks | Days | **Minutes** (self-service company sign-up) |
| Real-time collaboration | Varies | Varies | Built in (WebSocket per company) |
| AI | Add-on, English-first | Emerging | Roadmap: Vietnamese-first assistant on tenant-isolated data |

The wedge is **order management with live stock for small teams**, not "another full CRM": win on speed of onboarding and reliability, then expand into customer engagement and AI.

### Packaging & pricing (hypothesis to validate)

The `tenants.plan` column already stores `FREE | PRO | ENTERPRISE`; enforcement and billing are roadmap items.

| Plan | Indicative price (VND / company / month) | Limits & features |
| --- | --- | --- |
| **FREE** | 0 | 3 users, ~300 orders / month, core CRM + orders, Excel export, community support |
| **PRO** | ~299,000 – 499,000 | 15 users, unlimited orders, audit log, PDF invoices, branded e-mails, Zalo notifications, priority support |
| **ENTERPRISE** | from ~2,000,000 (annual contract) | Unlimited users, SSO, data export / retention SLA, dedicated database or RLS-isolated cluster, onboarding & training, e-invoice integration |

Payments via **VietQR / bank transfer, MoMo, VNPay, ZaloPay**; annual prepay discount; VAT e-invoices issued for every subscription.

### Go-to-market

1. **Product-led acquisition** — free tier + public demo; activation = *first order created within 24 h of sign-up*.
2. **Content & community** in Vietnamese (Facebook groups for online sellers, YouTube how-tos, templates for order management).
3. **Partners** — accounting service firms, logistics / COD carriers, POS resellers: referral revenue share.
4. **Inside sales** for distributors (PRO → ENTERPRISE), with a 14-day assisted onboarding.

### Commercial operations

| Function | How it runs | Platform capability that supports it |
| --- | --- | --- |
| Onboarding | Self-service sign-up, guided checklist (categories → products → customers → first order → invite team) | `register-company`, empty isolated workspace, Team page |
| Account management | Usage review per company, upsell when limits are reached | Platform console counts (users / customers / orders) |
| Collections & suspension | Grace period, then suspend; data kept, instant reactivation on payment | Suspend / reactivate with immediate effect, no data loss |
| Support | Tiered: docs → chat → phone for PRO / ENTERPRISE | Audit log for "who changed what", Sentry for errors |
| Trust & compliance | Data-processing agreement, privacy notice, data export / deletion on request | Tenant isolation, secret redaction, masked session replays |

**North-star and health metrics:** weekly active companies · orders processed per company · activation rate · free → paid conversion · logo and revenue churn · MRR / ARR · CAC payback (target < 12 months) · support tickets per 100 companies · p95 API latency and uptime.

### Compliance in Vietnam (must-have before charging)

- **Personal data protection** — Decree 13/2023/ND-CP and the Personal Data Protection Law (effective 2026): consent, purpose limitation, data-subject requests, breach notification, impact assessments. Customer records in this CRM are personal data; each company is the controller, the platform is the processor.
- **Cybersecurity & data localisation** — Cybersecurity Law and Decree 53/2022/ND-CP: plan for in-country storage / copies for enterprise customers.
- **E-invoices** — Decree 123/2020/ND-CP: integrate with an accredited e-invoice provider so orders can produce legal invoices (today: PDF invoice only).
- **E-commerce & consumer protection** — clear terms of service, pricing and cancellation for the subscription itself.

### AI-native roadmap (the differentiator)

All AI features run **per company** — prompts, retrieval and any fine-tuning only ever see that company's data (the same `tenantId` guarantees as the API), with opt-in and an audit trail.

| Horizon | Feature | Business value |
| --- | --- | --- |
| Now → 3 months | **Chat-to-order**: paste a Zalo / Facebook conversation in Vietnamese, the assistant extracts customer, items, address, COD and drafts the order | Removes the most common manual step for social sellers |
| | Smart search & natural-language reports ("doanh thu tuần này theo sản phẩm") | Owners get answers without spreadsheets |
| 3 → 6 months | Stock forecasting & re-order suggestions per product | Fewer stock-outs and dead stock |
| | Customer segmentation, win-back and churn signals, auto-drafted Zalo ZNS messages | Repeat revenue |
| 6 → 12 months | AI agent that follows up unpaid / undelivered orders, answers order-status questions | Lower support load |
| | Anomaly detection on the audit log (unusual deletions, discounts) | Owner trust, fraud prevention |

---

## 🧐 Technical & Product Review (Phase C)

An honest assessment from the CTO / product owner / DevOps / business-development perspectives.

### Strengths

- **Isolation by construction, not by discipline** — tenant filtering lives in one Prisma extension, fails closed, and is backed by a database default that rejects unscoped inserts.
- **Every leak path was enumerated and closed** (cache, sockets, notifications, audit, export, files, e-mail, sequences, dashboard) and is guarded by an automated two-company test in CI on a real PostgreSQL.
- **Operationally safe rollout** — three-step migration, cutover catch-up, rehearsal on production data, backups, smoke tests.
- **Commercial primitives exist**: self-service sign-up, plans column, suspend / reactivate, usage counts, team roles.

### Gaps and risks (prioritised)

| # | Gap | Impact | Recommendation |
| --- | --- | --- | --- |
| 1 | Isolation is application-level only | One raw query or nested write could leak data | Add **PostgreSQL Row-Level Security** as a second line of defence |
| 2 | Plans are not enforced, no billing | Cannot monetise; free tier unbounded | Plan limits middleware + subscription/billing module (VietQR / MoMo / VNPay), dunning → auto-suspend |
| 3 | Currency shown in `$`, UI mixes English and Vietnamese | Feels foreign to the target market | **VND formatting**, i18n (vi / en), Vietnamese address model |
| 4 | Hosting on free tiers (Render cold starts, Neon free) and the Upstash Redis instance no longer exists | Slow first request, no cache, no SLA | Paid always-on instance, managed Redis, uptime monitoring, define SLO (99.5% → 99.9%) |
| 5 | E-mail is globally unique | A person cannot belong to two companies (accountants, agencies) | Membership table (user ↔ tenant ↔ role) and a company switcher |
| 6 | Invites set the member's password directly | Weak onboarding UX and security | E-mail invite with one-time set-password link |
| 7 | No company data export / deletion, no retention policy | PDPL obligations; enterprise deals blocked | Self-service export, deletion workflow, audit-log retention |
| 8 | Global rate limits only | One noisy company can affect others | Per-tenant quotas and limits |
| 9 | No e-invoice, Zalo, payment or marketplace integrations | Lower fit for VN workflows | Prioritise Zalo ZNS + e-invoice + VietQR |
| 10 | Frontend lint debt (pre-existing `any`, a conditional hook in Audit logs) | Maintainability | Clean up incrementally; make lint a CI gate |

### Verdict

Phase C is **production-ready as a multi-tenant foundation** and safe to open for free sign-ups. It is **not yet ready to charge money**: billing / plan enforcement, VND and Vietnamese localisation, a paid always-on infrastructure tier and PDPL tooling are the gating items for a commercial launch.

---

## 🗺️ Roadmap

| Phase | Theme | Key deliverables |
| --- | --- | --- |
| A–B ✅ | Core CRM | Orders, products, customers, categories, real-time, notifications, cache, audit, exports |
| **C ✅** | **Multi-tenancy** | Tenant isolation, company sign-up, team, platform console, isolation tests in CI |
| D | Commercial launch | Plans & limits, billing (VietQR / MoMo / VNPay), VND + i18n, e-mail invites, paid infrastructure, SLO & status page |
| E | Trust & compliance | PostgreSQL RLS, data export / deletion, retention, per-tenant rate limits, PDPL documentation |
| F | Vietnam integrations | Zalo OA / ZNS, e-invoice provider, carriers (COD), marketplaces |
| G | AI-native | Chat-to-order, natural-language reports, forecasting, follow-up agent |

---


## 👨‍💻 Author

**Dat**

- GitHub: [@DatPHP](https://github.com/DatPHP)
- Live Demo: [crm-system-2026.vercel.app](https://crm-system-2026.vercel.app)
- Henry here - 2026

---

## 📄 License

This project is licensed under the MIT License.
