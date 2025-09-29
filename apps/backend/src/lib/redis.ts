import Redis from 'ioredis';
import { config } from '../config';
import { loggerService as logger } from '../services/logger';

type Primitive = string | number | null;

class InMemoryRedis {
  private kv = new Map<string, string>();
  private lists = new Map<string, string[]>();
  private hashes = new Map<string, Map<string, string>>();
  private ttl = new Map<string, number>();

  private purgeIfExpired(key: string) {
    const expiresAt = this.ttl.get(key);
    if (typeof expiresAt === 'number' && Date.now() > expiresAt) {
      this.ttl.delete(key);
      this.kv.delete(key);
      this.lists.delete(key);
      this.hashes.delete(key);
      return true;
    }
    return false;
  }

  private touchKey(key: string) {
    this.purgeIfExpired(key);
  }

  async get(key: string): Promise<string | null> {
    this.touchKey(key);
    return this.kv.get(key) ?? null;
  }

  async set(key: string, value: Primitive, ...args: any[]): Promise<'OK'> {
    const str = value === null ? 'null' : String(value);
    let expiresAt: number | undefined;
    if (args && args.length >= 2) {
      const idx = args.findIndex((a: any) => String(a).toUpperCase() === 'EX');
      if (idx >= 0 && args[idx + 1]) {
        const sec = parseInt(String(args[idx + 1]), 10) || 0;
        expiresAt = Date.now() + sec * 1000;
      }
    }
    this.kv.set(key, str);
    if (expiresAt) {
      this.ttl.set(key, expiresAt);
    } else {
      this.ttl.delete(key);
    }
    return 'OK';
  }

  async setex(key: string, seconds: number, value: Primitive): Promise<'OK'> {
    const str = value === null ? 'null' : String(value);
    this.kv.set(key, str);
    this.ttl.set(key, Date.now() + seconds * 1000);
    return 'OK';
  }

  async del(...keys: string[] | [string[]]): Promise<number> {
    const list = Array.isArray(keys[0]) ? (keys[0] as string[]) : (keys as string[]);
    let count = 0;
    for (const k of list) {
      if (this.kv.delete(k)) count++;
      if (this.lists.delete(k)) count++;
      if (this.hashes.delete(k)) count++;
      if (this.ttl.delete(k)) {
        // ttl delete não incrementa contagem extra
      }
    }
    return count;
  }

  async keys(pattern: string): Promise<string[]> {
    const esc = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    const rx = new RegExp(`^${esc}$`);
    const allKeys = this.collectKeys();
    return allKeys.filter((key) => rx.test(key));
  }

  async scan(cursor: string, _mode: string, pattern: string, _countLabel?: string, count?: number): Promise<[string, string[]]> {
    const batchSize = typeof count === 'number' && count > 0 ? count : 10;
    const keys = await this.keys(pattern || '*');
    const start = parseInt(cursor, 10) || 0;
    const slice = keys.slice(start, start + batchSize);
    const nextCursor = start + batchSize >= keys.length ? '0' : String(start + batchSize);
    return [nextCursor, slice];
  }

  async incr(key: string): Promise<number> {
    const cur = Number((await this.get(key)) || '0');
    const next = cur + 1;
    this.kv.set(key, String(next));
    this.ttl.delete(key);
    return next;
  }

  async expire(key: string, seconds: number): Promise<number> {
    if (!this.collectKeys().includes(key)) {
      return 0;
    }
    this.ttl.set(key, Date.now() + seconds * 1000);
    return 1;
  }

  async lpush(key: string, value: string): Promise<number> {
    this.touchKey(key);
    const arr = this.lists.get(key) || [];
    arr.unshift(value);
    this.lists.set(key, arr);
    return arr.length;
  }

  async lrange(key: string, start: number, stop: number): Promise<string[]> {
    this.touchKey(key);
    const arr = this.lists.get(key) || [];
    const end = stop === -1 ? arr.length : stop + 1;
    return arr.slice(start, end);
  }

  async lrem(key: string, count: number, value: string): Promise<number> {
    this.touchKey(key);
    const arr = this.lists.get(key) || [];
    let removed = 0;
    if (count === 0) {
      const filtered = arr.filter((v) => {
        if (v === value) { removed++; return false; }
        return true;
      });
      this.lists.set(key, filtered);
      return removed;
    }
    const newArr: string[] = [];
    for (const v of arr) {
      if (v === value && removed < Math.abs(count)) { removed++; continue; }
      newArr.push(v);
    }
    this.lists.set(key, newArr);
    return removed;
  }

  async hset(key: string, field: string, value: Primitive): Promise<number> {
    this.touchKey(key);
    const str = value === null ? 'null' : String(value);
    let hash = this.hashes.get(key);
    if (!hash) {
      hash = new Map();
      this.hashes.set(key, hash);
    }
    const existed = hash.has(field);
    hash.set(field, str);
    return existed ? 0 : 1;
  }

  multi() {
    const self = this;
    const ops: Array<() => Promise<any>> = [];
    return {
      setex(key: string, seconds: number, value: Primitive) { ops.push(() => self.setex(key, seconds, value)); return this; },
      del(...keys: string[]) { ops.push(() => self.del(...keys)); return this; },
      lpush(key: string, value: string) { ops.push(() => self.lpush(key, value)); return this; },
      lrem(key: string, count: number, value: string) { ops.push(() => self.lrem(key, count, value)); return this; },
      hset(key: string, field: string, value: Primitive) { ops.push(() => self.hset(key, field, value)); return this; },
      async exec() { const results: any[] = []; for (const fn of ops) { results.push(await fn()); } return results; }
    } as any;
  }

  on() {
    return this;
  }

  private collectKeys(): string[] {
    const keys = new Set<string>();
    const now = Date.now();

    for (const [key, expiresAt] of this.ttl.entries()) {
      if (typeof expiresAt === 'number' && expiresAt <= now) {
        this.ttl.delete(key);
        this.kv.delete(key);
        this.lists.delete(key);
        this.hashes.delete(key);
      }
    }

    this.kv.forEach((_v, key) => keys.add(key));
    this.lists.forEach((_v, key) => keys.add(key));
    this.hashes.forEach((_v, key) => keys.add(key));

    return Array.from(keys)
      .filter((key) => !this.purgeIfExpired(key))
      .sort();
  }
}

function createRedis(): Redis {
  if (String(process.env.REDIS_DISABLED).toLowerCase() === 'true') {
    logger.warn('REDIS_DISABLED=true — usando stub em memória');
    return new InMemoryRedis() as unknown as Redis;
  }
  const client = new Redis({
    host: config.redis.host,
    port: config.redis.port,
    maxRetriesPerRequest: 1,
    retryStrategy: (times: number) => {
      if (times > 3) {
        logger.error('Falha ao conectar ao Redis após 3 tentativas');
        return null as any;
      }
      return Math.min(times * 100, 3000);
    }
  }) as unknown as Redis;

  (client as any).on('error', (error: Error) => {
    logger.error('Erro na conexão com Redis:', error);
  });
  (client as any).on('connect', () => {
    logger.info('Conectado ao Redis com sucesso');
  });
  return client;
}

export type RedisClient = ReturnType<typeof createRedis>;
export const redis = createRedis();
export default redis;
