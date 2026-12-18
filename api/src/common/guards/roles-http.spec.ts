import { RedisConnection } from '../redis/redis.connection.js';
import { RedisService } from '../redis/redis.service.js';
import { GeocodeService } from '../../geo/geocode.service.js';
import { Controller, Get, ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import type { OpenAPIObject } from '@nestjs/swagger';
import { randomBytes } from 'node:crypto';
import { of, throwError } from 'rxjs';
import request from 'supertest';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { AccountRole } from '../../accounts/account-role.js';
import { GlobalExceptionFilter } from '../filters/global-exception.filter.js';
import { HttpLoggingInterceptor } from '../interceptors/http-logging.interceptor.js';

// Üretim AppModule'ündeki guard sırası ve gerçek controller metadata'sı kullanılır.
// Yalnızca TCP taşıması taklit edilir; DB/Docker gerektirmez.
@Controller('policy-default')
class DefaultPolicyController {
  @Get()
  find() {
    return { ok: true };
  }
}

const geocodeSearch = vi.fn();
const cacheGet = vi.fn();
const allRoles = Object.values(AccountRole);
const adminOnly = [AccountRole.ADMIN];
const routes = [
  {
    method: 'get',
    path: '/zones',
    pattern: 'listTeamZones',
    roles: allRoles,
    status: 200,
  },
  {
    method: 'get',
    path: '/teams/1/zone',
    pattern: 'getTeamZone',
    roles: allRoles,
    status: 200,
  },
  {
    method: 'put',
    path: '/teams/1/zone',
    pattern: 'putTeamZone',
    roles: adminOnly,
    status: 200,
    body: {
      area: {
        type: 'Polygon',
        coordinates: [
          [
            [29, 41],
            [29.01, 41],
            [29.01, 41.01],
            [29, 41],
          ],
        ],
      },
    },
  },
  {
    method: 'delete',
    path: '/teams/1/zone',
    pattern: 'deleteTeamZone',
    roles: adminOnly,
    status: 204,
  },
  {
    method: 'get',
    path: '/reports/team-summary',
    pattern: 'findTeamSummary',
    roles: allRoles,
    status: 200,
    query: { from: '2026-11-01T00:00:00Z', to: '2026-12-01T00:00:00Z' },
  },
  {
    method: 'get',
    path: '/work-orders/1/team-suggestions',
    pattern: 'findWorkOrderTeamSuggestions',
    roles: allRoles,
    status: 200,
  },
  {
    method: 'post',
    path: '/teams/1/rotation-plan',
    pattern: 'createTeamRotationPlan',
    roles: [AccountRole.ADMIN, AccountRole.PLANNER],
    status: 200,
    body: {
      startDate: '2035-01-01',
      days: 1,
      slots: [
        {
          name: 'Sabah',
          startTime: '08:00',
          endTime: '16:00',
          requiredCount: 1,
        },
      ],
      apply: false,
    },
  },
  {
    method: 'get',
    path: '/workforce-users/1/timesheet',
    pattern: 'findWorkforceUserTimesheet',
    roles: allRoles,
    status: 200,
    query: { month: '2026-11' },
  },
  {
    method: 'get',
    path: '/work-orders',
    pattern: 'findAllWorkOrders',
    roles: allRoles,
    status: 200,
  },
  {
    method: 'patch',
    path: '/work-orders/1/status',
    pattern: 'changeWorkOrderStatus',
    roles: [AccountRole.ADMIN, AccountRole.PLANNER],
    status: 200,
    body: { version: 1, status: 'ASSIGNED', teamId: 1 },
  },
  {
    method: 'get',
    path: '/work-orders/1/history',
    pattern: 'findWorkOrderHistory',
    roles: allRoles,
    status: 200,
  },
  {
    method: 'post',
    path: '/work-orders',
    pattern: 'createWorkOrder',
    roles: [AccountRole.ADMIN, AccountRole.PLANNER],
    status: 201,
    body: { title: 'Bakım', dueAt: '2099-01-02T10:00:00Z' },
  },
  {
    method: 'get',
    path: '/work-orders/1',
    pattern: 'findOneWorkOrder',
    roles: allRoles,
    status: 200,
  },
  {
    method: 'patch',
    path: '/work-orders/1',
    pattern: 'updateWorkOrder',
    roles: [AccountRole.ADMIN, AccountRole.PLANNER],
    status: 200,
    body: { version: 1, title: 'Yeni' },
  },
  {
    method: 'post',
    path: '/teams/1/shifts',
    pattern: 'createTeamShifts',
    roles: [AccountRole.ADMIN, AccountRole.PLANNER],
    status: 201,
    body: {
      startAt: '2099-01-02T08:00:00+03:00',
      endAt: '2099-01-02T16:00:00+03:00',
      note: 'Toplu',
    },
  },
  {
    method: 'get',
    path: '/shifts',
    pattern: 'findAllShifts',
    roles: allRoles,
    status: 200,
    query: { from: '2027-01-01T00:00:00Z', to: '2027-01-02T00:00:00Z' },
  },
  {
    method: 'post',
    path: '/shifts',
    pattern: 'createShift',
    roles: [AccountRole.ADMIN, AccountRole.PLANNER],
    status: 201,
    body: {
      workforceUserId: 1,
      startAt: '2099-01-02T05:00:00Z',
      endAt: '2099-01-02T13:00:00Z',
    },
  },
  {
    method: 'get',
    path: '/shifts/1',
    pattern: 'findOneShift',
    roles: allRoles,
    status: 200,
  },
  {
    method: 'patch',
    path: '/shifts/1',
    pattern: 'updateShift',
    roles: [AccountRole.ADMIN, AccountRole.PLANNER],
    status: 200,
    body: { note: null },
  },
  {
    method: 'delete',
    path: '/shifts/1',
    pattern: 'removeShift',
    roles: [AccountRole.ADMIN, AccountRole.PLANNER],
    status: 204,
  },

  {
    method: 'get',
    path: '/teams',
    pattern: 'findAllTeams',
    roles: allRoles,
    status: 200,
  },
  {
    method: 'get',
    path: '/teams/1',
    pattern: 'findOneTeam',
    roles: allRoles,
    status: 200,
  },
  {
    method: 'post',
    path: '/teams',
    pattern: 'createTeam',
    roles: adminOnly,
    status: 201,
    body: { name: 'Test Ekibi' },
  },
  {
    method: 'patch',
    path: '/teams/1',
    pattern: 'updateTeam',
    roles: adminOnly,
    status: 200,
    body: { name: 'Yeni Ad' },
  },
  {
    method: 'delete',
    path: '/teams/1',
    pattern: 'removeTeam',
    roles: adminOnly,
    status: 204,
  },
  {
    method: 'post',
    path: '/teams/1/members',
    pattern: 'addTeamMember',
    roles: adminOnly,
    status: 201,
    body: { workforceUserId: 2 },
  },
  {
    method: 'delete',
    path: '/teams/1/members/2',
    pattern: 'removeTeamMember',
    roles: adminOnly,
    status: 204,
  },
  {
    method: 'get',
    path: '/workforce-users',
    pattern: 'findAllWorkforceUsers',
    roles: allRoles,
    status: 200,
  },
  {
    method: 'get',
    path: '/workforce-users/1',
    pattern: 'findOneWorkforceUser',
    roles: allRoles,
    status: 200,
  },
  {
    method: 'post',
    path: '/workforce-users',
    pattern: 'createWorkforceUser',
    roles: adminOnly,
    status: 201,
    body: {
      firstName: 'Test',
      lastName: 'Personel',
      registrationNumber: 'T27',
    },
  },
  {
    method: 'patch',
    path: '/workforce-users/1',
    pattern: 'updateWorkforceUser',
    roles: adminOnly,
    status: 200,
    body: { firstName: 'Yeni' },
  },
  {
    method: 'delete',
    path: '/workforce-users/1',
    pattern: 'removeWorkforceUser',
    roles: adminOnly,
    status: 204,
  },
  {
    method: 'get',
    path: '/accounts',
    pattern: 'findAllAccounts',
    roles: adminOnly,
    status: 200,
  },
  {
    method: 'post',
    path: '/accounts',
    pattern: 'createAccount',
    roles: adminOnly,
    status: 201,
    body: {
      username: 'test27',
      password: 'test-only-password',
      role: AccountRole.VIEWER,
    },
  },
] as const;

// Supertest'in HTTP metotları için daraltılmış, any içermeyen çağrı.
function call(app: INestApplication, method: string, path: string) {
  const http = request(app.getHttpServer());
  switch (method) {
    case 'put':
      return http.put(path);
    case 'post':
      return http.post(path);
    case 'patch':
      return http.patch(path);
    case 'delete':
      return http.delete(path);
    default:
      return http.get(path);
  }
}

describe('HTTP rol izinleri — gerçek global guard ve controller akışı', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let swagger: OpenAPIObject;
  const tokens = new Map<AccountRole, string>();
  const send = vi.fn();
  const users = new Map(
    allRoles.map((role, index) => [
      role,
      { id: index + 1, username: role.toLowerCase(), role },
    ]),
  );

  beforeAll(async () => {
    vi.stubEnv('JWT_SECRET', randomBytes(32).toString('hex'));
    const { AppModule } = await import('../../app.module.js');
    const module = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [DefaultPolicyController],
    })
      .overrideProvider(RedisConnection)
      .useValue({ client: {} })
      .overrideProvider(RedisService)
      .useValue({
        get: cacheGet,
        set: async () => undefined,
        del: async () => undefined,
      })
      .overrideProvider(GeocodeService)
      .useValue({ search: geocodeSearch })
      .overrideProvider('NOTIFICATION_TCP')
      .useValue({ send, close: vi.fn() })
      .overrideProvider('WORKFORCE_TCP')
      .useValue({ send, close: vi.fn() })
      .compile();
    app = module.createNestApplication({ logger: false });
    const trace = new HttpLoggingInterceptor();
    app.use(trace.middleware());
    app.useGlobalInterceptors(trace);
    app.useGlobalFilters(new GlobalExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    app.setGlobalPrefix('api');
    swagger = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .addBearerAuth(
          { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
          'access-token',
        )
        .build(),
    );
    await app.init();
    jwt = app.get(JwtService);
    for (const [role, user] of users)
      tokens.set(role, await jwt.signAsync(user));
  });
  beforeEach(() => {
    cacheGet.mockReset().mockResolvedValue(null);
    geocodeSearch
      .mockReset()
      .mockResolvedValue({ results: [], source: 'provider' });
    send.mockReset();
    send.mockImplementation((pattern: string) =>
      of(
        pattern === 'ping'
          ? 'pong'
          : pattern === 'findAllShifts'
            ? []
            : pattern === 'findOneWorkOrder'
              ? { id: 1, status: 'OPEN', teamId: null }
              : {},
      ),
    );
  });
  afterAll(async () => {
    if (app) await app.close();
    vi.unstubAllEnvs();
  });

  it.each([AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER])(
    'CSV yükleme rol denetimi: %s',
    async (role) => {
      const result = await request(app.getHttpServer())
        .post('/api/workforce-users/import')
        .set('Authorization', `Bearer ${tokens.get(role)}`)
        .attach(
          'file',
          Buffer.from('firstName,lastName,registrationNumber\nCan,Kaya,0007'),
          'personel.csv',
        );
      expect(result.status).toBe(role === AccountRole.ADMIN ? 201 : 403);
      if (role === AccountRole.ADMIN) {
        expect(send).toHaveBeenCalledWith(
          'importWorkforceUsers',
          expect.objectContaining({
            actor: users.get(role),
            data: [
              {
                row: 2,
                person: {
                  firstName: 'Can',
                  lastName: 'Kaya',
                  registrationNumber: '0007',
                  phone: null,
                },
              },
            ],
          }),
        );
      } else expect(send).not.toHaveBeenCalled();
    },
  );

  it('geçersiz CSV satırında TCP isteği göndermez', async () => {
    const result = await request(app.getHttpServer())
      .post('/api/workforce-users/import')
      .set('Authorization', `Bearer ${tokens.get(AccountRole.ADMIN)}`)
      .attach(
        'file',
        Buffer.from(
          'firstName,lastName,registrationNumber,phone\nCan,Kaya,0007,123',
        ),
        'personel.csv',
      );
    expect(result.status).toBe(400);
    expect(result.body).toMatchObject({
      details: [{ row: 2, messages: [expect.stringContaining('10 haneli')] }],
    });
    expect(send).not.toHaveBeenCalled();
  });

  describe.each(allRoles)('%s', (role) => {
    it.each(routes)('$method $path', async (route) => {
      const allowed = (route.roles as readonly AccountRole[]).includes(role);
      const result = await call(app, route.method, `/api${route.path}`)
        .set('Authorization', `Bearer ${tokens.get(role)}`)
        .query('query' in route ? route.query : {})
        .send('body' in route ? route.body : undefined);
      expect(result.status).toBe(allowed ? route.status : 403);
      if (allowed) {
        expect(send).toHaveBeenCalledTimes(
          route.pattern === 'changeWorkOrderStatus' ? 2 : 1,
        );
        expect(send).toHaveBeenCalledWith(
          route.pattern,
          expect.objectContaining({
            actor: users.get(role),
            correlationId: expect.any(String),
          }),
        );
      } else {
        expect(result.body).toEqual({
          statusCode: 403,
          message: 'Bu işlem için yetkiniz yok',
        });
        expect(send).not.toHaveBeenCalled();
      }
    });

    it('me endpointini kullanabilir', async () => {
      const result = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${tokens.get(role)}`);
      expect(result.status).toBe(200);
      expect(result.body).toEqual(users.get(role));
      expect(send).not.toHaveBeenCalled();
    });

    it('Roles olmayan endpoint admin varsayımını uygular', async () => {
      const result = await request(app.getHttpServer())
        .get('/api/policy-default')
        .set('Authorization', `Bearer ${tokens.get(role)}`);
      expect(result.status).toBe(role === AccountRole.ADMIN ? 200 : 403);
    });
  });

  it.each(routes)(
    'token yokken $method $path 401 döner; servis çağrılmaz',
    async (route) => {
      const result = await call(app, route.method, `/api${route.path}`).send(
        'body' in route ? route.body : undefined,
      );
      expect(result.status).toBe(401);
      expect(send).not.toHaveBeenCalled();
    },
  );

  it.each(['bozuk-token', 'expired'])(
    'geçersiz token rol kontrolünden önce 401 verir: %s',
    async (value) => {
      const token =
        value === 'expired'
          ? await jwt.signAsync(users.get(AccountRole.ADMIN)!, {
              expiresIn: -1,
            })
          : value;
      const result = await request(app.getHttpServer())
        .get('/api/accounts')
        .set('Authorization', `Bearer ${token}`);
      expect(result.status).toBe(401);
      expect(send).not.toHaveBeenCalled();
    },
  );

  it('viewer body/query/header ile admin rolü göndererek izni aşamaz', async () => {
    const result = await request(app.getHttpServer())
      .post('/api/teams?role=ADMIN')
      .set('Authorization', `Bearer ${tokens.get(AccountRole.VIEWER)}`)
      .set('X-Role', 'ADMIN')
      .send({
        name: 'Yetkisiz',
        role: 'ADMIN',
        actor: users.get(AccountRole.ADMIN),
      });
    expect(result.status).toBe(403);
    expect(send).not.toHaveBeenCalled();
  });

  it('health Public kalır; geçersiz token dahi kimlik oluşturmaz', async () => {
    const result = await request(app.getHttpServer())
      .get('/api/health')
      .set('Authorization', 'Bearer bozuk-token');
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ status: 'ok', workforce: 'up', redis: 'up' });
    expect(send).toHaveBeenCalledWith(
      'ping',
      expect.objectContaining({ actor: null }),
    );
  });

  it('login token istemez; actor null ile kimlik doğrulamaya gider', async () => {
    const user = users.get(AccountRole.VIEWER)!;
    send.mockReturnValue(of({ ...user, isActive: true }));
    const result = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: user.username, password: 'test-only-password' });
    expect(result.status).toBe(200);
    expect(result.body.user).toEqual(user);
    expect(send).toHaveBeenCalledWith(
      'validateCredentials',
      expect.objectContaining({ actor: null }),
    );
  });

  it('vardiya create gövdesindeki actor/createdById silinir; token kimliği TCP zarfında kalır', async () => {
    const result = await request(app.getHttpServer())
      .post('/api/shifts')
      .set('Authorization', `Bearer ${tokens.get(AccountRole.PLANNER)}`)
      .send({
        workforceUserId: 1,
        startAt: '2099-01-02T08:00:00+03:00',
        endAt: '2099-01-02T16:00:00+03:00',
        createdById: 999,
        actor: { id: 999 },
      });
    expect(result.status).toBe(201);
    const envelope = send.mock.calls[0][1];
    expect(envelope.actor).toEqual(users.get(AccountRole.PLANNER));
    expect(envelope.data).not.toHaveProperty('createdById');
    expect(envelope.data).not.toHaveProperty('actor');
  });

  it.each([
    [
      'post',
      {
        workforceUserId: 1,
        startAt: '2099-01-02T08:00:00',
        endAt: '2099-01-02T16:00:00Z',
      },
    ],
    ['patch', { startAt: null }],
    ['patch', { workforceUserId: null }],
  ] as const)(
    'vardiya %s geçersiz DTO ile TCP çağrısından önce 400 verir',
    async (method, body) => {
      const result = await call(
        app,
        method,
        method === 'post' ? '/api/shifts' : '/api/shifts/1',
      )
        .set('Authorization', `Bearer ${tokens.get(AccountRole.PLANNER)}`)
        .send(body);
      expect(result.status).toBe(400);
      expect(send).not.toHaveBeenCalled();
    },
  );

  it('iş emri listesi çoklu durum ve tiplenmiş filtreleri TCPye taşır', async () => {
    const response = {
      data: [{ id: 7, team: null, isOverdue: true }],
      total: 4,
      page: 2,
      limit: 1,
    };
    send.mockReturnValue(of(response));
    const result = await request(app.getHttpServer())
      .get(
        '/api/work-orders?page=2&limit=1&status=OPEN&status=ASSIGNED&priority=HIGH&teamId=3&overdue=true&sortBy=priority&sortOrder=desc&search=Bakım',
      )
      .set('Authorization', `Bearer ${tokens.get(AccountRole.VIEWER)}`);
    expect(result.status).toBe(200);
    expect(result.body).toEqual(response);
    expect(send).toHaveBeenCalledWith(
      'findAllWorkOrders',
      expect.objectContaining({
        data: {
          page: 2,
          limit: 1,
          status: ['OPEN', 'ASSIGNED'],
          priority: 'HIGH',
          teamId: 3,
          overdue: true,
          sortBy: 'priority',
          sortOrder: 'desc',
          search: 'Bakım',
        },
      }),
    );
  });

  it.each([
    { sortBy: 'name;DROP TABLE team' },
    { sortBy: 'constructor' },
    { sortOrder: 'DESC;DELETE' },
    { status: 'UNKNOWN' },
    { status: ['OPEN', 'UNKNOWN'] },
    { overdue: 'yes' },
    { limit: '101' },
    { page: '0' },
    { teamId: '-1' },
    { priority: 'CRITICAL' },
  ])('iş emri liste filtresi geçersizse TCPden önce 400: %j', async (query) => {
    const result = await request(app.getHttpServer())
      .get('/api/work-orders')
      .query(query)
      .set('Authorization', `Bearer ${tokens.get(AccountRole.VIEWER)}`);
    expect(result.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it('vardiya listesi array döner; query filtreleri TCP verisine sayı olarak taşınır', async () => {
    const result = await request(app.getHttpServer())
      .get('/api/shifts')
      .set('Authorization', `Bearer ${tokens.get(AccountRole.VIEWER)}`)
      .query({
        from: '2027-01-01T00:00:00Z',
        to: '2027-01-02T00:00:00Z',
        workforceUserId: '7',
        teamId: '3',
        limit: '1',
      });
    expect(result.status).toBe(200);
    expect(result.body).toEqual([]);
    expect(send).toHaveBeenCalledWith(
      'findAllShifts',
      expect.objectContaining({
        data: expect.objectContaining({ workforceUserId: 7, teamId: 3 }),
      }),
    );
    expect(send.mock.calls[0][1].data).not.toHaveProperty('limit');
  });

  it.each([
    {},
    { from: '2027-01-01T00:00:00Z' },
    { from: '2027-01-01T00:00:00Z', to: '2027-02-10T00:00:00Z' },
    { from: '2027-01-01T00:00:00Z', to: '2027-01-01T00:00:00Z' },
    { from: '2027-01-01T00:00:00', to: '2027-01-02T00:00:00Z' },
    { from: '2027-01-01T00:00:00Z', to: '2027-01-02T00:00:00Z', teamId: 'abc' },
  ])(
    'vardiya liste filtresi geçersizse 400; TCP çağrılmaz: %j',
    async (query) => {
      const result = await request(app.getHttpServer())
        .get('/api/shifts')
        .set('Authorization', `Bearer ${tokens.get(AccountRole.VIEWER)}`)
        .query(query);
      expect(result.status).toBe(400);
      expect(send).not.toHaveBeenCalled();
    },
  );

  it('toplu vardiyada 409 details listesini HTTP yanıtına kayıpsız taşır', async () => {
    const error = {
      statusCode: 409,
      message: 'Ekip üyelerinin mevcut vardiyalarıyla çakışma var',
      details: [
        {
          workforceUserId: 1,
          registrationNumber: 'P1',
          firstName: 'Deniz',
          lastName: 'Kaya',
        },
        {
          workforceUserId: 2,
          registrationNumber: 'P2',
          firstName: 'Ece',
          lastName: 'Ak',
        },
      ],
    };
    send.mockReturnValue(throwError(() => error));
    const result = await request(app.getHttpServer())
      .post('/api/teams/1/shifts')
      .set('Authorization', `Bearer ${tokens.get(AccountRole.PLANNER)}`)
      .send({
        startAt: '2099-01-02T08:00:00+03:00',
        endAt: '2099-01-02T16:00:00+03:00',
      });
    expect(result.status).toBe(409);
    expect(result.body).toEqual(error);
  });

  it.each(['/api/shifts', '/api/shifts/1', '/api/teams/1/shifts'])(
    'çalışma kuralı details HTTP yanıtında kayıpsız kalır: %s',
    async (path) => {
      const error = {
        statusCode: 409,
        message: 'Vardiya çalışma kurallarına uymuyor',
        details: [
          {
            code: 'REST',
            workforceUserId: 1,
            value: 6,
            limit: 11,
            unit: 'hours',
            actualMinutes: 360,
            limitMinutes: 660,
            shifts: [],
            message: 'Dinlenme süresi 6 saat; en az 11 saat olmalıdır',
          },
        ],
      };
      send.mockReturnValue(throwError(() => error));
      const result = await call(
        app,
        path === '/api/shifts/1' ? 'patch' : 'post',
        path,
      )
        .set('Authorization', `Bearer ${tokens.get(AccountRole.PLANNER)}`)
        .send({
          workforceUserId: 1,
          startAt: '2099-01-02T08:00:00+03:00',
          endAt: '2099-01-02T16:00:00+03:00',
        });
      expect(result.status).toBe(409);
      expect(result.body).toEqual(error);
    },
  );

  it('toplu atamada üye/actor bilgisi bodyden alınmaz; teamId URLden gelir', async () => {
    send.mockReturnValue(of([]));
    const result = await request(app.getHttpServer())
      .post('/api/teams/7/shifts')
      .set('Authorization', `Bearer ${tokens.get(AccountRole.PLANNER)}`)
      .send({
        startAt: '2099-01-02T08:00:00+03:00',
        endAt: '2099-01-02T16:00:00+03:00',
        teamId: 999,
        workforceUserId: 999,
        memberIds: [999],
        createdById: 999,
        actor: { id: 999 },
      });
    expect(result.status).toBe(201);
    expect(result.body).toEqual([]);
    const envelope = send.mock.calls[0][1];
    expect(envelope.actor).toEqual(users.get(AccountRole.PLANNER));
    expect(envelope.data).toEqual({
      teamId: 7,
      startAt: '2099-01-02T08:00:00+03:00',
      endAt: '2099-01-02T16:00:00+03:00',
    });
  });

  it('toplu vardiya DTO hatasında servis çağrılmadan 400 döner', async () => {
    const result = await request(app.getHttpServer())
      .post('/api/teams/1/shifts')
      .set('Authorization', `Bearer ${tokens.get(AccountRole.PLANNER)}`)
      .send({ startAt: 'invalid' });
    expect(result.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it('PATCH status/teamId/code/actor alanlarını TCP verisine taşımaz', async () => {
    const result = await request(app.getHttpServer())
      .patch('/api/work-orders/1')
      .set('Authorization', `Bearer ${tokens.get(AccountRole.PLANNER)}`)
      .send({
        title: 'Yeni',
        status: 'COMPLETED',
        teamId: 9,
        code: 'forged',
        createdById: 99,
        actor: { id: 99 },
        version: 99,
      });
    expect(result.status).toBe(200);
    expect(send.mock.calls[0][1].data).toEqual({
      id: 1,
      title: 'Yeni',
      version: 99,
    });
  });
  it('Swagger iş emrinde DELETE tanımlamaz', () => {
    expect(swagger.paths['/api/work-orders/{id}'].delete).toBeUndefined();
  });
  it('DELETE isteğinde handler yoktur ve TCP gönderilmez', async () => {
    const result = await request(app.getHttpServer())
      .delete('/api/work-orders/1')
      .set('Authorization', `Bearer ${tokens.get(AccountRole.ADMIN)}`);
    expect(result.status).toBe(404);
    expect(send).not.toHaveBeenCalled();
  });
  it.each([
    ['PLANNER', 403],
    ['ADMIN', 200],
  ] as const)('IN_PROGRESS iptalinde %s sonucu %s', async (role, status) => {
    send.mockImplementation((pattern: string) =>
      of(
        pattern === 'findOneWorkOrder' ? { id: 1, status: 'IN_PROGRESS' } : {},
      ),
    );
    const token = tokens.get(
      role === 'ADMIN' ? AccountRole.ADMIN : AccountRole.PLANNER,
    );
    const result = await request(app.getHttpServer())
      .patch('/api/work-orders/1/status')
      .set('Authorization', `Bearer ${token}`)
      .send({ version: 1, status: 'CANCELLED', reason: 'iptal' });
    expect(result.status).toBe(status);
    expect(send).toHaveBeenCalledTimes(status === 403 ? 1 : 2);
    if (status === 200)
      expect(send).toHaveBeenCalledWith(
        'changeWorkOrderStatus',
        expect.objectContaining({
          data: {
            id: 1,
            version: 1,
            status: 'CANCELLED',
            reason: 'iptal',
            expectedStatus: 'IN_PROGRESS',
          },
        }),
      );
  });
  it('planner ASSIGNED iptalini yapabilir; sahte expectedStatus kullanılmaz', async () => {
    send.mockImplementation((pattern: string) =>
      of(pattern === 'findOneWorkOrder' ? { id: 1, status: 'ASSIGNED' } : {}),
    );
    const result = await request(app.getHttpServer())
      .patch('/api/work-orders/1/status')
      .set('Authorization', `Bearer ${tokens.get(AccountRole.PLANNER)}`)
      .send({
        version: 1,
        status: 'CANCELLED',
        reason: 'iptal',
        expectedStatus: 'IN_PROGRESS',
      });
    expect(result.status).toBe(200);
    expect(send).toHaveBeenCalledWith(
      'changeWorkOrderStatus',
      expect.objectContaining({
        data: {
          id: 1,
          version: 1,
          status: 'CANCELLED',
          reason: 'iptal',
          expectedStatus: 'ASSIGNED',
        },
      }),
    );
  });
  it.each([undefined, null, 0, -1, 1.5, '1', true])(
    'iş emri PATCH version geçersizse 400, TCP çağrılmaz: %j',
    async (version) => {
      for (const suffix of ['', '/status']) {
        const response = await request(app.getHttpServer())
          .patch(`/api/work-orders/1${suffix}`)
          .set('Authorization', `Bearer ${tokens.get(AccountRole.PLANNER)}`)
          .send(
            suffix
              ? { version, status: 'CANCELLED', reason: 'İptal' }
              : { version, title: 'Yeni' },
          );
        expect(response.status).toBe(400);
        expect(send).not.toHaveBeenCalled();
      }
    },
  );

  it('worker sürüm çakışması HTTP 409 ve B21 mesajıyla korunur', async () => {
    const error = {
      statusCode: 409,
      message: 'Kayıt siz düzenlerken değişti, sayfayı yenileyin',
    };
    send.mockReturnValue(throwError(() => error));
    const response = await request(app.getHttpServer())
      .patch('/api/work-orders/1')
      .set('Authorization', `Bearer ${tokens.get(AccountRole.PLANNER)}`)
      .send({ version: 1, title: 'Yeni' });
    expect(response.status).toBe(409);
    expect(response.body).toEqual(error);
  });

  it.each(allRoles)(
    'adres arama geçerli %s oturumuyla çalışır',
    async (role) => {
      const result = await request(app.getHttpServer())
        .get('/api/geo/geocode')
        .query({ q: '  KIRIKKALE  ' })
        .set('Authorization', `Bearer ${tokens.get(role)}`);
      expect(result.status).toBe(200);
      expect(result.body).toEqual({ results: [], source: 'provider' });
      expect(geocodeSearch).toHaveBeenCalledWith('kırıkkale');
      expect(send).not.toHaveBeenCalled();
    },
  );
  it.each([undefined, 'bozuk-token'])(
    'adres arama oturumsuz/geçersiz token ile provider çağırmaz',
    async (token) => {
      const call = request(app.getHttpServer())
        .get('/api/geo/geocode')
        .query({ q: 'taksim' });
      if (token) call.set('Authorization', `Bearer ${token}`);
      expect((await call).status).toBe(401);
      expect(geocodeSearch).not.toHaveBeenCalled();
    },
  );
  it.each(['ab', 'a'.repeat(201)])(
    'adres arama geçersiz q ile 400 verir',
    async (q) => {
      const result = await request(app.getHttpServer())
        .get('/api/geo/geocode')
        .query({ q })
        .set('Authorization', `Bearer ${tokens.get(AccountRole.ADMIN)}`);
      expect(result.status).toBe(400);
      expect(geocodeSearch).not.toHaveBeenCalled();
    },
  );
  it('health Redis kapalıyken de HTTP 200 ve down gösterir', async () => {
    cacheGet.mockRejectedValue(new Error('cache unavailable'));
    const result = await request(app.getHttpServer()).get('/api/health');
    expect(result.status).toBe(200);
    expect(result.body.redis).toBe('down');
  });

  it('poligon doğrulama hatasını TCP göndermeden 400 döndürür', async () => {
    const result = await request(app.getHttpServer())
      .put('/api/teams/1/zone')
      .set('Authorization', `Bearer ${tokens.get(AccountRole.ADMIN)}`)
      .send({
        area: {
          type: 'Polygon',
          coordinates: [
            [
              [41, 29],
              [41.01, 29],
              [41.01, 29.01],
              [41, 29],
            ],
          ],
        },
      });
    expect(result.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });
  it('çakışma hatasını ve ekip adını HTTP 409 olarak korur', async () => {
    send.mockReturnValue(
      throwError(() => ({
        statusCode: 409,
        message: 'Bölge, Merkez ekibinin bölgesiyle çakışıyor',
      })),
    );
    const result = await request(app.getHttpServer())
      .put('/api/teams/1/zone')
      .set('Authorization', `Bearer ${tokens.get(AccountRole.ADMIN)}`)
      .send({
        area: {
          type: 'Polygon',
          coordinates: [
            [
              [29, 41],
              [29.01, 41],
              [29.01, 41.01],
              [29, 41],
            ],
          ],
        },
      });
    expect(result.status).toBe(409);
    expect(result.body.message).toContain('Merkez');
  });
  it.each([
    [
      '/api/work-orders/42/comments?page=2&limit=15',
      'listWorkOrderComments',
      { workOrderId: 42, page: 2, limit: 15 },
    ],
    [
      '/api/me/notifications?page=2&unreadOnly=false',
      'myNotifications',
      { page: 2, unreadOnly: false },
    ],
    [
      '/api/me/notifications?unreadOnly=true',
      'myNotifications',
      { page: 1, unreadOnly: true },
    ],
  ] as const)(
    '%s sorgusunu doğru tiplerle iletir',
    async (path, pattern, data) => {
      await request(app.getHttpServer())
        .get(path)
        .set('Authorization', 'Bearer ' + tokens.get(AccountRole.ADMIN))
        .expect(200);
      expect(send).toHaveBeenCalledWith(
        pattern,
        expect.objectContaining({ data }),
      );
    },
  );
  it.each([
    '/api/work-orders/42/comments?limit=101',
    '/api/me/notifications?unreadOnly=invalid',
  ])('%s için 400 döner', async (path) => {
    await request(app.getHttpServer())
      .get(path)
      .set('Authorization', 'Bearer ' + tokens.get(AccountRole.ADMIN))
      .expect(400);
    expect(send).not.toHaveBeenCalled();
  });
  it('Swagger sorgu ve yol parametrelerini somut tiplerle yayımlar', () => {
    for (const [path, item] of Object.entries(swagger.paths)) {
      for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
        for (const param of item[method]?.parameters ?? []) {
          if (!('in' in param) || !['query', 'path'].includes(param.in))
            continue;
          const schema = param.schema;
          const type = schema && 'type' in schema ? schema.type : undefined;
          const label = method + ' ' + path + ' ' + param.name;
          expect(
            ['integer', 'number', 'string', 'boolean', 'array'],
            label,
          ).toContain(type);
          if (['page', 'limit'].includes(param.name))
            expect(type, label).toBe('integer');
          if (param.name === 'unreadOnly') expect(type, label).toBe('boolean');
        }
      }
    }
  });

  it.each([
    ['/api/work-orders/{id}/comments', 'page', 'integer', 1],
    ['/api/work-orders/{id}/comments', 'limit', 'integer', 20],
    ['/api/me/notifications', 'unreadOnly', 'boolean', false],
    ['/api/me/notifications', 'page', 'integer', 1],
    ['/api/materials/{id}/bom', 'quantity', 'number', 1],
  ] as const)(
    'Swagger %s %s için doğru varsayılanı gösterir',
    (path, name, type, value) => {
      expect(swagger.paths[path].get?.parameters).toContainEqual(
        expect.objectContaining({
          name,
          in: 'query',
          required: false,
          schema: expect.objectContaining({ type, default: value }),
        }),
      );
    },
  );

  it('Swagger mevcut tüm endpointler için rolleri ve public istisnaları açıklar', () => {
    for (const route of routes) {
      const path = `/api${route.path.replace('/1', '/{id}').replace('/2', '/{workforceUserId}')}`;
      const item = swagger.paths[path];
      const operation = item?.[route.method];
      expect(operation?.description).toContain(
        `İzin verilen roller: ${route.roles.join(', ')}.`,
      );
      expect(operation?.responses).toHaveProperty('401');
      expect(operation?.responses).toHaveProperty('403');
    }
    expect(swagger.paths['/api/auth/me'].get?.description).toContain(
      'ADMIN, PLANNER, VIEWER',
    );
    for (const [path, method] of [
      ['/api/auth/login', 'post'],
      ['/api/health', 'get'],
    ] as const) {
      expect(swagger.paths[path][method]?.description).toContain(
        'Herkese açık',
      );
      expect(swagger.paths[path][method]?.security).toBeUndefined();
    }
  });
});
