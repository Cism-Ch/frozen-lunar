import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("next/cache", () => ({
    revalidatePath: vi.fn(),
}));

const { requireQuoteOwnershipOrAdminMock, generateSupportAiResponseMock } =
    vi.hoisted(() => ({
        requireQuoteOwnershipOrAdminMock: vi.fn(),
        generateSupportAiResponseMock: vi.fn(),
    }));

vi.mock("@/lib/auth-guard", () => ({
    requireAdmin: vi.fn(),
    requireQuoteOwnershipOrAdmin: requireQuoteOwnershipOrAdminMock,
}));

vi.mock("@/lib/gemini", () => ({
    generateSupportAiResponse: generateSupportAiResponseMock,
}));

const mockMessagesCreate = vi.fn();
const mockThreadUpdate = vi.fn();
const mockThreadFindUnique = vi.fn();
const mockQuoteFindUnique = vi.fn();
const mockTransaction = vi.fn();

vi.mock("@/lib/prisma", () => ({
    default: {
        quote: {
            findUnique: (...args: unknown[]) => mockQuoteFindUnique(...args),
        },
        supportThread: {
            findUnique: (...args: unknown[]) => mockThreadFindUnique(...args),
            create: vi.fn(),
            update: (...args: unknown[]) => mockThreadUpdate(...args),
        },
        supportMessage: {
            create: (...args: unknown[]) => mockMessagesCreate(...args),
        },
        $transaction: (...args: unknown[]) => mockTransaction(...args),
    },
}));

import { sendThreadMessageAction } from "@/app/actions/thread-actions";

describe("OrderChat Role Separation & Anti-Spoofing (Sprint 59)", () => {
    const sampleQuote = {
        id: "cuid-quote-123456",
        trackingCode: "HBC-2026-143025-4K8M2P",
        clientName: "Jean Kouamé",
        email: "jean@entreprise.ci",
        userId: "user-client-1",
        status: "PENDING",
        amount: "350 000 FCFA",
        pickupLocation: "Abidjan Port",
        dropoffLocation: "Yamoussoukro",
        itemType: "Conteneur 40 pieds",
    };

    const sampleThread = {
        id: "thread-1",
        quoteId: sampleQuote.id,
        status: "AI_ACTIVE",
        assignedTo: null,
        messages: [
            {
                id: "m-1",
                threadId: "thread-1",
                senderRole: "CLIENT",
                senderName: "Jean Kouamé",
                content: "Test",
                createdAt: new Date("2026-12-04T10:00:00Z"),
            },
        ],
    };

    beforeEach(() => {
        vi.clearAllMocks();
        mockQuoteFindUnique.mockResolvedValue(sampleQuote);
        mockThreadFindUnique.mockResolvedValue(sampleThread);
        mockMessagesCreate.mockResolvedValue({ id: "m-new" });
        mockThreadUpdate.mockResolvedValue(sampleThread);
        mockTransaction.mockImplementation(async (ops: Promise<unknown>[]) =>
            Promise.all(ops)
        );
        generateSupportAiResponseMock.mockResolvedValue({
            message: "Votre dossier est en cours de traitement.",
            source: "openrouter",
        });
    });

    it("strictly forces non-admin callers to CLIENT even if they pass asRole: 'admin' (anti-spoofing)", async () => {
        requireQuoteOwnershipOrAdminMock.mockResolvedValue({
            user: {
                id: "user-client-1",
                name: "Jean Kouamé",
                email: "jean@entreprise.ci",
                role: "user",
            },
            isAdmin: false,
        });

        const res = await sendThreadMessageAction({
            quoteId: sampleQuote.id,
            content: "Quel est l'avancement ?",
            asRole: "admin",
        });

        expect(res.error).toBeNull();
        expect(mockTransaction).not.toHaveBeenCalled();
        expect(mockMessagesCreate).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({
                data: expect.objectContaining({
                    senderRole: "CLIENT",
                    senderName: "Jean Kouamé",
                }),
            })
        );
        // L'assistant répond sous le nom propre "Assistant HBC" (jamais "Nemotron")
        expect(mockMessagesCreate).toHaveBeenNthCalledWith(
            2,
            expect.objectContaining({
                data: expect.objectContaining({
                    senderRole: "AI",
                    senderName: "Assistant HBC",
                }),
            })
        );
        // Le prompt IA utilise le trackingCode métier HBC-... et non un slice d'ID
        expect(generateSupportAiResponseMock).toHaveBeenCalledWith(
            expect.stringContaining("HBC-2026-143025-4K8M2P")
        );
    });

    it("allows an authenticated admin on /espace-client (asRole: 'client') to post as CLIENT without triggering HUMAN_TAKEOVER", async () => {
        requireQuoteOwnershipOrAdminMock.mockResolvedValue({
            user: {
                id: "admin-1",
                name: "Admin HBC",
                email: "admin@hbclogistique.ci",
                role: "admin",
            },
            isAdmin: true,
        });

        const res = await sendThreadMessageAction({
            quoteId: sampleQuote.id,
            content: "Bonjour, pouvez-vous confirmer le tarif ?",
            asRole: "client",
        });

        expect(res.error).toBeNull();
        expect(mockTransaction).not.toHaveBeenCalled();
        expect(mockMessagesCreate).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({
                data: expect.objectContaining({
                    senderRole: "CLIENT",
                }),
            })
        );
    });

    it("switches thread to HUMAN_TAKEOVER when an authenticated admin posts with asRole: 'admin'", async () => {
        requireQuoteOwnershipOrAdminMock.mockResolvedValue({
            user: {
                id: "admin-1",
                name: "Admin HBC",
                email: "admin@hbclogistique.ci",
                role: "admin",
            },
            isAdmin: true,
        });

        const res = await sendThreadMessageAction({
            quoteId: sampleQuote.id,
            content: "Bonjour, je prends en charge votre dossier.",
            asRole: "admin",
        });

        expect(res.error).toBeNull();
        expect(mockTransaction).toHaveBeenCalledTimes(1);
        expect(mockMessagesCreate).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    senderRole: "ADMIN",
                }),
            })
        );
        expect(mockThreadUpdate).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    status: "HUMAN_TAKEOVER",
                }),
            })
        );
    });

    it("escalates to HUMAN_TAKEOVER cleanly when client clicks 'Parler à un conseiller humain'", async () => {
        requireQuoteOwnershipOrAdminMock.mockResolvedValue({
            user: {
                id: "user-client-1",
                name: "Jean Kouamé",
                email: "jean@entreprise.ci",
                role: "user",
            },
            isAdmin: false,
        });

        const res = await sendThreadMessageAction({
            quoteId: sampleQuote.id,
            content:
                "Bonjour, je souhaite parler à un conseiller humain pour mon dossier.",
            asRole: "client",
        });

        expect(res.error).toBeNull();
        expect(mockTransaction).toHaveBeenCalledTimes(1);
        expect(mockThreadUpdate).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    status: "HUMAN_TAKEOVER",
                }),
            })
        );
        expect(mockMessagesCreate).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    senderRole: "AI",
                    senderName: "Assistant HBC",
                }),
            })
        );
    });
});
