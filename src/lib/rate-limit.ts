import { headers } from "next/headers";
import { redis, resolveUpstashRedisConfig } from "@/lib/redis";
import { logger } from "@/lib/logger";

export type RateLimitTier = "ok" | "cooldown" | "daily_ban";

export interface RateLimitResult {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
    tier: RateLimitTier;
    strikes: number;
    message?: string;
}

export interface RateLimitOptions {
    scope: string;
    identifier?: string;
    limit: number;
    windowSeconds: number;
    /** Plafond cumulatif sur 24h (ex: max 40 uploads S3 / jour) */
    dailyLimit?: number;
    /** Paliers de cooldown progressif en secondes (défaut: 2 min puis 15 min) */
    cooldownStepsSeconds?: number[];
    /** Nombre d'infractions en 24h déclenchant le blocage journalier (défaut: 3) */
    dailyBanAfterStrikes?: number;
    /** Durée du blocage journalier en secondes (défaut: 24h) */
    dailyBanSeconds?: number;
}

const DEFAULT_COOLDOWN_STEPS = [120, 900]; // 2 min -> 15 min
const DEFAULT_BAN_STRIKES = 3;
const DEFAULT_BAN_SECONDS = 86_400; // 24h
const DAY_SECONDS = 86_400;

// Repli mémoire local (utilisé uniquement si Upstash Redis n'est pas configuré ou en test)
interface MemoryBucket {
    value: number;
    expiresAt: number;
}
const memoryStore = new Map<string, MemoryBucket>();

function memGetTtlSeconds(key: string, now: number): number {
    const entry = memoryStore.get(key);
    if (!entry || now >= entry.expiresAt) {
        memoryStore.delete(key);
        return 0;
    }
    return Math.max(1, Math.ceil((entry.expiresAt - now) / 1000));
}

function memIncr(key: string, ttlSeconds: number, now: number): number {
    const existing = memoryStore.get(key);
    if (!existing || now >= existing.expiresAt) {
        memoryStore.set(key, { value: 1, expiresAt: now + ttlSeconds * 1000 });
        return 1;
    }
    existing.value += 1;
    return existing.value;
}

function memSet(key: string, ttlSeconds: number, now: number): void {
    memoryStore.set(key, { value: 1, expiresAt: now + ttlSeconds * 1000 });
}

export function resetMemoryRateLimitStoreForTest(): void {
    memoryStore.clear();
}

/**
 * Formate une durée en secondes en libellé français clair (ex: "2 minutes", "24 heures").
 */
export function formatDurationFr(seconds: number): string {
    const s = Math.max(1, Math.round(seconds));
    if (s < 60) return `${s} seconde${s > 1 ? "s" : ""}`;
    if (s < 3600) {
        const mins = Math.ceil(s / 60);
        return `${mins} minute${mins > 1 ? "s" : ""}`;
    }
    const hours = Math.ceil(s / 3600);
    return `${hours} heure${hours > 1 ? "s" : ""}`;
}

export function formatRateLimitErrorMessage(
    tier: Exclude<RateLimitTier, "ok">,
    retryAfterSeconds: number
): string {
    const duration = formatDurationFr(retryAfterSeconds);
    if (tier === "daily_ban") {
        return `Accès temporairement suspendu (${duration} restantes) suite à des tentatives répétées. Réessayez demain ou contactez notre support.`;
    }
    return `Trop de tentatives récentes. Merci de patienter ${duration} avant de réessayer.`;
}

/**
 * Extrait l'adresse IP client depuis les en-têtes proxy (Vercel / Reverse Proxy).
 */
export async function getClientIpAddress(): Promise<string> {
    try {
        const hdrs = await headers();
        const forwarded = hdrs.get("x-forwarded-for");
        if (forwarded) {
            return forwarded.split(",")[0]?.trim() || "unknown";
        }
        return hdrs.get("x-real-ip")?.trim() || "unknown";
    } catch {
        return "unknown";
    }
}

/**
 * Moteur de Rate-Limiting Progressif 3 Paliers (Fenêtre -> Cooldown croissant -> Ban 24h)
 * basé sur Upstash Redis avec repli mémoire local en dev/test.
 */
