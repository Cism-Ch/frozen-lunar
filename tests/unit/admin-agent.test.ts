import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("next/cache", () => ({
    revalidatePath: vi.fn(),
}));

const {
    requireAdminMock,
    updateQuoteStatusActionMock,
    resendQuoteStatusEmailActionMock,
    listActiveRateLimitBansMock,
    unbanRateLimitEntryMock,
} = vi.hoisted(() => ({
    requireAdminMock: vi.fn(),
    updateQuoteStatusActionMock: vi.fn(),
    resendQuoteStatusEmailActionMock: vi.fn(),
    listActiveRateLimitBansMock: vi.fn(),
    unbanRateLimitEntryMock: vi.fn(),
}));

vi.mock("@/lib/auth-guard", () => ({
    requireAdmin: requireAdminMock,
}));

vi.mock("@/app/actions/quote-management", () => ({
    updateQuoteStatusAction: updateQuoteStatusActionMock,
    resendQuoteStatusEmailAction: resendQuoteStatusEmailActionMock,
}));

vi.mock("@/lib/rate-limit", () => ({
    listActiveRateLimitBans: listActiveRateLimitBansMock,
    unbanRateLimitEntry: unbanRateLimitEntryMock,
}));

vi.mock("@/lib/prisma", () => ({
    default: {
        quote: {
            findMany: vi.fn().mockResolvedValue([
                {
                    id: "q-1",
                    trackingCode: "HBC-2026-143025-4K8M2P",
                    clientName: "Client Test",
                    email: "client@test.ci",
                    itemType: "Containers",
                    pickupLocation: "Abidjan",
                    dropoffLocation: "San-Pédro",
                    status: "PENDING",
                    amount: "À calculer",
                    cancellationReason: null,
                },
            ]),
            findFirst: vi.fn(),
            findUnique: vi.fn(),
            groupBy: vi
                .fn()
                .mockResolvedValue([
                    { status: "PENDING", _count: { _all: 1 } },
                ]),
            update: vi.fn(),
        },
        quoteHistory: {
            create: vi.fn(),
        },
        vehicle: {
            findMany: vi.fn().mockResolvedValue([
                {
                    id: "v-1",
                    slug: "bus-64-places",
                    name: "Bus 64 places Grand Tourisme",
                    availableQuantity: 2,
                    totalQuantity: 3,
                    dailyRateFcfa: 250000,
                },
            ]),
            findFirst: vi.fn().mockResolvedValue({
                id: "v-1",
                slug: "bus-64-places",
                name: "Bus 64 places Grand Tourisme",
                availableQuantity: 2,
                totalQuantity: 3,
            }),
            update: vi.fn().mockResolvedValue({
                id: "v-1",
                name: "Bus 64 places Grand Tourisme",
                availableQuantity: 3,
                totalQuantity: 3,
            }),
        },
        partnerApplication: {
            findMany: vi.fn().mockResolvedValue([]),
            findFirst: vi.fn(),
            update: vi.fn(),
        },
        contactMessage: {
            findMany: vi.fn().mockResolvedValue([
                {
                    id: "c-1",
                    firstName: "Awa",
                    lastName: "Koné",
                    email: "awa@client.ci",
                    message: "Besoin d'un camion plateau",
                    createdAt: new Date(),
                },
            ]),
            updateMany: vi.fn().mockResolvedValue({ count: 2 }),
        },
        customerFeedback: {
            findMany: vi.fn().mockResolvedValue([
                {
                    id: "f-1",
                    label: "COMPLIMENT",
                    sentiment: "positive",
                    summary: "Livraison ponctuelle",
                    contactInfo: "client@test.ci",
                    status: "NEW",
                },
            ]),
            findUnique: vi.fn().mockResolvedValue({
                id: "f-1",
                label: "COMPLIMENT",
                status: "NEW",
            }),
            update: vi.fn().mockResolvedValue({
                id: "f-1",
                status: "RESOLVED",
            }),
        },
    },
}));

import prisma from "@/lib/prisma";
import {
    askAdminCopilotAction,
    executeAdminCopilotAction,
} from "@/app/actions/admin-agent-actions";

