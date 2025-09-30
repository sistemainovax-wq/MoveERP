import type { Express, RequestHandler } from 'express';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import hpp from 'hpp';

import type { Env } from '../config/env';
import { env as defaultEnv } from '../config/env';
import { logger } from '../services/logger';

export type SecurityEnvConfig = Pick<Env, 'NODE_ENV' | 'CORS_ORIGIN' | 'CORS_ALLOWED_HEADERS' | 'RATE_LIMIT_DISABLE'>;

type StaticCorsOrigin = boolean | string | RegExp | Array<boolean | string | RegExp>;
type CustomCorsOrigin = (
  requestOrigin: string | undefined,
  callback: (err: Error | null, origin?: StaticCorsOrigin) => void
) => void;

interface StaticCorsOptions {
  origin?: StaticCorsOrigin | CustomCorsOrigin;
  methods?: string | string[];
  allowedHeaders?: string | string[];
  exposedHeaders?: string | string[];
  credentials?: boolean;
  maxAge?: number;
  preflightContinue?: boolean;
  optionsSuccessStatus?: number;
}

type CorsOrigin = StaticCorsOrigin | CustomCorsOrigin;

export interface SecurityMiddlewareOptions {
  env?: Partial<SecurityEnvConfig>;
  corsOptions?: StaticCorsOptions;
  jsonLimit?: string;
  urlencodedLimit?: string;
  rateLimitWindowMs?: number;
  rateLimitMax?: number;
  rateLimitMessage?: string;
  rateLimitPath?: string;
  skipRateLimit?: boolean;
  enforceJsonContentType?: boolean;
}

export interface SecurityMiddlewareBundle {
  env: SecurityEnvConfig;
  corsOptions: StaticCorsOptions;
  globalMiddlewares: RequestHandler[];
  rateLimitMiddleware: RequestHandler;
  shouldApplyRateLimit: boolean;
  rateLimitPath: string;
}

const DEFAULT_JSON_LIMIT = '10mb';
const DEFAULT_URLENCODED_LIMIT = '10mb';
const DEFAULT_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const DEFAULT_RATE_LIMIT_MAX = 100;
const DEFAULT_RATE_LIMIT_MESSAGE = 'Muitas tentativas, tente novamente em 15 minutos.';

const baseEnvConfig: SecurityEnvConfig = {
  NODE_ENV: defaultEnv.NODE_ENV,
  CORS_ORIGIN: defaultEnv.CORS_ORIGIN,
  RATE_LIMIT_DISABLE: defaultEnv.RATE_LIMIT_DISABLE
};

const parseCorsOrigin = (env: SecurityEnvConfig): CorsOrigin => {
  const rawOrigins = env.CORS_ORIGIN
    ?.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (env.NODE_ENV === 'production' && (!rawOrigins || rawOrigins.length === 0)) {
    throw new Error('CORS_ORIGIN deve ser definido em produção e conter pelo menos uma origem.');
  }

  if (!rawOrigins || rawOrigins.length === 0) {
    return true;
  }

  if (rawOrigins.length === 1 && rawOrigins[0] === '*') {
    if (env.NODE_ENV === 'production') {
      throw new Error('CORS_ORIGIN não pode ser "*" em produção. Liste as origens explicitamente.');
    }
    return true;
  }

  return rawOrigins;
};

const sanitizeString = (value: string): string =>
  value
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/javascript:/gi, '')
    .split('\u0000').join('');

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Object.prototype.toString.call(value) === '[object Object]';

const sanitizeValue = (input: unknown): unknown => {
  if (typeof input === 'string') {
    return sanitizeString(input);
  }

  if (Array.isArray(input)) {
    return input.map(sanitizeValue);
  }

  if (isPlainObject(input)) {
    const result: Record<string, unknown> = {};
    Object.entries(input).forEach(([key, value]) => {
      const safeKey = key.replace(/\$/g, '_').replace(/\./g, '_');
      result[safeKey] = sanitizeValue(value);
    });
    return result;
  }

  return input;
};

