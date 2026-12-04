"use server";

import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { z } from "zod";
import {
    QuoteStatus,
    QuoteSource,
    Prisma,
    Quote,
    QuoteHistory,
} from "@/generated/prisma/client";
import { handleError } from "@/lib/error-handler";
import { emailQueue, pdfQueue } from "@/lib/qstash";
import { getOptionalUser, requireAdmin } from "@/lib/auth-guard";
import { checkRateLimit } from "@/lib/rate-limit";
import {
    formatQuoteReference,
    generateTrackingCode,
} from "@/lib/tracking-code";
import { safeFormatDate } from "@/lib/date-utils";
import { logger } from "@/lib/logger";
import {
    EMAIL_SENDER,
    isAnyEmailProviderConfigured,
    sendTransactionalEmail,
} from "@/lib/email";
import { COMPANY_CONFIG } from "@/lib/company-config";
import { QuoteStatusUpdateEmail } from "@/components/emails/QuoteStatusUpdateEmail";
import type { QuoteStatusEmailDelivery } from "@/lib/quote-storage";

type QuoteWithHistory = Quote & {
    history: QuoteHistory[];
    vehicle?: {
        id: string;
        name: string;
        category: string;
        dailyRateFcfa: number | null;
        capacityLabel: string;
    } | null;
};

/**
 * Server Actions for Quote Management
 * Handles all quote CRUD operations and integrates with Prisma database
 */

// ============================================
// VALIDATION SCHEMAS
// ============================================

const quoteIdSchema = z.string().min(1, "L'identifiant du devis est requis");

const quoteFiltersSchema = z
    .object({
        status: z.string().optional(),
        search: z.string().optional(),
    })
    .optional();

const updateQuoteStatusSchema = z.object({
    id: quoteIdSchema,
    status: z.string().min(1, "Le statut est requis"),
    reason: z
        .string()
        .trim()
        .max(500, "Le motif ne doit pas dépasser 500 caractères")
        .optional(),
});

const resendStatusEmailSchema = z.object({
    id: quoteIdSchema,
    customNote: z
        .string()
        .trim()
        .max(500, "La précision ne doit pas dépasser 500 caractères")
        .optional(),
});

const updateQuoteDetailsSchema = z.object({
    amount: z.string().optional(),
    userNotes: z.string().optional(),
    supplementaryInfo: z.record(z.string(), z.unknown()).optional(),
});

const addQuoteNoteSchema = z.object({
    id: quoteIdSchema,
    note: z
        .string()
        .min(1, "La note ne peut pas être vide")
        .max(2000, "La note ne peut pas dépasser 2000 caractères"),
});

const supplementaryInfoSchema = z.object({
    category: z
        .enum([
            "materials",
            "container",
            "machinery",
            "structure",
            "passenger",
            "other",
        ])
        .optional(),
    // Materials
    materialType: z.string().optional(),
    weight: z.string().optional(),
    packaging: z.string().optional(),
    hazardous: z.boolean().optional(),
    stackable: z.boolean().optional(),
    // Container
    containerSize: z.string().optional(),
    containerType: z.string().optional(),
    loadingType: z.string().optional(),
    isEmpty: z.boolean().optional(),
    // Machine
    machineType: z.string().optional(),
    dimensions: z.string().optional(),
    requiresCrane: z.boolean().optional(),
    // Structure
    structureType: z.string().optional(),
    length: z.string().optional(),
    // Passenger & Staff Transport
    passengerCount: z.string().max(120).optional(),
    passengerVehiclePreference: z.string().max(120).optional(),
    tripType: z.string().max(120).optional(),
    serviceDuration: z.string().max(120).optional(),
    // Common
    specialRequirements: z.string().optional(),
    accessInfo: z.string().optional(),
    urgency: z.enum(["standard", "urgent", "very_urgent"]).optional(),
    attachments: z.array(z.string().max(500)).max(10).optional(),
});

