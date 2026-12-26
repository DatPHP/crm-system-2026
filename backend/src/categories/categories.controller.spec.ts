import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';
import { ROLES_KEY } from '../decorators/roles.decorator';

const rolesOf = (method: keyof CategoriesController): unknown =>
  Reflect.getMetadata(ROLES_KEY, CategoriesController.prototype[method]);

describe('CategoriesController', () => {
  const service = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };
  const controller = new CategoriesController(
    service as unknown as CategoriesService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('delegates every call to the service', async () => {
    const dto = { name: 'Phones' };
    await controller.findAll();
    await controller.findOne(1);
    await controller.create(dto);
    await controller.update(1, dto);
    await controller.remove(1);

    expect(service.findAll).toHaveBeenCalled();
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