describe("Admin AI Copilot Security & Execution (Sprint 58)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireAdminMock.mockResolvedValue({
            id: "admin-1",
            name: "Admin HBC",
            email: "admin@hbclogistique.ci",
            role: "admin",
        });
        listActiveRateLimitBansMock.mockResolvedValue([]);
        unbanRateLimitEntryMock.mockResolvedValue(true);
        updateQuoteStatusActionMock.mockResolvedValue({
            success: true,
            quote: { id: "q-1", status: "Validé" },
            emailDelivery: {
                status: "sent",
                forStatus: "VALIDATED",
                recipient: "client@test.ci",
                provider: "resend",
                sentAt: new Date().toISOString(),
            },
        });
        vi.mocked(prisma.quote.findFirst).mockResolvedValue({
            id: "q-1",
            trackingCode: "HBC-2026-143025-4K8M2P",
            clientName: "Client Test",
            email: "client@test.ci",
            status: "PENDING",
            amount: "À calculer",
        } as never);
    });

    it("blocks non-admin callers on both ask and execute endpoints", async () => {
        requireAdminMock.mockRejectedValueOnce(
            new Error("Accès refusé. Rôle administrateur requis.")
        );

        const res = await askAdminCopilotAction({
            prompt: "Fais-moi un résumé du jour",
        });
        expect(res.data).toBeNull();
        expect(res.error).toContain("administrateur");

        requireAdminMock.mockRejectedValueOnce(
            new Error("Accès refusé. Rôle administrateur requis.")
        );
        const execRes = await executeAdminCopilotAction({
            tool: "mark_contacts_read",
            summary: "Marquer les messages lus",
        });
        expect(execRes.data).toBeNull();
        expect(execRes.error).toContain("administrateur");
    });

    it("returns an instant operational summary with clickable admin links and zero DB mutation", async () => {
        const res = await askAdminCopilotAction({
            prompt: "Fais-moi un résumé du jour",
        });

        expect(res.error).toBeNull();
        expect(res.data?.reply).toContain("1 devis en attente");
        expect(res.data?.reply).toContain("1 message(s) contact non lu(s)");
        expect(
            res.data?.dataItems?.some((d) => d.href === "/admin/quotes")
        ).toBe(true);
        expect(res.data?.proposedAction).toBeNull();
        expect(prisma.vehicle.update).not.toHaveBeenCalled();
    });

    it("executes update_vehicle_stock with tolerant resolution after Zod validation", async () => {
        const res = await executeAdminCopilotAction({
            tool: "update_vehicle_stock",
            vehicleId: "bus-64-places",
            availableQuantity: 3,
            summary: "Passer le stock du Bus 64 places à 3",
        });

        expect(res.error).toBeNull();
        expect(res.data?.message).toContain("Qté: 03 disponibles");
        expect(prisma.vehicle.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: "v-1" },
                data: expect.objectContaining({ availableQuantity: 3 }),
            })
        );
    });

    it("resolves HBC-YYYY-HHMMSS-XXXXXX quote ref, persists amount BEFORE status email delegation", async () => {
        const callOrder: string[] = [];
        vi.mocked(prisma.quote.update).mockImplementationOnce((() => {
            callOrder.push("quote.update:amount");
            return Promise.resolve({ id: "q-1" });
        }) as never);
        updateQuoteStatusActionMock.mockImplementationOnce(async () => {
            callOrder.push("updateQuoteStatusAction");
            return {
                success: true,
                quote: { id: "q-1", status: "Validé" },
                emailDelivery: {
                    status: "sent",
                    forStatus: "VALIDATED",
                    recipient: "client@test.ci",
                    provider: "resend",
                    sentAt: new Date().toISOString(),
                },
            };
        });

        const res = await executeAdminCopilotAction({
            tool: "update_quote_status",
            quoteId: "HBC-2026-143025-4K8M2P",
            status: "VALIDATED",
            amount: "350 000 FCFA",
            summary: "Valider le devis HBC-2026-143025-4K8M2P à 350 000 FCFA",
        });

        expect(res.error).toBeNull();
        expect(res.data?.message).toContain("HBC-2026-143025-4K8M2P");
        expect(res.data?.message).toContain("Email client envoyé");
        expect(callOrder).toEqual([
            "quote.update:amount",
            "updateQuoteStatusAction",
        ]);
        expect(updateQuoteStatusActionMock).toHaveBeenCalledWith(
            "q-1",
            "Validé",
            undefined
        );
    });

    it("rejects update_quote_status to PENDING when mandatory reason is missing", async () => {
        const res = await executeAdminCopilotAction({
            tool: "update_quote_status",
            quoteId: "HBC-2026-143025-4K8M2P",
            status: "PENDING",
            summary: "Remettre le devis en attente",
        });

        expect(res.data).toBeNull();
        expect(res.error).toContain("motif précis");
        expect(updateQuoteStatusActionMock).not.toHaveBeenCalled();
    });

    it("executes mark_contacts_read, update_feedback_status and unban_rate_limit tools", async () => {
        const contactsRes = await executeAdminCopilotAction({
            tool: "mark_contacts_read",
            summary: "Marquer tous les messages non lus comme lus",
        });
        expect(contactsRes.error).toBeNull();
        expect(contactsRes.data?.message).toContain("2 message(s)");

        const feedbackRes = await executeAdminCopilotAction({
            tool: "update_feedback_status",
            feedbackId: "f-1",
            status: "RESOLVED",
            adminNotes: "Traité avec le client",
            summary: "Résoudre l'avis client f-1",
        });
        expect(feedbackRes.error).toBeNull();
        expect(feedbackRes.data?.message).toContain("RESOLVED");

        const unbanRes = await executeAdminCopilotAction({
            tool: "unban_rate_limit",
            scope: "auth-sign-in",
            identifier: "197.234.1.10",
            summary: "Débannir l'IP 197.234.1.10",
        });
        expect(unbanRes.error).toBeNull();
        expect(unbanRateLimitEntryMock).toHaveBeenCalledWith(
            "auth-sign-in",
            "197.234.1.10"
        );
    });
});
