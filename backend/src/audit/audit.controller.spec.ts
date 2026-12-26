import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';
import { DashboardController } from '../dashboard/dashboard.controller';
import { DashboardService } from '../dashboard/dashboard.service';
import { ROLES_KEY } from '../decorators/roles.decorator';

describe('AuditController', () => {
  const service = { findAll: jest.fn(), getStats: jest.fn() };
  const controller = new AuditController(service as unknown as AuditService);

  beforeEach(() => jest.clearAllMocks());

  it('is restricted to SUPER_ADMIN at class level', () => {
    expect(Reflect.getMetadata(ROLES_KEY, AuditController)).toEqual([
      'SUPER_ADMIN',
    ]);
  });

  it('findAll() applies defaults', async () => {
    await controller.findAll();
    expect(service.findAll).toHaveBeenCalledWith({
      entity: undefined,
      action: undefined,
      userId: undefined,
      startDate: undefined,
      endDate: undefined,
      page: 1,
      limit: 20,
    });
  });

  it('findAll() converts numeric query params', async () => {
    await controller.findAll(
      'Order',
      'DELETE',
      '4',
      '2026-01-01',
      '2026-01-31',
      '2',
      '50',
    );
    expect(service.findAll).toHaveBeenCalledWith({
      entity: 'Order',
      action: 'DELETE',
      userId: 4,
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      page: 2,
      limit: 50,
    });
  });

  it('getStats() delegates', async () => {
    await controller.getStats();
    expect(service.getStats).toHaveBeenCalled();
  });
});

describe('DashboardController', () => {
  it('getSummary() delegates', async () => {
    const service = { getSummary: jest.fn().mockResolvedValue({ total: 1 }) };
    const controller = new DashboardController(
      service as unknown as DashboardService,
    );
    await expect(controller.getSummary()).resolves.toEqual({ total: 1 });
  });
});
