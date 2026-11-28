import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockCallOpenRouterChat } = vi.hoisted(() => ({
    mockCallOpenRouterChat: vi.fn(),
}));

vi.mock("@/lib/openrouter", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/lib/openrouter")>();
    return {
        ...actual,
        isOpenRouterAvailable: vi.fn(() => true),
        callOpenRouterChat: mockCallOpenRouterChat,
    };
});

vi.mock("@/lib/support-agent/tools", () => ({
    getCompanyInfoTool: vi.fn().mockResolvedValue({
        success: true,
        data: {
            companyName: "HBC Logistique",
            email: "contact@hbc-logistique.com",
            phone: "+225 07 00 00 00 00",
            address: "Abidjan, Côte d'Ivoire",
            hours: "Lun-Sam",
            currency: "FCFA",
        },
    }),
}));

import {
    generateSupportAiResponse,
    getGeminiCandidateModels,
    isModelCoolingDown,
    markModelCoolingDown,
    resetModelCooldownsForTest,
} from "@/lib/gemini";
import { buildCompliantSupportSystemPrompt } from "@/lib/support-agent/knowledge";

describe("Sprint 47: Support Chat Resilience & Adaptive Mediation", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        resetModelCooldownsForTest();
    });

    it("circuit-breaker skips cooling-down Gemini models and fails over immediately to OpenRouter NVIDIA", async () => {
        const candidates = getGeminiCandidateModels();
        for (const m of candidates) {
            markModelCoolingDown(m, 60_000);
            expect(isModelCoolingDown(m)).toBe(true);
        }

        mockCallOpenRouterChat.mockResolvedValue({
            success: true,
            data: {
                model: "nvidia/nemotron-3.5-lightning:free",
                content: JSON.stringify({
                    message:
                        "Je comprends parfaitement votre situation sur le chantier. Parlons-en ensemble pour trouver une solution rapide avec notre exploitation.",
                    category: "transport",
                    sentiment: "negative",
                    shouldEscalate: true,
                    suggestedAction: "contact_human",
                    tutorialId: null,
                }),
            },
        });

        const res = await generateSupportAiResponse(
            "Le chauffeur a eu un désaccord avec le chef de chantier à Vridi, comment on règle ça ?"
        );

        expect(res).not.toBeNull();
        expect(res?.source).toBe("openrouter");
        expect(res?.shouldEscalate).toBe(true);
        expect(res?.message).toContain("solution rapide");
        expect(mockCallOpenRouterChat).toHaveBeenCalledTimes(1);
    });

    it("includes adjacent-topic flexibility, conflict mediation, and polite off-topic reframing in system prompt", () => {
        const prompt = buildCompliantSupportSystemPrompt();
        expect(prompt).toContain("médiation de conflits");
        expect(prompt).toContain("Recadrage poli");
        expect(prompt).toContain("ne divague pas");
    });
});