const createQuoteSchema = z.object({
    clientName: z.string().min(2, "Le nom du client est requis"),
    email: z.string().email("Email invalide"),
    phone: z.string().min(10, "Téléphone requis"),
    itemType: z.string().min(2, "Type d'objet requis"),
    pickupLocation: z.string().min(5, "Adresse de départ requise"),
    dropoffLocation: z.string().min(5, "Adresse d'arrivée requise"),
    transportDate: z.union([z.string(), z.date()]),
    userNotes: z.string().optional(),
    source: z.enum(["form", "chat"]).default("form"),
    vehicleId: z.string().min(1).optional(),
    vehicleQuantity: z.number().int().min(1).max(50).optional().default(1),
    supplementaryInfo: supplementaryInfoSchema.optional(),
});

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Convert frontend status to Prisma enum
 */
function statusToEnum(status: string): QuoteStatus {
    switch (status) {
        case "En attente":
            return QuoteStatus.PENDING;
        case "Validé":
            return QuoteStatus.VALIDATED;
        case "Refusé":
            return QuoteStatus.REJECTED;
        case "Annulé":
            return QuoteStatus.CANCELLED;
        default:
            return QuoteStatus.PENDING;
    }
}

/**
 * Convert Prisma enum to frontend status
 */
function enumToStatus(status: QuoteStatus): string {
    switch (status) {
        case QuoteStatus.PENDING:
            return "En attente";
        case QuoteStatus.VALIDATED:
            return "Validé";
        case QuoteStatus.REJECTED:
            return "Refusé";
        case QuoteStatus.CANCELLED:
            return "Annulé";
        default:
            return "En attente";
    }
}

/**
 * Convert source string to Prisma enum
 */
function sourceToEnum(source: string): QuoteSource {
    return source.toUpperCase() === "CHAT"
        ? QuoteSource.CHAT
        : QuoteSource.FORM;
}

/**
 * Convert Prisma enum to frontend source
 */
function enumToSource(source: QuoteSource): string {
    return source === QuoteSource.CHAT ? "chat" : "form";
}

// ============================================
// SERVER ACTIONS
// ============================================

/**
 * Create a new quote
 */
