import { CustomersController } from './customers.controller';
import { CustomersService } from './customers.service';
import { ROLES_KEY } from '../decorators/roles.decorator';

const rolesOf = (method: keyof CustomersController): unknown =>
  Reflect.getMetadata(ROLES_KEY, CustomersController.prototype[method]);

describe('CustomersController', () => {
  const service = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };
  const controller = new CustomersController(
    service as unknown as CustomersService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('findAll() parses pagination with defaults', async () => {
    await controller.findAll();
    expect(service.findAll).toHaveBeenCalledWith(undefined, {
      page: 1,
      limit: 10,
    });

    await controller.findAll('john', '2', '5');
    expect(service.findAll).toHaveBeenLastCalledWith('john', {
      page: 2,
      limit: 5,
    });
  });

  it('delegates CRUD calls', async () => {
    const dto = { fullName: 'John' };
    await controller.findOne(1);
    await controller.create(dto);
    await controller.update(1, dto);
    await controller.remove(1);

    expect(service.findOne).toHaveBeenCalledWith(1);
    expect(service.create).toHaveBeenCalledWith(dto);
    expect(service.update).toHaveBeenCalledWith(1, dto);
    expect(service.remove).toHaveBeenCalledWith(1);
  });

  it.each(['create', 'update', 'remove'] as const)(
    '%s() is restricted to ADMIN / SUPER_ADMIN',
    (method) => {
      expect(rolesOf(method)).toEqual(['ADMIN', 'SUPER_ADMIN']);
    },
  );
});
