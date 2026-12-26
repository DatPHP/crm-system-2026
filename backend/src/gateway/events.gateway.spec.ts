import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { EventsGateway } from './events.gateway';

describe('EventsGateway', () => {
  let gateway: EventsGateway;
  let emit: jest.Mock;
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    logSpy = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    gateway = new EventsGateway();
    emit = jest.fn();
    gateway.server = { emit } as unknown as Server;
  });

  afterEach(() => logSpy.mockRestore());

  it('afterInit() logs initialisation', () => {
    gateway.afterInit();
    expect(logSpy).toHaveBeenCalledWith('✅ WebSocket Gateway initialized');
  });

  it('tracks connected client count', () => {
    const client = { id: 'abc' } as Socket;
    gateway.handleConnection(client);
    gateway.handleConnection(client);
    expect(logSpy).toHaveBeenLastCalledWith('Client connected: abc (total: 2)');

    gateway.handleDisconnect(client);
    expect(logSpy).toHaveBeenLastCalledWith(
      'Client disconnected: abc (total: 1)',
    );
  });

  it('emits order:created with a timestamp', () => {
    const order = {
      id: 1,
      orderCode: 'ORD-1',
      totalPrice: 100,
      customerName: 'John',
    };
    gateway.emitOrderCreated(order);
    expect(emit).toHaveBeenCalledWith('order:created', {
      ...order,
      timestamp: expect.any(String),
    });
  });

  it('emits order:updated', () => {
    gateway.emitOrderUpdated({ id: 1, orderCode: 'ORD-1', status: 'PAID' });
    expect(emit).toHaveBeenCalledWith(
      'order:updated',
      expect.objectContaining({
        status: 'PAID',
        timestamp: expect.any(String),
      }),
    );
  });

  it('emits dashboard:updated', () => {
    const stats = {
      totalOrders: 1,
      totalProducts: 2,
      totalCustomers: 3,
      revenue: 4,
    };
    gateway.emitDashboardUpdated(stats);
    expect(emit).toHaveBeenCalledWith('dashboard:updated', {
      ...stats,
      timestamp: expect.any(String),
    });
  });

  it('emits notification with default type "info"', () => {
    gateway.emitNotification('hello');
    expect(emit).toHaveBeenCalledWith(
      'notification',
      expect.objectContaining({ message: 'hello', type: 'info' }),
    );

    gateway.emitNotification('done', 'success');
    expect(emit).toHaveBeenLastCalledWith(
      'notification',
      expect.objectContaining({ type: 'success' }),
    );
  });
});