export async function createQuoteAction(
    data: z.input<typeof createQuoteSchema>
) {
    try {
        const rl = await checkRateLimit({
            scope: "create-quote",
            limit: 6,
            windowSeconds: 600,
            dailyLimit: 20,
        });
        if (!rl.allowed) {
            return {
                success: false,
                error:
                    rl.message ||
                    "Trop de demandes de devis récentes. Veuillez patienter quelques minutes.",
            };
        }

        const validated = createQuoteSchema.parse(data);

        // Convert transportDate to Date if it's a string
        const transportDate =
            typeof validated.transportDate === "string"
                ? new Date(validated.transportDate)
                : validated.transportDate;

        // Validation atomique de la disponibilité du véhicule si sélectionné
        let validatedVehicleId: string | null = null;
        const requestedVehicleQty = validated.vehicleQuantity ?? 1;

        if (validated.vehicleId) {
            const vehicle = await prisma.vehicle.findUnique({
                where: { id: validated.vehicleId },
            });

            if (!vehicle || !vehicle.isActive) {
                return {
                    success: false,
                    error: "Le véhicule sélectionné n'est plus disponible dans notre catalogue.",
                };
            }

            if (vehicle.availableQuantity < requestedVehicleQty) {
                return {
                    success: false,
                    error: `Stock insuffisant pour ${vehicle.name} (${vehicle.availableQuantity} disponible(s)).`,
                };
            }

            validatedVehicleId = vehicle.id;
        }

        const currentUser = await getOptionalUser();
        const trackingCode = generateTrackingCode();

        // Create the quote in database
        const quote = await prisma.quote.create({
            data: {
                trackingCode,
                clientName: validated.clientName,
                email: validated.email,
                phone: validated.phone,
                itemType: validated.itemType,
                pickupLocation: validated.pickupLocation,
                dropoffLocation: validated.dropoffLocation,
                transportDate: transportDate,
                userNotes: validated.userNotes || null,
                source: sourceToEnum(validated.source),
                userId: currentUser?.id ?? null,
                vehicleId: validatedVehicleId,
                vehicleQuantity: validatedVehicleId ? requestedVehicleQty : 1,
                supplementaryInfo: validated.supplementaryInfo
                    ? (validated.supplementaryInfo as Prisma.InputJsonValue)
                    : Prisma.JsonNull,
            },
            include: {
                history: true,
            },
        });

        // Create history entry
        const sourceLabel =
            validated.source === "chat"
                ? "l'assistant virtuel"
                : "le formulaire web";
        await prisma.quoteHistory.create({
            data: {
                quoteId: quote.id,
                action: "Création",
                description: `Devis créé via ${sourceLabel}`,
                user: "Système",
            },
        });

        // Déclencher les tâches asynchrones via Upstash QStash (Non-bloquant)
        const formattedRef = formatQuoteReference(quote);
        const formattedTransportDeadline = safeFormatDate(
            quote.transportDate,
            "dd/MM/yyyy 'à' HH:mm"
        );
        const formattedCreatedAt = safeFormatDate(
            quote.date,
            "dd/MM/yyyy 'à' HH:mm:ss"
        );

        try {
            const payload = {
                clientName: quote.clientName,
                email: quote.email,
                phone: quote.phone,
                pickup: quote.pickupLocation,
                dropoff: quote.dropoffLocation,
                itemType: quote.itemType,
                date: formattedTransportDeadline,
                createdAt: formattedCreatedAt,
                quoteId: formattedRef,
            };

            // Respecte le paramètre admin `notifyNewQuoteEmail` (actif par défaut si absent)
            const notifPrefs = await prisma.systemSettings
                ?.findUnique({
                    where: { id: "default" },
                    select: { notifyNewQuoteEmail: true },
                })
                .catch(() => null);

            if (notifPrefs?.notifyNewQuoteEmail !== false) {
                await emailQueue.enqueue({
                    type: "admin_notification",
                    ...payload,
                });
            }

            await emailQueue.enqueue({
                type: "client_confirmation",
                ...payload,
            });

            await pdfQueue.enqueue({
                id: formattedRef,
                clientName: quote.clientName,
                date: formattedCreatedAt,
            });
        } catch (enqueueError: unknown) {
            logger.warn("⚠️ Warning: QStash enqueue non-blocking error", {
                error:
                    enqueueError instanceof Error
                        ? enqueueError.message
                        : String(enqueueError),
            });
        }

        revalidatePath("/admin/quotes");
        revalidatePath("/admin/dashboard");

        return {
            success: true,
            quote: {
                id: quote.id,
                trackingCode: formatQuoteReference(quote),
                date: quote.date.toISOString(),
                client: quote.clientName,
                email: quote.email,
                phone: quote.phone,
                type: quote.itemType,
                pickup: quote.pickupLocation,
                dropoff: quote.dropoffLocation,
                transportDate: quote.transportDate.toISOString(),
                status: enumToStatus(quote.status),
                amount: quote.amount,
                userNotes: quote.userNotes || undefined,
                source: enumToSource(quote.source),
                supplementaryInfo: quote.supplementaryInfo
                    ? (quote.supplementaryInfo as Record<string, unknown>)
                    : undefined,
            },
        };
    } catch (error: unknown) {
        logger.error("Create Quote Error", error);
        if (error instanceof z.ZodError) {
            const firstError = error.issues[0];
            return { success: false, error: firstError.message };
        }
        const errorResponse = handleError(error);
        return { success: false, error: errorResponse.message };
    }
}

/**
 * Get all quotes with optional filters
 * Nécessite les privilèges administrateur
 */
