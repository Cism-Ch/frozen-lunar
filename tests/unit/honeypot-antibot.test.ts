import { beforeEach, describe, expect, it, vi } from "vitest";

const {
    mockCheckRateLimit,
    mockContactCreate,
    mockNewsletterFindUnique,
    mockNewsletterCreate,
    mockSendTransactionalEmail,
} = vi.hoisted(() => ({
    mockCheckRateLimit: vi.fn(),
    mockContactCreate: vi.fn(),
    mockNewsletterFindUnique: vi.fn(),
    mockNewsletterCreate: vi.fn(),
    mockSendTransactionalEmail: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: mockCheckRateLimit }));
vi.mock("@/lib/auth-guard", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/lib/prisma", () => {
    const prismaMock = {
        contactMessage: { create: mockContactCreate },
        newsletterSubscriber: {
            findUnique: mockNewsletterFindUnique,
            create: mockNewsletterCreate,
        },
    };
    return { default: prismaMock, prisma: prismaMock };
});
vi.mock("@/lib/email", () => ({
    EMAIL_SENDER: "test@hbc-logistique.com",
    isAnyEmailProviderConfigured: vi.fn(() => true),
    sendTransactionalEmail: mockSendTransactionalEmail,
}));

import { sendContactMessageAction } from "@/app/actions/contact";
import { subscribeNewsletterAction } from "@/app/actions/newsletter-actions";

describe("Sprint 52: Zero-Friction Honeypot Anti-Bot Protection", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockCheckRateLimit.mockResolvedValue({ allowed: true });
    });

    it("silently discards contact bot submission when honeypot field is filled", async () => {
        const res = await sendContactMessageAction({
            firstName: "Spam",
            lastName: "Bot",
            email: "bot@spam.xyz",
            phone: "+225 07 00 00 00 00",
            message: "Buy cheap links now!",
            website: "https://spam.xyz",
        });

        expect(res.error).toBeNull();
        expect(res.data?.success).toBe(true);
        expect(mockContactCreate).not.toHaveBeenCalled();
        expect(mockSendTransactionalEmail).not.toHaveBeenCalled();
    });

    it("silently discards newsletter bot submission when honeypot field is filled", async () => {
        const res = await subscribeNewsletterAction({
            email: "bot@spam.xyz",
            website: "https://spam.xyz",
        });

        expect(res.error).toBeNull();
        expect(res.data?.subscribed).toBe(true);
        expect(mockNewsletterCreate).not.toHaveBeenCalled();
        expect(mockSendTransactionalEmail).not.toHaveBeenCalled();
    });
});
