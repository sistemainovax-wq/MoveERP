import request from 'supertest';
import express from 'express';

process.env.NODE_ENV = 'test';
process.env.PORT = '0';
process.env.REDIS_DISABLED = 'true';

const mockUser = {
  id: '99',
  role: 'admin',
  email: 'admin@move.com'
};

const authenticateToken = jest.fn((req: any, _res: any, next: any) => {
  req.user = mockUser;
  next();
});

const passThroughMiddleware = jest.fn((_req: any, _res: any, next: any) => next());

const buildRoleGuard = (roles: string | string[]) => {
  const allowed = Array.isArray(roles) ? roles : [roles];
  return (req: any, res: any, next: any) => {
    const role = req?.user?.role;
    if (!role || !allowed.includes(role)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }
    return next();
  };
};

jest.mock('../../middleware/auth', () => ({
  AuthService: {
    login: jest.fn(),
    getProfile: jest.fn(),
    register: jest.fn(),
    updateProfile: jest.fn(),
    changePassword: jest.fn(),
    generateToken: jest.fn(),
    validateToken: jest.fn(),
    verifyToken: jest.fn()
  },
  authenticateToken,
  requireProfissional: passThroughMiddleware,
  requireAdmin: buildRoleGuard('admin'),
  requireGestor: passThroughMiddleware,
  requirePermissions: () => passThroughMiddleware,
  requireRole: (roles: string | string[]) => buildRoleGuard(roles),
  authorize: () => passThroughMiddleware,
  PERMISSIONS: {}
}));

jest.mock('../../config/database', () => {
  const pool = { query: jest.fn() };
  return {
    __esModule: true,
    pool,
    default: pool
  };
});

const { pool } = require('../../config/database');
const poolQueryMock = pool.query as jest.Mock;

const { apiRoutes } = require('../api');

const app = express();
app.use(express.json());
app.use(apiRoutes);

describe('Notifications routes - delete notification', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    authenticateToken.mockImplementation((req: any, _res: any, next: any) => {
      req.user = mockUser;
      next();
    });
    mockUser.role = 'admin';
  });

  it('should delete a notification belonging to the authenticated user', async () => {
    poolQueryMock.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 55 }] });

    const response = await request(app)
      .delete('/notifications/55')
      .set('Authorization', 'Bearer valid-token');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, data: { id: 55 } });
    expect(poolQueryMock).toHaveBeenCalledWith(
      'DELETE FROM notifications WHERE id = $1 AND user_id = $2 RETURNING id',
      [55, Number(mockUser.id)]
    );
  });

  it('should return 404 when notification does not exist for the user', async () => {
    poolQueryMock.mockResolvedValueOnce({ rowCount: 0, rows: [] });

    const response = await request(app)
      .delete('/notifications/123')
      .set('Authorization', 'Bearer valid-token');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ success: false, error: 'Notificação não encontrada' });
    expect(poolQueryMock).toHaveBeenCalledWith(
      'DELETE FROM notifications WHERE id = $1 AND user_id = $2 RETURNING id',
      [123, Number(mockUser.id)]
    );
  });

  it('should prevent deletion when request is not authenticated', async () => {
    authenticateToken.mockImplementationOnce((req: any, res: any) => {
      res.status(401).json({ error: 'Token de acesso requerido' });
    });

    const response = await request(app)
      .delete('/notifications/10');

    expect(response.status).toBe(401);
    expect(poolQueryMock).not.toHaveBeenCalled();
  });
});

describe('Notifications routes - create notification', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    poolQueryMock.mockReset();
    authenticateToken.mockImplementation((req: any, _res: any, next: any) => {
      req.user = mockUser;
      next();
    });
    mockUser.role = 'admin';
  });

  it('should allow administrators to create notifications for other users', async () => {
    poolQueryMock.mockResolvedValueOnce({
      rowCount: 1,
      rows: [
        {
          id: 501,
          user_id: 77,
          title: 'Teste',
          message: 'Mensagem'
        }
      ]
    });

    const response = await request(app)
      .post('/notifications')
      .set('Authorization', 'Bearer valid-token')
      .send({
        user_id: 77,
        title: 'Teste',
        message: 'Mensagem'
      });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ success: true });
    expect(poolQueryMock).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO notifications'),
      [77, 'Teste', 'Mensagem', 'info', null, JSON.stringify({})]
    );
  });

  it('should block non-admin users from creating notifications', async () => {
    mockUser.role = 'user';

    const response = await request(app)
      .post('/notifications')
      .set('Authorization', 'Bearer valid-token')
      .send({
        user_id: 77,
        title: 'Teste',
        message: 'Mensagem'
      });

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ error: 'Acesso negado' });
    expect(poolQueryMock).not.toHaveBeenCalled();
  });
});
