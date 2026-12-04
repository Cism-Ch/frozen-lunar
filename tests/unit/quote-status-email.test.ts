import { describe, it, expect, vi, beforeEach } from "vitest";
import { QuoteStatus } from "@/generated/prisma/client";

const sendTransactionalEmailMock = vi.fn();
const quoteFindUniqueMock = vi.fn();
const quoteUpdateMock = vi.fn();
const quoteHistoryCreateMock = vi.fn();

vi.mock("next/cache", () => ({
    revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth-guard", () => ({
    requireAdmin: vi.fn(async () => ({
        id: "admin-1",
        name: "Admin HBC",
        email: "admin@hbc-logistique.ci",
        role: "admin",
    })),
    getOptionalUser: vi.fn(async () => null),
}));

vi.mock("@/lib/email", () => ({
    EMAIL_SENDER: "no-reply@hbc-logistique.ci",
    isAnyEmailProviderConfigured: () => true,
    sendTransactionalEmail: (...args: unknown[]) =>
        sendTransactionalEmailMock(...args),
}));

vi.mock("@/lib/prisma", () => ({
    default: {
        quote: {
            findUnique: (...args: unknown[]) => quoteFindUniqueMock(...args),
            update: (...args: unknown[]) => quoteUpdateMock(...args),
        },
        quoteHistory: {
            create: (...args: unknown[]) => quoteHistoryCreateMock(...args),
        },
    },
}));

import {
    updateQuoteStatusAction,
    resendQuoteStatusEmailAction,
} from "@/app/actions/quote-management";

describe("Sprint 57 - Invariant Quote Status Emails & Delivery Tracking", () => {
    const baseQuote = {
        id: "quote-123",
        trackingCode: "HBC-2026-0042",
        clientName: "BTP Ivoire SA",
        email: "client@btp-ivoire.ci",
        amount: "1 250 000 FCFA HT",
        pickupLocation: "Port Autonome d'Abidjan",
        dropoffLocation: "Yamoussoukro",
        status: QuoteStatus.PENDING,
        supplementaryInfo: {
            category: "container",
            pricingBreakdown: { totalTtc: 1475000 },
        },
    };

    beforeEach(() => {
        vi.clearAllMocks();
        sendTransactionalEmailMock.mockResolvedValue({
            data: { id: "mail-1" },
            error: null,
            provider: "resend",
        });
        quoteHistoryCreateMock.mockResolvedValue({ id: "hist-1" });
    });

    it("automatically sends invariant email on PENDING with cause and preserves supplementaryInfo", async () => {
        quoteFindUniqueMock.mockResolvedValueOnce({
            status: QuoteStatus.VALIDATED,
        });
        quoteUpdateMock
            .mockResolvedValueOnce({
                ...baseQuote,
                status: QuoteStatus.PENDING,
            })
            .mockResolvedValueOnce({
                ...baseQuote,
                status: QuoteStatus.PENDING,
            });

        const res = await updateQuoteStatusAction(
            "quote-123",
            "En attente",
            "Pièces justificatives (KYC / accès chantier) manquantes"
        );

        expect(res.success).toBe(true);
        expect(res.emailDelivery?.status).toBe("sent");
        expect(res.emailDelivery?.forStatus).toBe("PENDING");
        expect(res.emailDelivery?.reason).toBe(
            "Pièces justificatives (KYC / accès chantier) manquantes"
        );
        expect(sendTransactionalEmailMock).toHaveBeenCalledTimes(1);
        expect(sendTransactionalEmailMock).toHaveBeenCalledWith(
            expect.objectContaining({
                to: ["client@btp-ivoire.ci"],
                subject: expect.stringContaining("remis en attente"),
            })
        );

        // Verify supplementaryInfo merge preserved existing keys (pricingBreakdown)
        const persistCall = quoteUpdateMock.mock.calls[1]?.[0];
        expect(persistCall.data.supplementaryInfo.pricingBreakdown).toEqual({
            totalTtc: 1475000,
        });
        expect(
            persistCall.data.supplementaryInfo.statusEmailDelivery.status
        ).toBe("sent");
    });

    it("records failed delivery cleanly on resendQuoteStatusEmailAction without throwing", async () => {
        quoteFindUniqueMock.mockResolvedValueOnce({
            ...baseQuote,
            status: QuoteStatus.VALIDATED,
        });
        quoteUpdateMock.mockResolvedValueOnce({
            ...baseQuote,
            status: QuoteStatus.VALIDATED,
        });
        sendTransactionalEmailMock.mockResolvedValueOnce({
            data: null,
            error: new Error("SMTP timeout"),
            provider: "gmail_smtp",
        });

        const res = await resendQuoteStatusEmailAction("quote-123");

        expect(res.error).toContain("SMTP timeout");
        expect(res.data?.delivery.status).toBe("failed");
        expect(res.data?.delivery.forStatus).toBe("VALIDATED");
        expect(quoteHistoryCreateMock).toHaveBeenCalledTimes(1);
    });
});
