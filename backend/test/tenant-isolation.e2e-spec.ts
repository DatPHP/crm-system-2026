/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument -- supertest res.body is untyped JSON */
/**
 * Phase C · Ngày 6 — kiểm thử cô lập HAI CÔNG TY qua HTTP + WebSocket thật,
 * chạy đúng pipeline production (configureApp) trên PostgreSQL thật.
 *
 * Chỉ chạy với DB test (?schema=... khác public), ví dụ:
 *   DATABASE_URL="...&schema=phasec_test" npm run test:e2e
 * CI chạy file này với Postgres service container (xem .github/workflows/ci.yml).
 */
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { io, Socket } from 'socket.io-client';
import { AddressInfo } from 'net';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantContext } from '../src/tenant/tenant-context.service';
import { describeWithTestDb } from './helpers/test-db';

jest.setTimeout(60_000);

interface Company {
  token: string;
  refreshToken: string;
  tenantId: number;
  userId: number;
  email: string;
}

describeWithTestDb(
  'Two-company isolation over HTTP + WebSocket (real DB)',
  () => {
    let app: NestExpressApplication;
    let baseUrl: string;
    let http: ReturnType<typeof request>;
    const run = Date.now().toString(36);
    let A: Company;
    let B: Company;
    const ids: Record<string, number> = {};

    const auth = (c: Company) => ({ Authorization: `Bearer ${c.token}` });

    async function registerCompany(label: string): Promise<Company> {
      const email = `e2e.${label}.${run}@test.local`;
      const res = await http
        .post('/api/auth/register-company')
        .send({
          companyName: `E2E ${label} ${run}`,
          name: `Owner ${label}`,
          email,
          password: 'password123',
        })
        .expect(201);
      return {
        token: res.body.accessToken,
        refreshToken: res.body.refreshToken,
        tenantId: res.body.user.tenant.id,
        userId: res.body.user.id,
        email,
      };
    }

    function connectSocket(token?: string) {
      return new Promise<{ socket: Socket; events: string[] }>((resolve) => {
        const socket = io(baseUrl, {
          transports: ['websocket'],
          reconnection: false,
          auth: token ? { token } : {},
        });
        const events: string[] = [];
        socket.onAny((event: string) => events.push(event));
        const done = () => setTimeout(() => resolve({ socket, events }), 300);
        socket.on('connect', done);
        socket.on('connect_error', done);
        socket.on('disconnect', done);
      });
    }

    beforeAll(async () => {
      process.env.THROTTLE_DISABLED = 'true';
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      app = moduleRef.createNestApplication<NestExpressApplication>();
      configureApp(app);
      await app.listen(0);
      const { port } = app.getHttpServer().address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${port}`;
      http = request(app.getHttpServer());

      A = await registerCompany('a');
      B = await registerCompany('b');

      // Dữ liệu mẫu cho mỗi công ty
      for (const [key, c] of [
        ['A', A],
        ['B', B],
      ] as const) {
        const cat = await http
          .post('/api/categories')
          .set(auth(c))
          .send({ name: `Cat ${key} ${run}` })
          .expect(201);
        const product = await http
          .post('/api/products')
          .set(auth(c))
          .send({
            title: `Product ${key}`,
            sku: `SHARED-${run}`, // cùng SKU ở cả hai công ty
            price: 10,
            stockQuantity: 50,
            categoryId: cat.body.id,
          })
          .expect(201);
        const customer = await http
          .post('/api/customers')
          .set(auth(c))
          .send({ fullName: `Customer ${key} ${run}` })
          .expect(201);
        const order = await http
          .post('/api/orders')
          .set(auth(c))
          .send({
            customerId: customer.body.id,
            items: [{ productId: product.body.id, quantity: 1 }],
          })
          .expect(201);
        ids[`cat${key}`] = cat.body.id;
        ids[`product${key}`] = product.body.id;
        ids[`customer${key}`] = customer.body.id;
        ids[`order${key}`] = order.body.id;
      }
    });

    afterAll(async () => {
      await app?.close();
    });

    it('same SKU is allowed in two companies but not twice in one', async () => {
      await http
        .post('/api/products')
        .set(auth(A))
        .send({
          title: 'dup',
          sku: `SHARED-${run}`,
          price: 1,
          stockQuantity: 1,
          categoryId: ids.catA,
        })
        .expect(409);
    });

    it.each([
      ['get', 'orders', 'orderA'],
      ['patch', 'orders', 'orderA'],
      ['get', 'customers', 'customerA'],
      ['patch', 'customers', 'customerA'],
      ['delete', 'customers', 'customerA'],
      ['get', 'products', 'productA'],
      ['patch', 'products', 'productA'],
      ['delete', 'products', 'productA'],
      ['get', 'categories', 'catA'],
      ['delete', 'categories', 'catA'],
    ] as const)('B %s /%s/<A id> → 404', async (method, resource, key) => {
      const req = http[method](`/api/${resource}/${ids[key]}`).set(auth(B));
      const body =
        method === 'patch'
          ? resource === 'orders'
            ? { status: 'PAID' }
            : resource === 'customers'
              ? { fullName: 'hacked' }
              : { title: 'hacked' }
          : undefined;
      await (body ? req.send(body) : req).expect(404);
    });

    it('A data is untouched after B attempts', async () => {
      const order = await http
        .get(`/api/orders/${ids.orderA}`)
        .set(auth(A))
        .expect(200);
      expect(order.body.status).toBe('PENDING');
      const customer = await http
        .get(`/api/customers/${ids.customerA}`)
        .set(auth(A))
        .expect(200);
      expect(customer.body.fullName).toBe(`Customer A ${run}`);
    });

    it('orders referencing another company customer or product are rejected', async () => {
      await http
        .post('/api/orders')
        .set(auth(B))
        .send({
          customerId: ids.customerA,
          items: [{ productId: ids.productB, quantity: 1 }],
        })
        .expect(404);
      await http
        .post('/api/orders')
        .set(auth(B))
        .send({
          customerId: ids.customerB,
          items: [{ productId: ids.productA, quantity: 1 }],
        })
        .expect(404);
      await http
        .patch(`/api/orders/${ids.orderB}`)
        .set(auth(B))
        .send({ customerId: ids.customerA })
        .expect(404);
      await http
        .post('/api/products')
        .set(auth(B))
        .send({
          title: 'x',
          sku: `X-${run}`,
          price: 1,
          stockQuantity: 1,
          categoryId: ids.catA,
        })
        .expect(404);
    });

    it('a tenantId sent by the client is refused, never trusted', async () => {
      await http
        .post('/api/customers')
        .set(auth(B))
        .send({ fullName: 'sneaky', tenantId: A.tenantId })
        .expect(400);
    });

    it('lists, dashboard, notifications and audit only show own company', async () => {
      const [custA, custB] = await Promise.all([
        http.get('/api/customers?limit=100').set(auth(A)),
        http.get('/api/customers?limit=100').set(auth(B)),
      ]);
      expect(custA.body.data.map((c: { id: number }) => c.id)).toEqual([
        ids.customerA,
      ]);
      expect(custB.body.data.map((c: { id: number }) => c.id)).toEqual([
        ids.customerB,
      ]);

      const dashA = await http.get('/api/dashboard/summary').set(auth(A));
      expect(dashA.body.totalOrders).toBe(1);
      expect(dashA.body.totalCustomers).toBe(1);

      const notifB = await http.get('/api/notifications').set(auth(B));
      const leaked = notifB.body.notifications.filter(
        (n: { metadata?: { orderId?: number } }) =>
          n.metadata?.orderId === ids.orderA,
      );
      expect(leaked).toHaveLength(0);

      const [auditA, auditB] = await Promise.all([
        http.get('/api/audit-logs?limit=100').set(auth(A)),
        http.get('/api/audit-logs?limit=100').set(auth(B)),
      ]);
      const auditIdsA = new Set(
        auditA.body.data.map((l: { id: number }) => l.id),
      );
      expect(auditA.body.data.length).toBeGreaterThan(0);
      expect(
        auditB.body.data.some((l: { id: number }) => auditIdsA.has(l.id)),
      ).toBe(false);
      expect(JSON.stringify(auditB.body.data)).not.toContain(
        `Customer A ${run}`,
      );
    });

    it('order numbers are sequenced per company', async () => {
      const [a, b] = await Promise.all([
        http.get(`/api/orders/${ids.orderA}`).set(auth(A)),
        http.get(`/api/orders/${ids.orderB}`).set(auth(B)),
      ]);
      expect(a.body.orderCode).toMatch(/-001$/);
      expect(b.body.orderCode).toMatch(/-001$/);
    });

    it('WebSocket: no token is rejected; events never cross companies', async () => {
      const anon = await connectSocket();
      expect(anon.socket.connected).toBe(false);
      expect(anon.events).toContain('auth:error');

      const sockA = await connectSocket(A.token);
      const sockB = await connectSocket(B.token);
      expect(sockA.socket.connected).toBe(true);
      expect(sockB.socket.connected).toBe(true);

      await http
        .post('/api/orders')
        .set(auth(A))
        .send({
          customerId: ids.customerA,
          items: [{ productId: ids.productA, quantity: 1 }],
        })
        .expect(201);
      await new Promise((r) => setTimeout(r, 500));

      expect(sockA.events).toContain('order:created');
      expect(sockB.events).not.toContain('order:created');
      expect(sockB.events).not.toContain('notification');

      [anon, sockA, sockB].forEach((s) => s.socket.close());
    });

    it('suspending a company blocks it immediately and leaves others alone', async () => {
      // Cấp quyền platform cho chủ công ty A (chỉ làm được trực tiếp ở DB)
      const prisma = app.get(PrismaService);
      const ctx = app.get(TenantContext);
      await ctx.runWithoutTenant(() =>
        prisma.user.update({
          where: { id: A.userId },
          data: { isPlatformAdmin: true },
        }),
      );

      await http.get('/api/platform/tenants').set(auth(B)).expect(403);
      const list = await http
        .get('/api/platform/tenants')
        .set(auth(A))
        .expect(200);
      expect(list.body.some((t: { id: number }) => t.id === B.tenantId)).toBe(
        true,
      );

      await http
        .patch(`/api/platform/tenants/${A.tenantId}/status`)
        .set(auth(A))
        .send({ isActive: false })
        .expect(403);
      await http
        .patch(`/api/platform/tenants/${B.tenantId}/status`)
        .set(auth(A))
        .send({ isActive: false })
        .expect(200);

      const blocked = await http.get('/api/customers').set(auth(B)).expect(403);
      expect(blocked.body.code).toBe('TENANT_SUSPENDED');
      await http
        .post('/api/auth/refresh')
        .send({ refreshToken: B.refreshToken })
        .expect((res) => expect([401, 403]).toContain(res.status));
      await http.get('/api/customers').set(auth(A)).expect(200);

      await http
        .patch(`/api/platform/tenants/${B.tenantId}/status`)
        .set(auth(A))
        .send({ isActive: true })
        .expect(200);
      await http
        .post('/api/auth/login')
        .send({ email: B.email, password: 'password123' })
        .expect(200);
    });
  },
);
