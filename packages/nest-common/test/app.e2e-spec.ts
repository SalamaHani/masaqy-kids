import 'reflect-metadata';
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  INestApplication,
  Module,
  NotFoundException,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsEmail, IsString, MinLength } from 'class-validator';
import request from 'supertest';
import { configureApp, createLoggerModule, HealthModule, problem } from '../src';

class SignupDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(8) password!: string;
}

@Controller('probe')
class ProbeController {
  @Get('not-found')
  notFound() {
    throw new NotFoundException('Course not found');
  }
  @Get('coded')
  coded() {
    throw new ForbiddenException(problem('EMAIL_NOT_VERIFIED', 'Verify your email first'));
  }
  @Get('bad-code')
  badCode() {
    throw new ForbiddenException({ message: 'x', code: 'not a <code>' });
  }
  @Get('crash')
  crash() {
    throw new Error('db password=hunter2 leaked in stack');
  }
  @Get('unavailable')
  unavailable() {
    throw new ServiceUnavailableException('internal upstream host 10.0.0.5 down');
  }
  @Post('signup')
  signup(@Body() dto: SignupDto) {
    return { received: Object.keys(dto).sort() };
  }
}

let dbUp = true;

@Module({
  imports: [
    createLoggerModule({ service: 'test', level: 'silent' }),
    HealthModule.register({
      checks: {
        db: async () => {
          if (!dbUp) throw new Error('down');
        },
        slow: () => new Promise((r) => setTimeout(r, 10)),
      },
      timeoutMs: 500,
    }),
  ],
  controllers: [ProbeController],
})
class TestAppModule {}

describe('nest-common (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [TestAppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication({ logger: false }));
    await app.init();
  });

  afterAll(() => app.close());

  it('returns problem+json for HttpExceptions, with a request id', async () => {
    const res = await request(app.getHttpServer()).get('/probe/not-found').expect(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({ status: 404, title: 'Not found', detail: 'Course not found' });
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });

  it('passes a well-formed error code through, drops a malformed one', async () => {
    const ok = await request(app.getHttpServer()).get('/probe/coded').expect(403);
    expect(ok.body).toMatchObject({
      code: 'EMAIL_NOT_VERIFIED',
      detail: 'Verify your email first',
    });
    const bad = await request(app.getHttpServer()).get('/probe/bad-code').expect(403);
    expect(bad.body.code).toBeUndefined();
  });

  it('hides internal details of unknown errors (500)', async () => {
    const res = await request(app.getHttpServer()).get('/probe/crash').expect(500);
    expect(res.body).toMatchObject({ status: 500, title: 'Internal Server Error' });
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
  });

  it('hides the message of 5xx HttpExceptions too', async () => {
    const res = await request(app.getHttpServer()).get('/probe/unavailable').expect(503);
    expect(JSON.stringify(res.body)).not.toContain('10.0.0.5');
  });

  it('returns validation errors as a list', async () => {
    const res = await request(app.getHttpServer())
      .post('/probe/signup')
      .send({ email: 'not-an-email', password: 'short' })
      .expect(400);
    expect(res.body.detail).toBe('Validation failed');
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('email'),
        expect.stringContaining('password'),
      ]),
    );
  });

  it('rejects unknown fields (mass-assignment protection)', async () => {
    const res = await request(app.getHttpServer())
      .post('/probe/signup')
      .send({ email: 'a@b.co', password: 'longenough', role: 'ADMIN' })
      .expect(400);
    expect(res.body.errors).toEqual([expect.stringContaining('role')]);
  });

  it('keeps a safe incoming request id and replaces an unsafe one', async () => {
    const safe = await request(app.getHttpServer())
      .get('/health/live')
      .set('x-request-id', 'trace-abc-12345');
    expect(safe.headers['x-request-id']).toBe('trace-abc-12345');

    const unsafe = await request(app.getHttpServer())
      .get('/health/live')
      .set('x-request-id', 'bad id <script>forged</script>');
    expect(unsafe.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('health: live is always ok; ready reflects dependencies', async () => {
    await request(app.getHttpServer()).get('/health/live').expect(200, { status: 'ok' });

    dbUp = true;
    await request(app.getHttpServer())
      .get('/health/ready')
      .expect(200, { status: 'ok', checks: { db: 'up', slow: 'up' } });

    dbUp = false;
    await request(app.getHttpServer())
      .get('/health/ready')
      .expect(503, { status: 'error', checks: { db: 'down', slow: 'up' } });
  });

  it('sets security headers (helmet)', async () => {
    const res = await request(app.getHttpServer()).get('/health/live');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