export async function getQuotesAction(filters?: {
    status?: string;
    search?: string;
}) {
    try {
        await requireAdmin();
        const validatedFilters = quoteFiltersSchema.parse(filters);

        const where: Prisma.QuoteWhereInput = {};

        if (validatedFilters?.status && validatedFilters.status !== "all") {
            where.status = statusToEnum(validatedFilters.status);
        }

        if (validatedFilters?.search) {
            where.OR = [
                {
                    clientName: {
                        contains: validatedFilters.search,
                        mode: "insensitive",
                    },
                },
                {
                    email: {
                        contains: validatedFilters.search,
                        mode: "insensitive",
                    },
                },
                {
                    id: {
                        contains: validatedFilters.search,
                        mode: "insensitive",
                    },
                },
                {
                    trackingCode: {
                        contains: validatedFilters.search,
                        mode: "insensitive",
                    },
                },
            ];
        }

        const quotes = await prisma.quote.findMany({
            where,
            take: 250,
            include: {
                history: {
                    orderBy: { timestamp: "desc" },
                    take: 6,
                },
                vehicle: {
                    select: {
                        id: true,
                        name: true,
                        category: true,
                        dailyRateFcfa: true,
                        capacityLabel: true,
                    },
                },
            },
            orderBy: { date: "desc" },
        });

        return {
            success: true,
            quotes: quotes.map((quote: QuoteWithHistory) => ({
                id: quote.id,
                trackingCode: formatQuoteReference(quote),
                date: quote.date.toISOString(),
                client: quote.clientName,
                email: quote.email,
                phone: quote.phone,
                type: quote.itemType,
                pickup: quote.pickupLocation,
                dropoff: quote.dropoffLocation,
                transportDate: quote.transportDate.toISOString(),
                status: enumToStatus(quote.status),
                amount: quote.amount,
                userNotes: quote.userNotes || undefined,
                cancellationReason: quote.cancellationReason || undefined,
                cancelledAt: quote.cancelledAt
                    ? quote.cancelledAt.toISOString()
                    : undefined,
                vehicleId: quote.vehicleId || undefined,
                vehicleQuantity: quote.vehicleQuantity,
                vehicle: quote.vehicle
                    ? {
                          id: quote.vehicle.id,
                          name: quote.vehicle.name,
                          category: String(quote.vehicle.category),
                          dailyRateFcfa: quote.vehicle.dailyRateFcfa,
                          capacityLabel: quote.vehicle.capacityLabel,
                      }
                    : undefined,
                source: enumToSource(quote.source),
                supplementaryInfo: quote.supplementaryInfo
                    ? (quote.supplementaryInfo as Record<string, unknown>)
                    : undefined,
                history: quote.history.map((h: QuoteHistory) => ({
                    id: h.id,
                    action: h.action,
                    description: h.description || undefined,
                    timestamp: h.timestamp.toISOString(),
                    user: h.user,
                })),
            })),
        };
    } catch (error: unknown) {
        logger.error("Get Quotes Error", error);
        if (error instanceof z.ZodError) {
            return {
                success: false,
                error: error.issues[0].message,
                quotes: [],
            };
        }
        const errorResponse = handleError(error);
        return {
            success: false,
            error: errorResponse.message,
            quotes: [],
        };
    }
}

/**
 * Get a single quote by ID
 * Nécessite les privilèges administrateur
 */
export async function getQuoteByIdAction(id: string) {
    try {
        await requireAdmin();
        const validId = quoteIdSchema.parse(id);

        const quote = await prisma.quote.findUnique({
            where: { id: validId },
            include: {
                history: {
                    orderBy: { timestamp: "desc" },
                },
                vehicle: {
                    select: {
                        id: true,
                        name: true,
                        category: true,
                        dailyRateFcfa: true,
                        capacityLabel: true,
                    },
                },
            },
        });

        if (!quote) {
            return { success: false, error: "Devis introuvable" };
        }

        return {
            success: true,
            quote: {
                id: quote.id,
                trackingCode: formatQuoteReference(quote),
                date: quote.date.toISOString(),
                client: quote.clientName,
                email: quote.email,
                phone: quote.phone,
                type: quote.itemType,
                pickup: quote.pickupLocation,
                dropoff: quote.dropoffLocation,
                transportDate: quote.transportDate.toISOString(),
                status: enumToStatus(quote.status),
                amount: quote.amount,
                userNotes: quote.userNotes || undefined,
                cancellationReason: quote.cancellationReason || undefined,
                cancelledAt: quote.cancelledAt
                    ? quote.cancelledAt.toISOString()
                    : undefined,
                vehicleId: quote.vehicleId || undefined,
                vehicleQuantity: quote.vehicleQuantity,
                vehicle: quote.vehicle
                    ? {
                          id: quote.vehicle.id,
                          name: quote.vehicle.name,
                          category: String(quote.vehicle.category),
                          dailyRateFcfa: quote.vehicle.dailyRateFcfa,
                          capacityLabel: quote.vehicle.capacityLabel,
                      }
                    : undefined,
                source: enumToSource(quote.source),
                supplementaryInfo: quote.supplementaryInfo
                    ? (quote.supplementaryInfo as Record<string, unknown>)
                    : undefined,
                history: quote.history.map((h: QuoteHistory) => ({
                    id: h.id,
                    action: h.action,
                    description: h.description || undefined,
                    timestamp: h.timestamp.toISOString(),
                    user: h.user,
                })),
            },
        };
    } catch (error: unknown) {
        logger.error("Get Quote By ID Error", error);
        if (error instanceof z.ZodError) {
            return {
                success: false,
                error: error.issues[0].message,
            };
        }
        const errorResponse = handleError(error);
        return {
            success: false,
            error: errorResponse.message,
        };
    }
}

