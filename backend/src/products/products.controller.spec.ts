import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { ROLES_KEY } from '../decorators/roles.decorator';

const rolesOf = (method: keyof ProductsController): unknown =>
  Reflect.getMetadata(ROLES_KEY, ProductsController.prototype[method]);

describe('ProductsController', () => {
  const service = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };
  const controller = new ProductsController(
    service as unknown as ProductsService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('findAll() parses categoryId and pagination', async () => {
    await controller.findAll();
    expect(service.findAll).toHaveBeenCalledWith(undefined, undefined, {
      page: 1,
      limit: 10,
    });

    await controller.findAll('phone', '4', '2', '50');
    expect(service.findAll).toHaveBeenLastCalledWith('phone', 4, {
      page: 2,
      limit: 50,
    });
  });

  it('delegates CRUD calls', async () => {
    const dto = { title: 'iPhone' } as never;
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
