import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { CacheService } from './cache.service';
import { createTenantContextMock } from '../tenant/tenant-context.mock';

const redisMock = {
  get: jest.fn(),
  setex: jest.fn(),
  del: jest.fn(),
  keys: jest.fn(),
};

jest.mock('@upstash/redis', () => ({
  Redis: jest.fn().mockImplementation(() => redisMock),
}));
import { Redis } from '@upstash/redis';

function makeConfig(values: Record<string, string | undefined>) {
  return {
    get: jest.fn((key: string) => values[key]),
  } as unknown as ConfigService;
}

const configured = {
  UPSTASH_REDIS_REST_URL: 'https://redis.example',
  UPSTASH_REDIS_REST_TOKEN: 'token',
};

describe('CacheService', () => {
  let ctx: ReturnType<typeof createTenantContextMock>;

  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    ctx = createTenantContextMock(7);
  });

  describe('when Redis is not configured', () => {
    let service: CacheService;

    beforeEach(() => {
      service = new CacheService(makeConfig({}), ctx);
    });

    it('does not create a Redis client', () => {
      expect(Redis).not.toHaveBeenCalled();
    });

    it('get() returns null', async () => {
      await expect(service.get('k')).resolves.toBeNull();
    });

    it('set/del/delPattern are no-ops', async () => {
      await service.set('k', 1, 10);
      await service.del('k');
      await service.delPattern('k:*');
      expect(redisMock.setex).not.toHaveBeenCalled();
      expect(redisMock.del).not.toHaveBeenCalled();
      expect(redisMock.keys).not.toHaveBeenCalled();
    });

    it('getOrSet() always calls the fetcher', async () => {
      const fetcher = jest.fn().mockResolvedValue({ a: 1 });
      await expect(service.getOrSet('k', 10, fetcher)).resolves.toEqual({
        a: 1,
      });
      expect(fetcher).toHaveBeenCalledTimes(1);
    });
  });

  describe('when Redis is configured', () => {
    let service: CacheService;

    beforeEach(() => {
      service = new CacheService(makeConfig(configured), ctx);
    });

    it('creates the client with retries disabled and a timeout signal', () => {
      expect(Redis).toHaveBeenCalledWith(
        expect.objectContaining({
          url: configured.UPSTASH_REDIS_REST_URL,
          token: configured.UPSTASH_REDIS_REST_TOKEN,
          retry: false,
          signal: expect.any(Function),
        }),
      );
    });

    it('uses CACHE_TIMEOUT_MS for the abort signal', () => {
      const timeoutSpy = jest.spyOn(AbortSignal, 'timeout');
      new CacheService(
        makeConfig({ ...configured, CACHE_TIMEOUT_MS: '300' }),
        ctx,
      );
      const opts = (Redis as unknown as jest.Mock).mock.calls.at(-1)[0] as {
        signal: () => AbortSignal;
      };
      opts.signal();
      expect(timeoutSpy).toHaveBeenCalledWith(300);
      timeoutSpy.mockRestore();
    });

    it('get() returns cached value', async () => {
      redisMock.get.mockResolvedValue({ a: 1 });
      await expect(service.get('k')).resolves.toEqual({ a: 1 });
    });

    it('get() returns null on miss', async () => {
      redisMock.get.mockResolvedValue(null);
      await expect(service.get('k')).resolves.toBeNull();
    });

    it('get() returns null when Redis throws (timeout)', async () => {
      redisMock.get.mockRejectedValue(new Error('aborted'));
      await expect(service.get('k')).resolves.toBeNull();
    });

    it('set() stores JSON with TTL', async () => {
      await service.set('k', { a: 1 }, 60);
      expect(redisMock.setex).toHaveBeenCalledWith('t:7:k', 60, '{"a":1}');
    });

    it('set() swallows Redis errors', async () => {
      redisMock.setex.mockRejectedValue(new Error('down'));
      await expect(service.set('k', 1, 60)).resolves.toBeUndefined();
    });

    it('del() deletes the key and swallows errors', async () => {
      await service.del('k');
      expect(redisMock.del).toHaveBeenCalledWith('t:7:k');

      redisMock.del.mockRejectedValueOnce(new Error('down'));
      await expect(service.del('k')).resolves.toBeUndefined();
    });

    it('delPattern() deletes every matching key', async () => {
      redisMock.keys.mockResolvedValue(['t:7:orders:1', 't:7:orders:2']);
      await service.delPattern('orders:*');
      expect(redisMock.keys).toHaveBeenCalledWith('t:7:orders:*');
      expect(redisMock.del).toHaveBeenCalledWith(
        't:7:orders:1',
        't:7:orders:2',
      );
    });

    it('delPattern() does nothing when no keys match', async () => {
      redisMock.keys.mockResolvedValue([]);
      await service.delPattern('orders:*');
      expect(redisMock.del).not.toHaveBeenCalled();
    });

    it('delPattern() swallows errors', async () => {
      redisMock.keys.mockRejectedValue(new Error('down'));
      await expect(service.delPattern('x:*')).resolves.toBeUndefined();
    });

    it('getOrSet() returns cached value without calling fetcher', async () => {
      redisMock.get.mockResolvedValue('cached');
      const fetcher = jest.fn();
      await expect(service.getOrSet('k', 10, fetcher)).resolves.toBe('cached');
      expect(fetcher).not.toHaveBeenCalled();
    });

    it('getOrSet() fetches and stores on miss', async () => {
      redisMock.get.mockResolvedValue(null);
      redisMock.setex.mockResolvedValue('OK');
      const fetcher = jest.fn().mockResolvedValue({ fresh: true });
      await expect(service.getOrSet('k', 10, fetcher)).resolves.toEqual({
        fresh: true,
      });
      expect(redisMock.setex).toHaveBeenCalledWith(
        't:7:k',
        10,
        '{"fresh":true}',
      );
    });

    it('getOrSet() does not wait for a slow cache write', async () => {
      redisMock.get.mockResolvedValue(null);
      redisMock.setex.mockReturnValue(new Promise(() => undefined)); // never resolves
      const fetcher = jest.fn().mockResolvedValue('data');
      await expect(service.getOrSet('k', 10, fetcher)).resolves.toBe('data');
    });

    it('get() reads the tenant-prefixed key', async () => {
      redisMock.get.mockResolvedValue(null);
      await service.get('dashboard:summary');
      expect(redisMock.get).toHaveBeenCalledWith('t:7:dashboard:summary');
    });

    it('two tenants never share a key', async () => {
      redisMock.setex.mockResolvedValue('OK');
      await service.set('dashboard:summary', 1, 60);
      ctx.setTenantId(8);
      await service.set('dashboard:summary', 2, 60);
      expect(redisMock.setex).toHaveBeenNthCalledWith(
        1,
        't:7:dashboard:summary',
        60,
        '1',
      );
      expect(redisMock.setex).toHaveBeenNthCalledWith(
        2,
        't:8:dashboard:summary',
        60,
        '2',
      );
    });

    it('skips the cache entirely without a tenant (fail closed)', async () => {
      ctx.getTenantId.mockReturnValue(null);
      const fetcher = jest.fn().mockResolvedValue('db');
      await expect(service.getOrSet('k', 10, fetcher)).resolves.toBe('db');
      await service.del('k');
      await service.delPattern('orders:*');
      expect(redisMock.get).not.toHaveBeenCalled();
      expect(redisMock.setex).not.toHaveBeenCalled();
      expect(redisMock.del).not.toHaveBeenCalled();
      expect(redisMock.keys).not.toHaveBeenCalled();
    });

    it('skips the cache in platform bypass mode', async () => {
      ctx.isBypassed.mockReturnValue(true);
      await expect(service.get('k')).resolves.toBeNull();
      expect(redisMock.get).not.toHaveBeenCalled();
    });

    it('prefixes CACHE_NAMESPACE when set', async () => {
      const nsService = new CacheService(
        makeConfig({ ...configured, CACHE_NAMESPACE: 'local' }),
        ctx,
      );
      await nsService.del('k');
      expect(redisMock.del).toHaveBeenCalledWith('local:t:7:k');
    });

    it('getOrSet() propagates fetcher errors', async () => {
      redisMock.get.mockResolvedValue(null);
      const fetcher = jest.fn().mockRejectedValue(new Error('db down'));
      await expect(service.getOrSet('k', 10, fetcher)).rejects.toThrow(
        'db down',
      );
    });
  });
});