/**
 * Update quote status
 * Nécessite les privilèges administrateur
 */
/**
 * Envoie l'email client invariant (QuoteStatusUpdateEmail) et retourne son statut réel de livraison.
 */
async function dispatchQuoteStatusEmail(
    quote: {
        id: string;
        trackingCode: string | null;
        clientName: string;
        email: string;
        amount: string | null;
        pickupLocation: string;
        dropoffLocation: string;
        supplementaryInfo: Prisma.JsonValue;
    },
    targetStatus: "VALIDATED" | "REJECTED" | "PENDING",
    reason?: string
): Promise<QuoteStatusEmailDelivery> {
    const sentAt = new Date().toISOString();
    const quoteRef = formatQuoteReference({
        id: quote.id,
        trackingCode: quote.trackingCode,
    });
    const cleanReason = reason?.trim() || undefined;

    let delivery: QuoteStatusEmailDelivery;

    if (!isAnyEmailProviderConfigured()) {
        delivery = {
            status: "failed",
            forStatus: targetStatus,
            recipient: quote.email,
            provider: "none",
            sentAt,
            reason: cleanReason,
            error: "Aucun fournisseur email configuré (Resend ou Gmail SMTP).",
        };
    } else {
        const subject =
            targetStatus === "VALIDATED"
                ? `Devis ${quoteRef} validé — ${COMPANY_CONFIG.shortName}`
                : targetStatus === "PENDING"
                  ? `Devis ${quoteRef} remis en attente — ${COMPANY_CONFIG.shortName}`
                  : `Mise à jour de votre devis ${quoteRef} — ${COMPANY_CONFIG.shortName}`;

        try {
            const res = await sendTransactionalEmail({
                from: EMAIL_SENDER,
                to: [quote.email],
                subject,
                react: QuoteStatusUpdateEmail({
                    clientName: quote.clientName,
                    quoteId: quoteRef,
                    status: targetStatus,
                    amount: quote.amount || undefined,
                    pickup: quote.pickupLocation,
                    dropoff: quote.dropoffLocation,
                    note: cleanReason,
                }),
            });

            if (res.error) {
                delivery = {
                    status: "failed",
                    forStatus: targetStatus,
                    recipient: quote.email,
                    provider: res.provider,
                    sentAt,
                    reason: cleanReason,
                    error: res.error.message,
                };
            } else {
                delivery = {
                    status: "sent",
                    forStatus: targetStatus,
                    recipient: quote.email,
                    provider: res.provider,
                    sentAt,
                    reason: cleanReason,
                };
            }
        } catch (err: unknown) {
            delivery = {
                status: "failed",
                forStatus: targetStatus,
                recipient: quote.email,
                provider: "none",
                sentAt,
                reason: cleanReason,
                error:
                    err instanceof Error
                        ? err.message
                        : "Erreur lors de l'envoi de l'email client.",
            };
        }
    }

    // Fusion sécurisée dans supplementaryInfo (préserve pricingBreakdown, partnerAssignment, attachments...)
    const existingInfo =
        quote.supplementaryInfo &&
        typeof quote.supplementaryInfo === "object" &&
        !Array.isArray(quote.supplementaryInfo)
            ? (quote.supplementaryInfo as Record<string, unknown>)
            : { category: "other" };

    await prisma.quote.update({
        where: { id: quote.id },
        data: {
            supplementaryInfo: {
                ...existingInfo,
                statusEmailDelivery: delivery,
            } as unknown as Prisma.InputJsonValue,
        },
    });

    return delivery;
}

/**
 * Update quote status & automatically send invariant React Email notification to the client.
 * Nécessite les privilèges administrateur.
 */