export const createSecurityMiddleware = (
  options: SecurityMiddlewareOptions = {}
): SecurityMiddlewareBundle => {
  const effectiveEnv: SecurityEnvConfig = {
    ...baseEnvConfig,
    ...options.env,
    CORS_ORIGIN: options.env?.CORS_ORIGIN ?? baseEnvConfig.CORS_ORIGIN
  };

  const defaultAllowedHeaders: string[] = [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'X-CSRF-Token'
  ];
  const additionalAllowedHeaders = defaultEnv.CORS_ALLOWED_HEADERS
    ?.split(',')
    .map((header) => header.trim())
    .filter((header) => header.length > 0);

  const allowedHeaders = Array.from(new Set([
    ...defaultAllowedHeaders,
    ...(additionalAllowedHeaders || [])
  ]));

  const corsOptions: StaticCorsOptions = options.corsOptions ?? {
    origin: parseCorsOrigin(effectiveEnv),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders
  };

  const jsonLimit = options.jsonLimit ?? DEFAULT_JSON_LIMIT;
  const urlencodedLimit = options.urlencodedLimit ?? DEFAULT_URLENCODED_LIMIT;

  const globalMiddlewares: RequestHandler[] = [
    helmet(),
    compression(),
    cors(corsOptions)
  ];

  // Bloquear origens fora da whitelist quando origin é estático
  if (Array.isArray(corsOptions.origin)) {
    const allowedOrigins = new Set(
      corsOptions.origin
        .filter((origin): origin is string => typeof origin === 'string')
    );
    globalMiddlewares.push((req, res, next) => {
      const origin = req.get('origin');
      if (origin && allowedOrigins.size > 0 && !allowedOrigins.has(origin)) {
        return res.status(403).json({ error: 'Origem não permitida' });
      }
      return next();
    });
  }

  globalMiddlewares.push(
    express.json({ limit: jsonLimit }),
    express.urlencoded({ extended: true, limit: urlencodedLimit }),
    hpp(),
    (req, _res, next) => {
      if (req.body && typeof req.body === 'object') {
        req.body = sanitizeValue(req.body) as typeof req.body;
      }

      if (req.query && typeof req.query === 'object') {
        req.query = sanitizeValue(req.query) as typeof req.query;
      }

      if (req.params && typeof req.params === 'object') {
        req.params = sanitizeValue(req.params) as typeof req.params;
      }

      next();
    }
  );

  if (options.enforceJsonContentType !== false) {
    globalMiddlewares.push((req, res, next) => {
      const method = req.method?.toUpperCase();
      if (!method || !['POST', 'PUT', 'PATCH'].includes(method)) {
        return next();
      }

      const contentType = req.headers['content-type'];
      if (!contentType) {
        return res.status(415).json({ error: 'Content-Type deve ser application/json' });
      }

      if (contentType.includes('multipart/form-data')) {
        return next();
      }

      if (!contentType.includes('application/json')) {
        return res.status(415).json({ error: 'Content-Type deve ser application/json' });
      }

      return next();
    });
  }

  const rateLimitMiddleware = rateLimit({
    windowMs: options.rateLimitWindowMs ?? DEFAULT_RATE_LIMIT_WINDOW_MS,
    max: options.rateLimitMax ?? DEFAULT_RATE_LIMIT_MAX,
    message: options.rateLimitMessage ?? DEFAULT_RATE_LIMIT_MESSAGE,
    standardHeaders: true,
    legacyHeaders: false
  });

  const shouldApplyRateLimit = !(options.skipRateLimit ?? effectiveEnv.RATE_LIMIT_DISABLE);

  return {
    env: effectiveEnv,
    corsOptions,
    globalMiddlewares,
    rateLimitMiddleware,
    shouldApplyRateLimit,
    rateLimitPath: options.rateLimitPath ?? '/api/'
  };
};

export const applySecurityMiddleware = (
  app: Express,
  options: SecurityMiddlewareOptions = {}
): SecurityMiddlewareBundle => {
  const bundle = createSecurityMiddleware(options);

  bundle.globalMiddlewares.forEach((middleware) => {
    app.use(middleware);
  });

  if (bundle.shouldApplyRateLimit) {
    app.use(bundle.rateLimitPath, bundle.rateLimitMiddleware);
  } else {
    logger.info('Rate limiting desativado via RATE_LIMIT_DISABLE');
  }

  return bundle;
};

export default applySecurityMiddleware;
