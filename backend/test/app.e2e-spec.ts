import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { describeWithTestDb } from './helpers/test-db';

describeWithTestDb('App smoke (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    process.env.THROTTLE_DISABLED = 'true';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('protected routes need a token', () =>
    request(app.getHttpServer()).get('/api/customers').expect(401));

  it('the legacy self-register endpoint is gone (410)', () =>
    request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'x', email: 'x@test.local', password: 'password123' })
      .expect(410));

  it('unknown body fields are rejected by the global ValidationPipe', () =>
    request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'a@b.c', password: 'password123', tenantId: 1 })
      .expect(400));
});