export async function updateQuoteStatusAction(
    id: string,
    status: string,
    reason?: string
) {
    try {
        const admin = await requireAdmin();
        const validated = updateQuoteStatusSchema.parse({ id, status, reason });
        const enumStatus = statusToEnum(validated.status);

        const existing = await prisma.quote.findUnique({
            where: { id: validated.id },
            select: { status: true },
        });
        if (!existing) {
            return { success: false, error: "Devis introuvable" };
        }
        if (existing.status === QuoteStatus.CANCELLED) {
            return {
                success: false,
                error: "Impossible de modifier le statut d'un devis annulé par le client.",
            };
        }

        const quote = await prisma.quote.update({
            where: { id: validated.id },
            data: { status: enumStatus },
        });

        // Envoi automatique du template invariant (Validé / Refusé / Remis en attente)
        let emailDelivery: QuoteStatusEmailDelivery | null = null;
        if (
            enumStatus === QuoteStatus.VALIDATED ||
            enumStatus === QuoteStatus.REJECTED ||
            enumStatus === QuoteStatus.PENDING
        ) {
            emailDelivery = await dispatchQuoteStatusEmail(
                quote,
                enumStatus,
                validated.reason
            );
        }

        const reasonSuffix = validated.reason
            ? ` — Motif : ${validated.reason}`
            : "";
        const emailSuffix = emailDelivery
            ? emailDelivery.status === "sent"
                ? ` (Email client envoyé via ${emailDelivery.provider})`
                : ` (Échec email client : ${emailDelivery.error || "non configuré"})`
            : "";

        await prisma.quoteHistory.create({
            data: {
                quoteId: validated.id,
                action: "Changement de statut",
                description: `Statut changé en : ${validated.status}${reasonSuffix}${emailSuffix}`,
                user: admin.name || admin.email,
            },
        });

        revalidatePath("/admin/quotes");
        revalidatePath(`/admin/quotes/${validated.id}`);
        revalidatePath("/admin/dashboard");
        revalidatePath("/espace-client");
        revalidatePath(`/espace-client/quotes/${validated.id}`);

        return {
            success: true,
            quote: {
                id: quote.id,
                status: enumToStatus(quote.status),
            },
            emailDelivery,
        };
    } catch (error: unknown) {
        logger.error("Update Quote Status Error", error);
        if (error instanceof z.ZodError) {
            return {
                success: false,
                error: error.issues[0].message,
            };
        }
        const errorResponse = handleError(error);
        return {
            success: false,
            error: errorResponse.message,
        };
    }
}

/**
 * Renvoie manuellement l'email client invariant correspondant au statut actuel du devis.
 * Nécessite les privilèges administrateur.
 */
export async function resendQuoteStatusEmailAction(
    id: string,
    customNote?: string
): Promise<{
    data: { delivery: QuoteStatusEmailDelivery } | null;
    error: string | null;
}> {
    try {
        const admin = await requireAdmin();
        const parsed = resendStatusEmailSchema.safeParse({ id, customNote });
        if (!parsed.success) {
            return {
                data: null,
                error:
                    parsed.error.issues[0]?.message ||
                    "Paramètres d'envoi invalides.",
            };
        }

        const quote = await prisma.quote.findUnique({
            where: { id: parsed.data.id },
        });
        if (!quote) {
            return { data: null, error: "Devis introuvable." };
        }
        if (quote.status === QuoteStatus.CANCELLED) {
            return {
                data: null,
                error: "Impossible d'envoyer une notification sur un dossier annulé.",
            };
        }

        const existingInfo =
            quote.supplementaryInfo &&
            typeof quote.supplementaryInfo === "object" &&
            !Array.isArray(quote.supplementaryInfo)
                ? (quote.supplementaryInfo as Record<string, unknown>)
                : null;
        const previousReason =
            (
                existingInfo?.statusEmailDelivery as
                    QuoteStatusEmailDelivery | undefined
            )?.reason || undefined;

        const delivery = await dispatchQuoteStatusEmail(
            quote,
            quote.status,
            parsed.data.customNote || previousReason
        );

        await prisma.quoteHistory.create({
            data: {
                quoteId: quote.id,
                action: "Notification Email Client",
                description:
                    delivery.status === "sent"
                        ? `Email statut (${enumToStatus(quote.status)}) renvoyé à ${delivery.recipient} via ${delivery.provider}.`
                        : `Échec du renvoi d'email à ${delivery.recipient} : ${delivery.error || "erreur inconnue"}.`,
                user: admin.name || admin.email,
            },
        });

        revalidatePath(`/admin/quotes/${quote.id}`);

        if (delivery.status === "failed") {
            return {
                data: { delivery },
                error:
                    delivery.error ||
                    "Impossible d'envoyer l'email de notification au client.",
            };
        }

        return { data: { delivery }, error: null };
    } catch (error: unknown) {
        logger.error("Resend Quote Status Email Error", error);
        return {
            data: null,
            error:
                error instanceof Error
                    ? error.message
                    : "Erreur lors du renvoi de l'email client.",
        };
    }
}

