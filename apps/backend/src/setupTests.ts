import { Pool } from 'pg';

// Mock do banco de dados para testes
const mockPool = {
  query: jest.fn(),
  connect: jest.fn(),
  end: jest.fn(),
  on: jest.fn()
};

jest.mock('pg', () => ({
  Pool: jest.fn(() => mockPool)
}));

// Mock do Winston logger preservando funções utilitárias reais
jest.mock('./services/logger', () => {
  const actual = jest.requireActual('./services/logger');

  actual.logger.info = jest.fn();
  actual.logger.error = jest.fn();
  actual.logger.warn = jest.fn();
  actual.logger.debug = jest.fn();

  return actual;
});

// Setup global test variables
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key';
process.env.DB_NAME = 'test_db';
process.env.DB_USER = 'test_user';
process.env.DB_PASSWORD = 'test_password';
process.env.REDIS_DISABLED = 'true';

// Global test timeout
jest.setTimeout(10000);

// Clean up after each test
afterEach(() => {
  jest.clearAllMocks();
});

export { mockPool };
