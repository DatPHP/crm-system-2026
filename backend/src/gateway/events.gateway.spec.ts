/* eslint-disable @typescript-eslint/no-unsafe-assignment -- jest matchers are typed any */
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { EventsGateway } from './events.gateway';
import { PrismaService } from '../prisma/prisma.service';
import { createTenantContextMock } from '../tenant/tenant-context.mock';

describe('EventsGateway', () => {
  let gateway: EventsGateway;
  let emit: jest.Mock;
  let to: jest.Mock;
  let disconnectSockets: jest.Mock;
  let inRoom: jest.Mock;
  let logSpy: jest.SpyInstance;
  let ctx: ReturnType<typeof createTenantContextMock>;
  const jwt = { verifyAsync: jest.fn() };
  const prisma = { user: { findUnique: jest.fn() } };

  const activeUser = {
    id: 5,
    tenantId: 2,
    isActive: true,
    tenant: { isActive: true },
  };

  function makeClient(auth: Record<string, unknown> = {}, headers = {}) {
    return {
      id: 'abc',
      handshake: { auth, headers },
      data: {},
      emit: jest.fn(),
      join: jest.fn().mockResolvedValue(undefined),
      disconnect: jest.fn(),
    } as unknown as Socket & {
      emit: jest.Mock;
      join: jest.Mock;
      disconnect: jest.Mock;
    };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    logSpy = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    ctx = createTenantContextMock(2);
    gateway = new EventsGateway(
      jwt as unknown as JwtService,
      prisma as unknown as PrismaService,
      ctx,
    );
    emit = jest.fn();
    to = jest.fn(() => ({ emit }));
    disconnectSockets = jest.fn();
    inRoom = jest.fn(() => ({ disconnectSockets }));
    gateway.server = { emit, to, in: inRoom } as unknown as Server;
  });

  afterEach(() => jest.restoreAllMocks());

  it('afterInit() logs initialisation', () => {
    gateway.afterInit();
    expect(logSpy).toHaveBeenCalledWith('✅ WebSocket Gateway initialized');
  });

  describe('handshake authentication', () => {
    it('joins tenant and user rooms for a valid token', async () => {
      jwt.verifyAsync.mockResolvedValue({ sub: 5, tenantId: 2 });
      prisma.user.findUnique.mockResolvedValue(activeUser);
      const client = makeClient({ token: 'good' });

      await gateway.handleConnection(client);

      expect(jwt.verifyAsync).toHaveBeenCalledWith('good');
      expect(ctx.runWithoutTenant).toHaveBeenCalled();
      expect(client.join).toHaveBeenCalledWith(['tenant:2', 'user:5']);
      expect(client.data).toEqual({ userId: 5, tenantId: 2 });
      expect(client.disconnect).not.toHaveBeenCalled();
    });

    it('accepts a Bearer Authorization header', async () => {
      jwt.verifyAsync.mockResolvedValue({ sub: 5, tenantId: 2 });
      prisma.user.findUnique.mockResolvedValue(activeUser);
      const client = makeClient({}, { authorization: 'Bearer hdr' });

      await gateway.handleConnection(client);
      expect(jwt.verifyAsync).toHaveBeenCalledWith('hdr');
      expect(client.join).toHaveBeenCalled();
    });

    it.each([
      ['no token', undefined, activeUser, {}],
      ['invalid token', 'reject', activeUser, { token: 'bad' }],
      ['unknown user', { sub: 5, tenantId: 2 }, null, { token: 't' }],
      ['tenant mismatch', { sub: 5, tenantId: 3 }, activeUser, { token: 't' }],
      [
        'deactivated user',
        { sub: 5, tenantId: 2 },
        { ...activeUser, isActive: false },
        { token: 't' },
      ],
      [
        'suspended tenant',
        { sub: 5, tenantId: 2 },
        { ...activeUser, tenant: { isActive: false } },
        { token: 't' },
      ],
    ])('rejects %s', async (_label, payload, user, auth) => {
      if (payload === 'reject') {
        jwt.verifyAsync.mockRejectedValue(new Error('jwt malformed'));
      } else {
        jwt.verifyAsync.mockResolvedValue(payload);
      }
      prisma.user.findUnique.mockResolvedValue(user);
      const client = makeClient(auth);

      await gateway.handleConnection(client);

      expect(client.emit).toHaveBeenCalledWith('auth:error', {
        message: 'Unauthorized',
      });
      expect(client.disconnect).toHaveBeenCalledWith(true);
      expect(client.join).not.toHaveBeenCalled();
    });
  });

  describe('tenant-scoped emits', () => {
    it('emits order:created only to the current tenant room', () => {
      const order = {
        id: 1,
        orderCode: 'ORD-1',
        totalPrice: 100,
        customerName: 'John',
      };
      gateway.emitOrderCreated(order);
      expect(to).toHaveBeenCalledWith('tenant:2');
      expect(emit).toHaveBeenCalledWith('order:created', {
        ...order,
        timestamp: expect.any(String),
      });
    });

    it('emits order:updated / dashboard:updated / notification to the tenant room', () => {
      gateway.emitOrderUpdated({ id: 1, orderCode: 'ORD-1', status: 'PAID' });
      gateway.emitDashboardUpdated({
        totalOrders: 1,
        totalProducts: 2,
        totalCustomers: 3,
        revenue: 4,
      });
      gateway.emitNotification('hello');
      gateway.emitNotification('done', 'success');

      expect(to).toHaveBeenCalledTimes(4);
      expect(to.mock.calls.every(([room]) => room === 'tenant:2')).toBe(true);
      expect(emit).toHaveBeenCalledWith(
        'order:updated',
        expect.objectContaining({ status: 'PAID' }),
      );
      expect(emit).toHaveBeenCalledWith(
        'notification',
        expect.objectContaining({ message: 'hello', type: 'info' }),
      );
      expect(emit).toHaveBeenLastCalledWith(
        'notification',
        expect.objectContaining({ type: 'success' }),
      );
    });

    it('never broadcasts server-wide, and skips when there is no tenant', () => {
      ctx.getTenantId.mockReturnValue(null);
      gateway.emitNotification('leak?');
      expect(to).not.toHaveBeenCalled();
      expect(emit).not.toHaveBeenCalled();
    });

    it('skips emits in platform bypass mode', () => {
      ctx.isBypassed.mockReturnValue(true);
      gateway.emitNotification('leak?');
      expect(emit).not.toHaveBeenCalled();
    });
  });

  it('disconnectUser / disconnectTenant close the right rooms', () => {
    gateway.disconnectUser(5);
    gateway.disconnectTenant(2);
    expect(inRoom).toHaveBeenNthCalledWith(1, 'user:5');
    expect(inRoom).toHaveBeenNthCalledWith(2, 'tenant:2');
    expect(disconnectSockets).toHaveBeenCalledWith(true);
  });
});