/**
 * Update quote details
 * Nécessite les privilèges administrateur
 */
export async function updateQuoteAction(
    id: string,
    data: Partial<{
        amount: string;
        userNotes: string;
        supplementaryInfo: Record<string, unknown>;
    }>
) {
    try {
        const admin = await requireAdmin();
        const validId = quoteIdSchema.parse(id);
        const validData = updateQuoteDetailsSchema.parse(data);

        const updateData: Prisma.QuoteUpdateInput = {};

        if (validData.amount !== undefined)
            updateData.amount = validData.amount;
        if (validData.userNotes !== undefined)
            updateData.userNotes = validData.userNotes;
        if (validData.supplementaryInfo !== undefined) {
            updateData.supplementaryInfo =
                validData.supplementaryInfo as Prisma.InputJsonValue;
        }

        const quote = await prisma.quote.update({
            where: { id: validId },
            data: updateData,
        });

        // Add history entry
        const fields = Object.keys(data).join(", ");
        await prisma.quoteHistory.create({
            data: {
                quoteId: validId,
                action: "Mise à jour",
                description: `Champs mis à jour : ${fields}`,
                user: admin.name || admin.email,
            },
        });

        revalidatePath("/admin/quotes");
        revalidatePath(`/admin/quotes/${validId}`);
        revalidatePath("/admin/dashboard");
        revalidatePath("/espace-client");
        revalidatePath(`/espace-client/quotes/${validId}`);

        return { success: true, quote };
    } catch (error: unknown) {
        logger.error("Update Quote Error", error);
        if (error instanceof z.ZodError) {
            return {
                success: false,
                error: error.issues[0].message,
            };
        }
        const errorResponse = handleError(error);
        return {
            success: false,
            error: errorResponse.message,
        };
    }
}

/**
 * Add a note to quote history
 * Nécessite les privilèges administrateur
 */
export async function addQuoteNoteAction(id: string, note: string) {
    try {
        const admin = await requireAdmin();
        const validated = addQuoteNoteSchema.parse({ id, note });

        await prisma.quoteHistory.create({
            data: {
                quoteId: validated.id,
                action: "Note Interne",
                description: validated.note,
                user: admin.name || admin.email,
            },
        });

        revalidatePath("/admin/quotes");
        revalidatePath(`/admin/quotes/${validated.id}`);

        return { success: true };
    } catch (error: unknown) {
        logger.error("Add Quote Note Error", error);
        if (error instanceof z.ZodError) {
            return { success: false, error: error.issues[0].message };
        }
        const errorResponse = handleError(error);
        return { success: false, error: errorResponse.message };
    }
}

/**
 * Delete a quote
 * Nécessite les privilèges administrateur
 */
export async function deleteQuoteAction(id: string) {
    try {
        await requireAdmin();
        const validId = quoteIdSchema.parse(id);

        await prisma.quote.delete({
            where: { id: validId },
        });

        revalidatePath("/admin/quotes");
        revalidatePath("/admin/dashboard");

        return { success: true };
    } catch (error: unknown) {
        logger.error("Delete Quote Error", error);
        if (error instanceof z.ZodError) {
            return {
                success: false,
                error: error.issues[0].message,
            };
        }
        const errorResponse = handleError(error);
        return {
            success: false,
            error: errorResponse.message,
        };
    }
}
