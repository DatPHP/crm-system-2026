import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { TenantContext } from '../tenant/tenant-context.service';

interface SocketUserData {
  userId: number;
  tenantId: number;
}

export const tenantRoom = (tenantId: number) => `tenant:${tenantId}`;
export const userRoom = (userId: number) => `user:${userId}`;

/**
 * Socket.io gateway — multi-tenant:
 *  - Handshake bắt buộc access token (auth.token hoặc header Authorization).
 *    Token sai / user bị khoá / tenant bị đình chỉ → `auth:error` rồi ngắt.
 *  - Mỗi socket join `tenant:{id}` và `user:{id}`; KHÔNG bao giờ broadcast
 *    toàn server. Tenant lấy từ TenantContext của request phát sự kiện —
 *    không có tenant → không emit (fail closed).
 */
@WebSocketGateway({
  cors: {
    origin: ['http://localhost:5173', process.env.FRONTEND_URL || ''],
    credentials: true,
  },
})
export class EventsGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(EventsGateway.name);
  private connectedClients = 0;

  constructor(
    private jwtService: JwtService,
    private prisma: PrismaService,
    private tenantContext: TenantContext,
  ) {}

  afterInit() {
    this.logger.log('✅ WebSocket Gateway initialized');
  }

  async handleConnection(client: Socket) {
    const user = await this.authenticate(client);
    if (!user) {
      client.emit('auth:error', { message: 'Unauthorized' });
      client.disconnect(true);
      return;
    }

    client.data = user satisfies SocketUserData;
    await client.join([tenantRoom(user.tenantId), userRoom(user.userId)]);
    this.connectedClients++;
    this.logger.log(
      `Client connected: ${client.id} user=${user.userId} tenant=${user.tenantId} (total: ${this.connectedClients})`,
    );
  }

  handleDisconnect(client: Socket) {
    if (!(client.data as Partial<SocketUserData> | undefined)?.userId) return;
    this.connectedClients--;
    this.logger.log(
      `Client disconnected: ${client.id} (total: ${this.connectedClients})`,
    );
  }

  /** Xác thực handshake; trả về null nếu không hợp lệ (không ném lỗi). */
  private async authenticate(client: Socket): Promise<SocketUserData | null> {
    const auth = client.handshake.auth as { token?: unknown } | undefined;
    const header = client.handshake.headers?.authorization;
    const raw =
      typeof auth?.token === 'string'
        ? auth.token
        : typeof header === 'string'
          ? header
          : '';
    const token = raw.replace(/^Bearer\s+/i, '').trim();
    if (!token) return null;

    try {
      const payload = await this.jwtService.verifyAsync<{
        sub: number;
        tenantId: number;
      }>(token);

      const user = await this.tenantContext.runWithoutTenant(() =>
        this.prisma.user.findUnique({
          where: { id: payload.sub },
          select: {
            id: true,
            tenantId: true,
            isActive: true,
            tenant: { select: { isActive: true } },
          },
        }),
      );
      if (
        !user ||
        user.tenantId !== payload.tenantId ||
        !user.isActive ||
        !user.tenant.isActive
      ) {
        return null;
      }
      return { userId: user.id, tenantId: user.tenantId };
    } catch {
      return null;
    }
  }

  /** Phát sự kiện tới đúng tenant của request hiện tại. */
  private emitToCurrentTenant(event: string, payload: object) {
    const tenantId = this.tenantContext.getTenantId();
    if (!tenantId || this.tenantContext.isBypassed()) {
      this.logger.warn(`Skipped ${event}: no tenant in context`);
      return;
    }
    this.server.to(tenantRoom(tenantId)).emit(event, {
      ...payload,
      timestamp: new Date().toISOString(),
    });
  }

  // ─── Session control (khoá user / đình chỉ tenant) ─────
  disconnectUser(userId: number) {
    this.server?.in(userRoom(userId)).disconnectSockets(true);
  }

  disconnectTenant(tenantId: number) {
    this.server?.in(tenantRoom(tenantId)).disconnectSockets(true);
  }

  // ─── Emit Events ──────────────────────────────────

  // Khi tạo order mới
  emitOrderCreated(order: {
    id: number;
    orderCode: string;
    totalPrice: number;
    customerName: string;
  }) {
    this.emitToCurrentTenant('order:created', order);
    this.logger.log(`📢 Emitted order:created — ${order.orderCode}`);
  }

  // Khi update order status
  emitOrderUpdated(order: { id: number; orderCode: string; status: string }) {
    this.emitToCurrentTenant('order:updated', order);
    this.logger.log(
      `📢 Emitted order:updated — ${order.orderCode} → ${order.status}`,
    );
  }

  // Khi dashboard stats thay đổi
  emitDashboardUpdated(stats: {
    totalOrders: number;
    totalProducts: number;
    totalCustomers: number;
    revenue: number;
  }) {
    this.emitToCurrentTenant('dashboard:updated', stats);
  }

  // Notification chung (trong tenant)
  emitNotification(
    message: string,
    type: 'success' | 'info' | 'warning' = 'info',
  ) {
    this.emitToCurrentTenant('notification', { message, type });
  }
}
