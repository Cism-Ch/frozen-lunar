import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { mockHandlerPost, mockCheckRateLimit } = vi.hoisted(() => ({
    mockHandlerPost: vi.fn(),
    mockCheckRateLimit: vi.fn(),
}));

vi.mock("better-auth/next-js", () => ({
    toNextJsHandler: vi.fn(() => ({
        GET: vi.fn(),
        POST: mockHandlerPost,
    })),
}));

vi.mock("@/lib/auth", () => ({
    auth: {},
}));

vi.mock("@/lib/rate-limit", () => ({
    checkRateLimit: mockCheckRateLimit,
}));

import { POST as authPOST } from "@/app/api/auth/[...all]/route";

describe("Sprint 51: Better-Auth Brute-Force Shield", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockHandlerPost.mockResolvedValue(
            new Response(JSON.stringify({ ok: true }), { status: 200 })
        );
    });

    it("blocks repeated sign-in attempts with HTTP 429 and Retry-After header", async () => {
        mockCheckRateLimit.mockResolvedValue({
            allowed: false,
            remaining: 0,
            retryAfterSeconds: 900,
            tier: "cooldown",
            strikes: 2,
            message:
                "Trop de tentatives récentes. Merci de patienter 15 minutes avant de réessayer.",
        });

        const req = new NextRequest(
            "http://localhost:3000/api/auth/sign-in/email",
            { method: "POST" }
        );
        const res = await authPOST(req);

        expect(res.status).toBe(429);
        expect(res.headers.get("retry-after")).toBe("900");
        expect(res.headers.get("cache-control")).toBe("no-store");
        expect(mockHandlerPost).not.toHaveBeenCalled();
    });

    it("forwards normal sign-in requests when allowed", async () => {
        mockCheckRateLimit.mockResolvedValue({
            allowed: true,
            remaining: 5,
            retryAfterSeconds: 0,
            tier: "ok",
            strikes: 0,
        });

        const req = new NextRequest(
            "http://localhost:3000/api/auth/sign-in/email",
            { method: "POST" }
        );
        const res = await authPOST(req);

        expect(res.status).toBe(200);
        expect(mockHandlerPost).toHaveBeenCalledTimes(1);
    });
});
