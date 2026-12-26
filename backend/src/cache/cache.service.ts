import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from '@upstash/redis';
import { TenantContext } from '../tenant/tenant-context.service';

/**
 * Cache dùng chung (Upstash REST). Mọi key đều được tự động gắn tiền tố tenant:
 *
 *   {CACHE_NAMESPACE:}t:{tenantId}:{key}
 *
 * → service chỉ cần dùng key logic ('orders:...', 'dashboard:summary'), không
 * thể đọc/xoá nhầm cache của công ty khác. Không có tenant trong context
 * (job nền, platform admin bypass) → bỏ qua cache hoàn toàn (fail-closed:
 * luôn đọc DB, không ghi gì).
 */
@Injectable()
export class CacheService {
  private redis: Redis | null = null;
  private readonly namespace: string;
  private readonly logger = new Logger(CacheService.name);

  // TTL mặc định (giây)
  static readonly TTL = {
    DASHBOARD: 60 * 5, // 5 phút
    CATEGORIES: 60 * 30, // 30 phút
    PRODUCTS: 60 * 5, // 5 phút
    ORDERS: 60 * 2, // 2 phút
    CUSTOMERS: 60 * 5, // 5 phút
  };

  constructor(
    private config: ConfigService,
    private tenantContext: TenantContext,
  ) {
    const url = this.config.get<string>('UPSTASH_REDIS_REST_URL');
    const token = this.config.get<string>('UPSTASH_REDIS_REST_TOKEN');
    const timeoutMs = Number(this.config.get('CACHE_TIMEOUT_MS')) || 1500;
    // Cho phép môi trường local/staging dùng chung 1 Redis với prod mà không đụng key prod
    const ns = (this.config.get<string>('CACHE_NAMESPACE') ?? '').trim();
    this.namespace = ns ? `${ns}:` : '';

    if (!url || !token) {
      this.logger.warn('⚠️ Redis not configured — caching disabled');
      return;
    }

    this.redis = new Redis({
      url,
      token,
      retry: false,
      signal: () => AbortSignal.timeout(timeoutMs),
    });
    this.logger.log(`✅ Redis cache ready (Upstash, timeout: ${timeoutMs}ms)`);
  }

  /** Key vật lý trong Redis cho tenant hiện tại; null = không cache. */
  private scoped(key: string): string | null {
    if (this.tenantContext.isBypassed()) return null;
    const tenantId = this.tenantContext.getTenantId();
    if (!tenantId) return null;
    return `${this.namespace}t:${tenantId}:${key}`;
  }

  // ─── GET ──────────────────────────────────────────────
  async get<T>(key: string): Promise<T | null> {
    const fullKey = this.scoped(key);
    if (!this.redis || !fullKey) return null;

    try {
      const data = await this.redis.get<T>(fullKey);
      if (data) {
        this.logger.debug(`🎯 Cache HIT: ${fullKey}`);
      }
      return data;
    } catch (error) {
      this.logger.error(`Cache GET error for ${fullKey}:`, error);
      return null;
    }
  }

  // ─── SET ──────────────────────────────────────────────
  async set(key: string, value: unknown, ttl: number): Promise<void> {
    const fullKey = this.scoped(key);
    if (!this.redis || !fullKey) return;

    try {
      await this.redis.setex(fullKey, ttl, JSON.stringify(value));
      this.logger.debug(`💾 Cache SET: ${fullKey} (TTL: ${ttl}s)`);
    } catch (error) {
      this.logger.error(`Cache SET error for ${fullKey}:`, error);
    }
  }

  // ─── DELETE ───────────────────────────────────────────
  async del(key: string): Promise<void> {
    const fullKey = this.scoped(key);
    if (!this.redis || !fullKey) return;

    try {
      await this.redis.del(fullKey);
      this.logger.debug(`🗑️ Cache DEL: ${fullKey}`);
    } catch (error) {
      this.logger.error(`Cache DEL error for ${fullKey}:`, error);
    }
  }

  // ─── DELETE BY PATTERN (chỉ trong tenant hiện tại) ────
  async delPattern(pattern: string): Promise<void> {
    const fullPattern = this.scoped(pattern);
    if (!this.redis || !fullPattern) return;

    try {
      const keys = await this.redis.keys(fullPattern);
      if (keys.length > 0) {
        await this.redis.del(...keys);
        this.logger.debug(
          `🗑️ Cache DEL pattern: ${fullPattern} (${keys.length} keys)`,
        );
      }
    } catch (error) {
      this.logger.error(`Cache DEL pattern error for ${fullPattern}:`, error);
    }
  }

  // ─── GET OR SET (helper) ──────────────────────────────
  async getOrSet<T>(
    key: string,
    ttl: number,
    fetcher: () => Promise<T>,
  ): Promise<T> {
    // 1. Thử lấy từ cache
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;

    // 2. Cache miss → lấy từ DB
    const data = await fetcher();

    // 3. Lưu vào cache (không chặn response nếu Redis chậm/lỗi)
    void this.set(key, data, ttl);

    this.logger.debug(`📦 Cache MISS → DB: ${key}`);
    return data;
  }
}
