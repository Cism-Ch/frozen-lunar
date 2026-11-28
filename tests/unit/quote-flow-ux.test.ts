import { describe, expect, it } from "vitest";
import {
    applyProfileContactsToFlow,
    formatQuoteSummary,
    getStepMessage,
    processFlowAnswer,
    startQuoteFlow,
} from "@/lib/support-agent/quote-flow";

const EMOJI_REGEX =
    /[\p{Emoji_Presentation}\p{Extended_Pictographic}]/u;

describe("Sprint 49: Guided Quote Flow UX (Zero Emoji/Stars & Profile Autofill)", () => {
    it("contains zero raw emojis and zero literal markdown stars across step messages and summary", () => {
        let state = startQuoteFlow();
        const steps = [
            "Matériaux de construction",
            "Port Autonome d'Abidjan, Vridi",
            "Zone Industrielle de Yopougon",
            "demain",
            "Jean Kouassi",
            "jean@chantier.ci",
            "+225 07 01 02 03 04",
        ];

        for (const answer of steps) {
            const msg = getStepMessage(state);
            expect(msg).not.toMatch(EMOJI_REGEX);
            expect(msg).not.toContain("*");
            const next = processFlowAnswer(state, answer);
            expect(next.error).toBeUndefined();
            state = next.newState;
        }

        const summary = formatQuoteSummary(state.data);
        expect(summary).not.toMatch(EMOJI_REGEX);
        expect(summary).not.toContain("*");
        expect(summary).toContain("Port Autonome d'Abidjan, Vridi");
        expect(summary).toContain("Jean Kouassi");
    });

    it("applies signed-in client profile contacts in one click and skips to technical questions", () => {
        let state = startQuoteFlow();
        state = processFlowAnswer(state, "Container").newState;
        state = processFlowAnswer(state, "Port Autonome d'Abidjan").newState;
        state = processFlowAnswer(state, "San-Pédro Centre").newState;
        state = processFlowAnswer(state, "demain").newState;
        expect(state.currentStep).toBe("contact_name");

        const autofilled = applyProfileContactsToFlow(state, {
            fullName: "Société Ivoirienne BTP",
            email: "ops@sibtp.ci",
            phone: "+225 07 09 08 07 06",
        });

        expect(autofilled.currentStep).toBe("category_questions");
        expect(autofilled.data.fullName).toBe("Société Ivoirienne BTP");
        expect(autofilled.data.email).toBe("ops@sibtp.ci");
        expect(autofilled.data.phone).toBe("+225 07 09 08 07 06");
    });
});