export async function checkRateLimit(
    options: RateLimitOptions
): Promise<RateLimitResult> {
    const id = options.identifier || (await getClientIpAddress());
    const cooldownSteps =
        options.cooldownStepsSeconds && options.cooldownStepsSeconds.length > 0
            ? options.cooldownStepsSeconds
            : DEFAULT_COOLDOWN_STEPS;
    const banAfterStrikes =
        options.dailyBanAfterStrikes ?? DEFAULT_BAN_STRIKES;
    const banSeconds = options.dailyBanSeconds ?? DEFAULT_BAN_SECONDS;

    const base = `rl:${options.scope}:${id}`;
    const banKey = `${base}:ban`;
    const cooldownKey = `${base}:cd`;
    const strikesKey = `${base}:strikes`;
    const dailyKey = `${base}:day`;
    const winKey = base;

    const config = resolveUpstashRedisConfig();

    // Chemin Upstash Redis (Production / Staging)
    if (config.isConfigured) {
        try {
            // 1. Vérifier un blocage journalier (24h) actif
            const banTtl = await redis.ttl(banKey);
            if (banTtl > 0) {
                return {
                    allowed: false,
                    remaining: 0,
                    retryAfterSeconds: banTtl,
                    tier: "daily_ban",
                    strikes: banAfterStrikes,
                    message: formatRateLimitErrorMessage("daily_ban", banTtl),
                };
            }

            // 2. Vérifier un cooldown temporaire actif
            const cdTtl = await redis.ttl(cooldownKey);
            if (cdTtl > 0) {
                return {
                    allowed: false,
                    remaining: 0,
                    retryAfterSeconds: cdTtl,
                    tier: "cooldown",
                    strikes: 1,
                    message: formatRateLimitErrorMessage("cooldown", cdTtl),
                };
            }

            // 3. Vérifier le plafond cumulatif journalier (optionnel, ex: S3 uploads)
            if (options.dailyLimit && options.dailyLimit > 0) {
                const dayCount = await redis.incr(dailyKey);
                if (dayCount === 1) {
                    await redis.expire(dailyKey, DAY_SECONDS);
                }
                if (dayCount > options.dailyLimit) {
                    await redis.set(banKey, "1", { ex: banSeconds });
                    logger.warn("Rate-limit daily cap reached -> 24h ban", {
                        scope: options.scope,
                        id,
                        dailyLimit: options.dailyLimit,
                    });
                    return {
                        allowed: false,
                        remaining: 0,
                        retryAfterSeconds: banSeconds,
                        tier: "daily_ban",
                        strikes: banAfterStrikes,
                        message: formatRateLimitErrorMessage(
                            "daily_ban",
                            banSeconds
                        ),
                    };
                }
            }

            // 4. Compteur de fenêtre courante
            const count = await redis.incr(winKey);
            if (count === 1) {
                await redis.expire(winKey, options.windowSeconds);
            }

            if (count > options.limit) {
                const strikes = await redis.incr(strikesKey);
                if (strikes === 1) {
                    await redis.expire(strikesKey, DAY_SECONDS);
                }

                if (strikes >= banAfterStrikes) {
                    await redis.set(banKey, "1", { ex: banSeconds });
                    logger.warn(
                        "Rate-limit repeated abuse -> 24h daily ban activated",
                        { scope: options.scope, id, strikes }
                    );
                    return {
                        allowed: false,
                        remaining: 0,
                        retryAfterSeconds: banSeconds,
                        tier: "daily_ban",
                        strikes,
                        message: formatRateLimitErrorMessage(
                            "daily_ban",
                            banSeconds
                        ),
                    };
                }

                const stepIdx = Math.min(
                    strikes - 1,
                    cooldownSteps.length - 1
                );
                const cdDuration = cooldownSteps[stepIdx] ?? 120;
                await redis.set(cooldownKey, "1", { ex: cdDuration });
                return {
                    allowed: false,
                    remaining: 0,
                    retryAfterSeconds: cdDuration,
                    tier: "cooldown",
                    strikes,
                    message: formatRateLimitErrorMessage(
                        "cooldown",
                        cdDuration
                    ),
                };
            }

            return {
                allowed: true,
                remaining: Math.max(0, options.limit - count),
                retryAfterSeconds: 0,
                tier: "ok",
                strikes: 0,
            };
        } catch (error: unknown) {
            logger.warn("Rate-limit Redis indisponible (fail-open)", {
                scope: options.scope,
                error: error instanceof Error ? error.message : String(error),
            });
            return {
                allowed: true,
                remaining: options.limit,
                retryAfterSeconds: 0,
                tier: "ok",
                strikes: 0,
            };
        }
    }

    // Chemin mémoire locale (dev / tests sans Upstash Redis)
    const now = Date.now();
    const memBanTtl = memGetTtlSeconds(banKey, now);
    if (memBanTtl > 0) {
        return {
            allowed: false,
            remaining: 0,
            retryAfterSeconds: memBanTtl,
            tier: "daily_ban",
            strikes: banAfterStrikes,
            message: formatRateLimitErrorMessage("daily_ban", memBanTtl),
        };
    }

    const memCdTtl = memGetTtlSeconds(cooldownKey, now);
    if (memCdTtl > 0) {
        return {
            allowed: false,
            remaining: 0,
            retryAfterSeconds: memCdTtl,
            tier: "cooldown",
            strikes: 1,
            message: formatRateLimitErrorMessage("cooldown", memCdTtl),
        };
    }

    if (options.dailyLimit && options.dailyLimit > 0) {
        const dayCount = memIncr(dailyKey, DAY_SECONDS, now);
        if (dayCount > options.dailyLimit) {
            memSet(banKey, banSeconds, now);
            return {
                allowed: false,
                remaining: 0,
                retryAfterSeconds: banSeconds,
                tier: "daily_ban",
                strikes: banAfterStrikes,
                message: formatRateLimitErrorMessage("daily_ban", banSeconds),
            };
        }
    }

    const count = memIncr(winKey, options.windowSeconds, now);
    if (count > options.limit) {
        const strikes = memIncr(strikesKey, DAY_SECONDS, now);
        if (strikes >= banAfterStrikes) {
            memSet(banKey, banSeconds, now);
            return {
                allowed: false,
                remaining: 0,
                retryAfterSeconds: banSeconds,
                tier: "daily_ban",
                strikes,
                message: formatRateLimitErrorMessage("daily_ban", banSeconds),
            };
        }
        const stepIdx = Math.min(strikes - 1, cooldownSteps.length - 1);
        const cdDuration = cooldownSteps[stepIdx] ?? 120;
        memSet(cooldownKey, cdDuration, now);
        return {
            allowed: false,
            remaining: 0,
            retryAfterSeconds: cdDuration,
            tier: "cooldown",
            strikes,
            message: formatRateLimitErrorMessage("cooldown", cdDuration),
        };
    }

    return {
        allowed: true,
        remaining: Math.max(0, options.limit - count),
        retryAfterSeconds: 0,
        tier: "ok",
        strikes: 0,
    };
}

