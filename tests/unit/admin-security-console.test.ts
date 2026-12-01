import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("next/headers", () => ({
    headers: vi.fn(async () => new Headers()),
}));

vi.mock("@/lib/redis", () => ({
    resolveUpstashRedisConfig: () => ({
        url: null,
        token: null,
        isConfigured: false,
    }),
    redis: {},
}));

const sendTransactionalEmailMock = vi.fn(async () => ({
    data: { id: "alert-1" },
    error: null,
    provider: "resend" as const,
}));

vi.mock("@/lib/email", () => ({
    EMAIL_SENDER: "no-reply@hbc-logistique.com",
    isAnyEmailProviderConfigured: () => true,
    sendTransactionalEmail: (...args: unknown[]) =>
        sendTransactionalEmailMock(...(args as [])),
}));

import {
    checkRateLimit,
    listActiveRateLimitBans,
    resetMemoryRateLimitStoreForTest,
    unbanRateLimitEntry,
} from "@/lib/rate-limit";
import {
    notifyAdminNewIpLogin,
    resetAdminKnownIpsForTest,
} from "@/lib/admin-security-alerts";

describe("Sprint 53 - Admin Security Console & New-IP Admin Login Alert", () => {
    beforeEach(() => {
        resetMemoryRateLimitStoreForTest();
        resetAdminKnownIpsForTest();
        sendTransactionalEmailMock.mockClear();
    });

    it("lists an active 24h ban and restores immediate access after 1-click unban", async () => {
        const opts = {
            scope: "auth-sign-in",
            identifier: "203.0.113.77",
            limit: 1,
            windowSeconds: 60,
            dailyLimit: 1,
            dailyBanSeconds: 86_400,
        };

        const first = await checkRateLimit(opts);
        expect(first.allowed).toBe(true);

        const banned = await checkRateLimit(opts);
        expect(banned.allowed).toBe(false);
        expect(banned.tier).toBe("daily_ban");

        const bans = await listActiveRateLimitBans();
        expect(bans.length).toBe(1);
        expect(bans[0]?.scope).toBe("auth-sign-in");
        expect(bans[0]?.identifier).toBe("203.0.113.77");

        const unbanned = await unbanRateLimitEntry(
            "auth-sign-in",
            "203.0.113.77"
        );
        expect(unbanned).toBe(true);

        const afterList = await listActiveRateLimitBans();
        expect(afterList.length).toBe(0);

        const restored = await checkRateLimit(opts);
        expect(restored.allowed).toBe(true);
    });

    it("alerts admin by email only when logging in from a previously unseen IP", async () => {
        const base = {
            userId: "admin-1",
            email: "admin@hbc-logistique.com",
            name: "Admin HBC",
            userAgent: "Mozilla/5.0",
        };

        // 1. Premier login (baseline initiale) -> pas d'alerte
        const r1 = await notifyAdminNewIpLogin({
            ...base,
            ipAddress: "198.51.100.10",
        });
        expect(r1).toEqual({ alerted: false, reason: "first_baseline" });
        expect(sendTransactionalEmailMock).not.toHaveBeenCalled();

        // 2. Même IP connue -> pas d'alerte
        const r2 = await notifyAdminNewIpLogin({
            ...base,
            ipAddress: "198.51.100.10",
        });
        expect(r2).toEqual({ alerted: false, reason: "known_ip" });
        expect(sendTransactionalEmailMock).not.toHaveBeenCalled();

        // 3. Nouvelle IP inconnue -> envoi alerte email
        const r3 = await notifyAdminNewIpLogin({
            ...base,
            ipAddress: "192.0.2.88",
        });
        expect(r3).toEqual({ alerted: true, reason: "alert_sent" });
        expect(sendTransactionalEmailMock).toHaveBeenCalledTimes(1);

        // 4. Reconnexion depuis cette nouvelle IP désormais connue -> pas de doublon
        const r4 = await notifyAdminNewIpLogin({
            ...base,
            ipAddress: "192.0.2.88",
        });
        expect(r4).toEqual({ alerted: false, reason: "known_ip" });
        expect(sendTransactionalEmailMock).toHaveBeenCalledTimes(1);
    });
});
