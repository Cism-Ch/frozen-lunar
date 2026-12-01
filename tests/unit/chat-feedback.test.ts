import { beforeEach, describe, expect, it, vi } from "vitest";
import { FeedbackLabel, FeedbackStatus } from "@/generated/prisma/client";

const {
    mockCheckRateLimit,
    mockRequireAdmin,
    mockCreate,
    mockUpdate,
    mockRevalidatePath,
} = vi.hoisted(() => ({
    mockCheckRateLimit: vi.fn(),
    mockRequireAdmin: vi.fn(),
    mockCreate: vi.fn(),
    mockUpdate: vi.fn(),
    mockRevalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({
    revalidatePath: mockRevalidatePath,
}));

vi.mock("@/lib/rate-limit", () => ({
    checkRateLimit: mockCheckRateLimit,
}));

vi.mock("@/lib/auth-guard", () => ({
    requireAdmin: mockRequireAdmin,
}));

vi.mock("@/lib/prisma", () => {
    const prismaMock = {
        customerFeedback: {
            create: mockCreate,
            update: mockUpdate,
        },
    };
    return { default: prismaMock, prisma: prismaMock };
});

import {
    submitChatFeedbackAction,
    updateFeedbackStatusAction,
} from "@/app/actions/feedback-actions";

describe("Sprint 48: Conversational Customer Feedback Capture", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockCheckRateLimit.mockResolvedValue({ allowed: true });
    });

    it("persists confirmed chat feedback with normalized contextual tags and label", async () => {
        mockCreate.mockResolvedValue({
            id: "fb-1",
            label: FeedbackLabel.SUGGESTION,
            tags: ["mobile", "suivi-gps"],
        });

        const res = await submitChatFeedbackAction({
            label: "SUGGESTION",
            tags: ["#Mobile", "Suivi GPS", "mobile"],
            sentiment: "positive",
            summary: "Le client suggère un suivi GPS direct sur mobile.",
            rawMessage:
                "Votre service est top, ce serait encore mieux d'avoir le GPS en direct sur mobile !",
        });

        expect(res.error).toBeNull();
        expect(res.data).toEqual({
            id: "fb-1",
            label: "SUGGESTION",
            tags: ["mobile", "suivi-gps"],
        });
        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/feedback");
    });

    it("allows admins to update feedback review status", async () => {
        mockRequireAdmin.mockResolvedValue({ id: "admin-1", role: "admin" });
        mockUpdate.mockResolvedValue({
            id: "fb-1",
            status: FeedbackStatus.RESOLVED,
        });

        const res = await updateFeedbackStatusAction({
            id: "fb-1",
            status: "RESOLVED",
            adminNotes: "Pris en compte pour la roadmap Q2.",
        });

        expect(res.error).toBeNull();
        expect(res.data?.updated).toBe(true);
    });
});