export interface ActiveRateLimitBan {
    scope: string;
    identifier: string;
    remainingSeconds: number;
    remainingLabel: string;
    source: "redis" | "memory";
}

function parseBanKey(key: string): { scope: string; identifier: string } | null {
    if (!key.startsWith("rl:") || !key.endsWith(":ban")) return null;
    const inner = key.slice(3, -4); // retire "rl:" et ":ban"
    const sep = inner.indexOf(":");
    if (sep <= 0 || sep >= inner.length - 1) return null;
    return {
        scope: inner.slice(0, sep),
        identifier: inner.slice(sep + 1),
    };
}

/**
 * Liste les blocages journaliers (24h) actuellement actifs (Upstash Redis ou mémoire locale).
 */
export async function listActiveRateLimitBans(
    maxItems = 100
): Promise<ActiveRateLimitBan[]> {
    const config = resolveUpstashRedisConfig();
    const results: ActiveRateLimitBan[] = [];

    if (config.isConfigured) {
        try {
            const keys = await redis.keys("rl:*:ban");
            const bounded = keys.slice(0, maxItems);
            for (const key of bounded) {
                const parsed = parseBanKey(key);
                if (!parsed) continue;
                const ttl = await redis.ttl(key);
                if (ttl > 0) {
                    results.push({
                        scope: parsed.scope,
                        identifier: parsed.identifier,
                        remainingSeconds: ttl,
                        remainingLabel: formatDurationFr(ttl),
                        source: "redis",
                    });
                }
            }
            return results.sort((a, b) => b.remainingSeconds - a.remainingSeconds);
        } catch (error: unknown) {
            logger.warn("listActiveRateLimitBans Redis error", {
                error: error instanceof Error ? error.message : String(error),
            });
            return [];
        }
    }

    const now = Date.now();
    for (const key of memoryStore.keys()) {
        const parsed = parseBanKey(key);
        if (!parsed) continue;
        const ttl = memGetTtlSeconds(key, now);
        if (ttl > 0) {
            results.push({
                scope: parsed.scope,
                identifier: parsed.identifier,
                remainingSeconds: ttl,
                remainingLabel: formatDurationFr(ttl),
                source: "memory",
            });
        }
        if (results.length >= maxItems) break;
    }

    return results.sort((a, b) => b.remainingSeconds - a.remainingSeconds);
}

/**
 * Lève immédiatement un blocage 24h (et réinitialise cooldown, strikes et compteurs) pour un scope + identifiant.
 */
export async function unbanRateLimitEntry(
    scope: string,
    identifier: string
): Promise<boolean> {
    const cleanScope = scope.trim();
    const cleanId = identifier.trim();
    if (!cleanScope || !cleanId) return false;

    const base = `rl:${cleanScope}:${cleanId}`;
    const keysToDelete = [
        `${base}:ban`,
        `${base}:cd`,
        `${base}:strikes`,
        `${base}:day`,
        base,
    ];

    const config = resolveUpstashRedisConfig();
    if (config.isConfigured) {
        try {
            await redis.del(...keysToDelete);
            logger.info("Admin unbanned rate-limit entry (Redis)", {
                scope: cleanScope,
                identifier: cleanId,
            });
            return true;
        } catch (error: unknown) {
            logger.warn("unbanRateLimitEntry Redis error", {
                scope: cleanScope,
                error: error instanceof Error ? error.message : String(error),
            });
            return false;
        }
    }

    for (const k of keysToDelete) {
        memoryStore.delete(k);
    }
    logger.info("Admin unbanned rate-limit entry (memory)", {
        scope: cleanScope,
        identifier: cleanId,
    });
    return true;
}
