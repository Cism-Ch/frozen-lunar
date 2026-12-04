import { describe, expect, it } from "vitest";
import {
    applyProfileContactsToFlow,
    formatQuoteSummary,
    getStepMessage,
    processFlowAnswer,
    startQuoteFlow,
} from "@/lib/support-agent/quote-flow";
import { buildCompliantSupportSystemPrompt } from "@/lib/support-agent/knowledge";
import { isOffTopicForRobot } from "@/lib/support-agent/mock-responses";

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

    it("documents staff & passenger transport in Support AI knowledge and accepts bus/navette queries in Robot mode (Sprint 60)", () => {
        const prompt = buildCompliantSupportSystemPrompt();
        expect(prompt).toContain("Bus 64 places Grand Tourisme");
        expect(prompt).toContain("Minibus Coaster 30 places");
        expect(prompt).toContain("/flotte");

        expect(
            isOffTopicForRobot(
                "Avez-vous un bus 64 places pour une navette d'entreprise ?"
            )
        ).toBe(false);
        expect(
            isOffTopicForRobot(
                "Je veux louer un minibus Coaster pour le transport de personnel"
            )
        ).toBe(false);
    });

    it("routes staff/passenger transport requests to the dedicated passenger branch in the guided quote flow", () => {
        let state = startQuoteFlow();
        state = processFlowAnswer(
            state,
            "Transport de personnel / Passagers"
        ).newState;
        expect(state.data.itemCategory).toBe("passenger");
        expect(state.categoryQuestions).toHaveLength(5);

        // Vérifie aussi la détection libre par mot-clé ("bus" / "coaster")
        const freeTextState = processFlowAnswer(
            startQuoteFlow(),
            "Navette bus 64 places pour équipe"
        ).newState;
        expect(freeTextState.data.itemCategory).toBe("passenger");

        state = processFlowAnswer(state, "Abidjan Plateau").newState;
        state = processFlowAnswer(state, "Yamoussoukro Centre").newState;
        state = processFlowAnswer(state, "demain").newState;
        state = applyProfileContactsToFlow(state, {
            fullName: "Direction RH CI",
            email: "rh@entreprise.ci",
            phone: "+225 07 11 22 33 44",
        });

        expect(getStepMessage(state)).toContain(
            "Détails de votre transport de passagers (1/5)"
        );

        state = processFlowAnswer(state, "31-64").newState;
        state = processFlowAnswer(state, "bus_64").newState;
        state = processFlowAnswer(state, "aller_retour").newState;
        state = processFlowAnswer(state, "1_jour").newState;
        state = processFlowAnswer(state, "standard").newState;

        const summary = formatQuoteSummary(state.data);
        expect(summary).toContain("Passagers : 31-64");
        expect(summary).toContain("Véhicule souhaité : bus_64");
        expect(summary).toContain("Type de trajet : aller_retour");
        expect(summary).toContain("Durée : 1_jour");
    });
});
