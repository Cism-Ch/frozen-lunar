"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { FeedbackLabel, FeedbackStatus } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guard";
import { checkRateLimit } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

const FEEDBACK_LABELS = [
    "COMPLIMENT",
    "SUGGESTION",
    "RECLAMATION",
    "CONFLIT_LIVRAISON",
    "BUG_TECHNIQUE",
    "TARIF_DEVIS",
    "AUTRE",
] as const;

const FEEDBACK_STATUSES = [
    "NEW",
    "IN_REVIEW",
    "RESOLVED",
    "ARCHIVED",
] as const;

export type FeedbackLabelValue = (typeof FEEDBACK_LABELS)[number];
export type FeedbackStatusValue = (typeof FEEDBACK_STATUSES)[number];

const submitFeedbackSchema = z.object({
    label: z.enum(FEEDBACK_LABELS).default("AUTRE"),
    tags: z
        .array(z.string().trim().min(1).max(32))
        .max(8)
        .default([]),
    sentiment: z.enum(["positive", "neutral", "negative"]).default("neutral"),
    summary: z.string().trim().min(5, "Résumé trop court").max(260),
    rawMessage: z.string().trim().min(3, "Message trop court").max(3000),
    contactInfo: z.string().trim().max(180).optional(),
    source: z.string().trim().max(40).optional(),
});

const updateFeedbackSchema = z.object({
    id: z.string().trim().min(1).max(100),
    status: z.enum(FEEDBACK_STATUSES),
    adminNotes: z.string().trim().max(2000).optional(),
});

export interface CustomerFeedbackDTO {
    id: string;
    label: FeedbackLabelValue;
    tags: string[];
    sentiment: "positive" | "neutral" | "negative";
    summary: string;
    rawMessage: string;
    contactInfo: string | null;
    source: string;
    status: FeedbackStatusValue;
    adminNotes: string | null;
    createdAt: string;
}

function normalizeTags(tags: string[]): string[] {
    const cleaned = tags
        .map((t) =>
            t
                .toLowerCase()
                .replace(/^#+/, "")
                .replace(/\s+/g, "-")
                .trim()
        )
        .filter((t) => t.length >= 2 && t.length <= 32);
    return Array.from(new Set(cleaned)).slice(0, 6);
}

/**
 * Enregistre un avis client confirmé depuis le chat support avec label et tags contextuels.
 */
export async function submitChatFeedbackAction(input: {
    label: FeedbackLabelValue;
    tags?: string[];
    sentiment?: "positive" | "neutral" | "negative";
    summary: string;
    rawMessage: string;
    contactInfo?: string;
    source?: string;
}): Promise<{
    data: { id: string; label: FeedbackLabelValue; tags: string[] } | null;
    error: string | null;
}> {
    try {
        const rl = await checkRateLimit({
            scope: "chat-feedback-submit",
            limit: 6,
            windowSeconds: 600,
            dailyLimit: 15,
        });
        if (!rl.allowed) {
            return {
                data: null,
                error:
                    rl.message ||
                    "Trop d'avis envoyés récemment. Veuillez patienter quelques minutes.",
            };
        }

        const parsed = submitFeedbackSchema.safeParse(input);
        if (!parsed.success) {
            return {
                data: null,
                error:
                    parsed.error.issues[0]?.message ||
                    "Impossible d'enregistrer votre avis.",
            };
        }

        const v = parsed.data;
        const normalizedTags = normalizeTags(v.tags);

        const created = await prisma.customerFeedback.create({
            data: {
                label: v.label as FeedbackLabel,
                tags: normalizedTags,
                sentiment: v.sentiment,
                summary: v.summary,
                rawMessage: v.rawMessage,
                contactInfo: v.contactInfo || null,
                source: v.source || "support_chat",
                status: FeedbackStatus.NEW,
            },
        });

        revalidatePath("/admin/feedback");

        return {
            data: {
                id: created.id,
                label: created.label as FeedbackLabelValue,
                tags: created.tags,
            },
            error: null,
        };
    } catch (error: unknown) {
        logger.error("submitChatFeedbackAction error", error);
        return {
            data: null,
            error: "Une erreur est survenue lors de la transmission de votre avis.",
        };
    }
}

/**
 * Récupère tous les avis clients pour la console admin (`/admin/feedback`).
 */
export async function getAdminFeedbacksAction(): Promise<{
    data: CustomerFeedbackDTO[] | null;
    error: string | null;
}> {
    try {
        await requireAdmin();

        const rows = await prisma.customerFeedback.findMany({
            orderBy: { createdAt: "desc" },
            take: 250,
        });

        return {
            data: rows.map((r) => ({
                id: r.id,
                label: r.label as FeedbackLabelValue,
                tags: r.tags ?? [],
                sentiment:
                    r.sentiment === "positive" || r.sentiment === "negative"
                        ? r.sentiment
                        : "neutral",
                summary: r.summary,
                rawMessage: r.rawMessage,
                contactInfo: r.contactInfo,
                source: r.source,
                status: r.status as FeedbackStatusValue,
                adminNotes: r.adminNotes,
                createdAt: r.createdAt.toISOString(),
            })),
            error: null,
        };
    } catch (error: unknown) {
        logger.error("getAdminFeedbacksAction error", error);
        return {
            data: null,
            error: "Impossible de charger les avis clients.",
        };
    }
}

/**
 * Met à jour le statut et les notes internes d'un avis client (Admin uniquement).
 */
export async function updateFeedbackStatusAction(input: {
    id: string;
    status: FeedbackStatusValue;
    adminNotes?: string;
}): Promise<{ data: { updated: boolean } | null; error: string | null }> {
    try {
        await requireAdmin();
        const parsed = updateFeedbackSchema.safeParse(input);
        if (!parsed.success) {
            return {
                data: null,
                error:
                    parsed.error.issues[0]?.message ||
                    "Paramètres de mise à jour invalides.",
            };
        }

        await prisma.customerFeedback.update({
            where: { id: parsed.data.id },
            data: {
                status: parsed.data.status as FeedbackStatus,
                ...(parsed.data.adminNotes !== undefined
                    ? { adminNotes: parsed.data.adminNotes || null }
                    : {}),
            },
        });

        revalidatePath("/admin/feedback");
        return { data: { updated: true }, error: null };
    } catch (error: unknown) {
        logger.error("updateFeedbackStatusAction error", error);
        return {
            data: null,
            error: "Impossible de mettre à jour cet avis.",
        };
    }
}

/**
 * Supprime un avis client (Admin uniquement).
 */
export async function deleteFeedbackAction(
    id: string
): Promise<{ data: { deleted: boolean } | null; error: string | null }> {
    try {
        await requireAdmin();
        const cleanId = id.trim();
        if (!cleanId || cleanId.length > 100) {
            return { data: null, error: "Identifiant d'avis invalide." };
        }

        await prisma.customerFeedback.delete({ where: { id: cleanId } });
        revalidatePath("/admin/feedback");
        return { data: { deleted: true }, error: null };
    } catch (error: unknown) {
        logger.error("deleteFeedbackAction error", error);
        return { data: null, error: "Impossible de supprimer cet avis." };
    }
}
