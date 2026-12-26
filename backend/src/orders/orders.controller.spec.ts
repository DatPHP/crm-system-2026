import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { ROLES_KEY } from '../decorators/roles.decorator';

const rolesOf = (method: keyof OrdersController): unknown =>
  Reflect.getMetadata(ROLES_KEY, OrdersController.prototype[method]);

describe('OrdersController', () => {
  const service = {
    findAll: jest.fn().mockResolvedValue('list'),
    findOne: jest.fn().mockResolvedValue('one'),
    create: jest.fn().mockResolvedValue('created'),
    update: jest.fn().mockResolvedValue('updated'),
    cancel: jest.fn().mockResolvedValue('cancelled'),
  };
  const controller = new OrdersController(service as unknown as OrdersService);
  const user = { id: 7 };

  beforeEach(() => jest.clearAllMocks());

  it('findAll() parses pagination with defaults', async () => {
    await controller.findAll();
    expect(service.findAll).toHaveBeenCalledWith(undefined, {
      page: 1,
      limit: 10,
    });

    await controller.findAll('ORD', '3', '25');
    expect(service.findAll).toHaveBeenLastCalledWith('ORD', {
      page: 3,
      limit: 25,
    });
  });

  it('findOne() delegates', async () => {
    await expect(controller.findOne(1)).resolves.toBe('one');
    expect(service.findOne).toHaveBeenCalledWith(1);
  });

  it('create/update/cancel pass the current user id', async () => {
    const dto = { customerId: 1, items: [] };
    await controller.create(dto, user);
    expect(service.create).toHaveBeenCalledWith(dto, 7);

    await controller.update(2, { status: 'PAID' }, user);
    expect(service.update).toHaveBeenCalledWith(2, { status: 'PAID' }, 7);

    await controller.cancel(3, user);
    expect(service.cancel).toHaveBeenCalledWith(3, 7);
  });

  it.each(['create', 'update', 'cancel'] as const)(
    '%s() is restricted to ADMIN / SUPER_ADMIN',
    (method) => {
      expect(rolesOf(method)).toEqual(['ADMIN', 'SUPER_ADMIN']);
    },
  );

  it.each(['findAll', 'findOne'] as const)(
    '%s() is open to any role',
    (method) => {
      expect(rolesOf(method)).toBeUndefined();
    },
  );
});
