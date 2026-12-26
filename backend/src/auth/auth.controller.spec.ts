import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

describe('AuthController', () => {
  const service = {
    register: jest.fn(),
    registerCompany: jest.fn(),
    login: jest.fn(),
    refresh: jest.fn(),
    logout: jest.fn(),
    forgotPassword: jest.fn(),
    resetPassword: jest.fn(),
  };
  const controller = new AuthController(service as unknown as AuthService);

  beforeEach(() => jest.clearAllMocks());

  it('register-company/login pass the DTO through; legacy register delegates', async () => {
    const reg = {
      companyName: 'Acme',
      name: 'A',
      email: 'a@b.c',
      password: 'secret123',
    };
    await controller.registerCompany(reg);
    expect(service.registerCompany).toHaveBeenCalledWith(reg);

    controller.register();
    expect(service.register).toHaveBeenCalled();

    const login = { email: 'a@b.c', password: 'secret123' };
    await controller.login(login);
    expect(service.login).toHaveBeenCalledWith(login);
  });

  it('refresh/logout unwrap the refresh token', async () => {
    await controller.refresh({ refreshToken: 'rt' });
    await controller.logout({ refreshToken: 'rt' });
    expect(service.refresh).toHaveBeenCalledWith('rt');
    expect(service.logout).toHaveBeenCalledWith('rt');
  });

  it('forgot/reset password unwrap DTO fields', async () => {
    await controller.forgotPassword({ email: 'a@b.c' });
    expect(service.forgotPassword).toHaveBeenCalledWith('a@b.c');

    await controller.resetPassword({ token: 't', newPassword: 'newpass123' });
    expect(service.resetPassword).toHaveBeenCalledWith('t', 'newpass123');
  });
});
