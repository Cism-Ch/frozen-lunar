import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next/headers", () => ({
    headers: vi
        .fn()
        .mockResolvedValue(new Headers({ "x-forwarded-for": "198.51.100.42" })),
}));

vi.mock("@/lib/redis", () => ({
    redis: {},
    resolveUpstashRedisConfig: vi.fn(() => ({ isConfigured: false })),
}));

vi.mock("@/lib/auth", () => ({
    auth: { api: { getSession: vi.fn().mockResolvedValue(null) } },
}));

vi.mock("@/lib/storage", () => ({
    uploadBufferToStorage: vi.fn(),
    getPublicUrl: vi.fn((k: string) => `https://cdn.example/${k}`),
}));

import {
    checkRateLimit,
    resetMemoryRateLimitStoreForTest,
} from "@/lib/rate-limit";
import { POST as uploadPOST } from "@/app/api/upload/route";

describe("Sprint 50: Progressive 3-Tier Rate-Limiting & S3 Upload Hardening", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        resetMemoryRateLimitStoreForTest();
    });

    it("escalates from window limit -> 2m cooldown -> 15m cooldown -> 24h daily ban", async () => {
        const opts = {
            scope: "test-progressive",
            identifier: "ip-1",
            limit: 2,
            windowSeconds: 600,
            cooldownStepsSeconds: [120, 900],
            dailyBanAfterStrikes: 3,
            dailyBanSeconds: 86_400,
        };

        expect((await checkRateLimit(opts)).allowed).toBe(true);
        expect((await checkRateLimit(opts)).allowed).toBe(true);

        // Strike 1 -> cooldown 2 min (120s)
        const s1 = await checkRateLimit(opts);
        expect(s1.allowed).toBe(false);
        expect(s1.tier).toBe("cooldown");
        expect(s1.retryAfterSeconds).toBe(120);
        expect(s1.message).toContain("2 minutes");

        // Expire cooldown 1
        vi.useFakeTimers();
        vi.setSystemTime(Date.now() + 125_000);

        // Strike 2 -> cooldown 15 min (900s)
        const s2 = await checkRateLimit(opts);
        expect(s2.allowed).toBe(false);
        expect(s2.tier).toBe("cooldown");
        expect(s2.retryAfterSeconds).toBe(900);
        expect(s2.message).toContain("15 minutes");

        // Expire cooldown 2 (nouvelle fenêtre de 10 min ouverte après 15 min)
        vi.setSystemTime(Date.now() + 905_000);

        // L'attaquant recommence à abuser dans la nouvelle fenêtre -> Strike 3 = ban 24h
        expect((await checkRateLimit(opts)).allowed).toBe(true);
        expect((await checkRateLimit(opts)).allowed).toBe(true);
        const s3 = await checkRateLimit(opts);
        expect(s3.allowed).toBe(false);
        expect(s3.tier).toBe("daily_ban");
        expect(s3.retryAfterSeconds).toBe(86_400);
        expect(s3.message).toContain("24 heures");

        vi.useRealTimers();
    });

    it("enforces strict 24h dailyLimit cap immediately with daily_ban", async () => {
        const opts = {
            scope: "test-daily-cap",
            identifier: "ip-2",
            limit: 10,
            windowSeconds: 60,
            dailyLimit: 3,
        };

        expect((await checkRateLimit(opts)).allowed).toBe(true);
        expect((await checkRateLimit(opts)).allowed).toBe(true);
        expect((await checkRateLimit(opts)).allowed).toBe(true);

        const blocked = await checkRateLimit(opts);
        expect(blocked.allowed).toBe(false);
        expect(blocked.tier).toBe("daily_ban");
        expect(blocked.retryAfterSeconds).toBe(86_400);
    });

    it("rejects oversized Content-Length on POST /api/upload with HTTP 413 before parsing body", async () => {
        const req = new NextRequest("http://localhost:3000/api/upload", {
            method: "POST",
            headers: {
                "content-length": String(10 * 1024 * 1024),
            },
        });

        const res = await uploadPOST(req);
        expect(res.status).toBe(413);
    });
});
