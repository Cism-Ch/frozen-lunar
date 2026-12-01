"use server";

import crypto from "crypto";
import {
    getUploadUrl,
    getPrivateDownloadUrl,
} from "@/lib/storage";
import { requireAdmin } from "@/lib/auth-guard";
import { checkRateLimit } from "@/lib/rate-limit";
import { handleError } from "@/lib/error-handler";
import { ERROR_CODES } from "@/lib/error-codes";
import { z } from "zod";
import { logger } from "@/lib/logger";

const MIME_TO_EXT: Record<string, string> = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
};

const ALLOWED_MIME_TYPES = Object.keys(MIME_TO_EXT);

const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 Mo (aligné strictement sur POST /api/upload)

const ALLOWED_UPLOAD_FOLDERS = [
    "attachments",
    "quotes",
    "quotes-uploads",
    "partners-kyc",
    "fleet-images",
] as const;

const presignedUrlSchema = z.object({
    fileName: z.string().min(1, "Nom du fichier requis").max(200),
    fileType: z
        .string()
        .refine(
            (type) => ALLOWED_MIME_TYPES.includes(type),
            "Format de fichier non autorisé. Formats acceptés : PDF, JPG, PNG, WEBP"
        ),
    fileSize: z
        .number()
        .positive("Taille de fichier invalide")
        .max(
            MAX_FILE_SIZE_BYTES,
            "La taille du fichier ne doit pas dépasser 10 Mo"
        ),
    folder: z.enum(ALLOWED_UPLOAD_FOLDERS).optional().default("attachments"),
});

const kycKeySchema = z
    .string()
    .trim()
    .min(15, "Clé de document KYC invalide")
    .max(300)
    .refine(
        (key) => key.startsWith("partners-kyc/") && !key.includes(".."),
        "Accès restreint au répertoire privé partners-kyc"
    );

/**
 * Server Action pour générer une URL pré-signée d'upload vers Tigris S3.
 * Pour le dossier privé `partners-kyc`, aucune URL publique n'est exposée (`publicUrl: null`).
 */
export async function getPresignedUploadUrlAction(input: unknown) {
    try {
        const validated = presignedUrlSchema.parse(input);

        // Le dossier fleet-images est strictement réservé aux administrateurs et interdit les PDF
        if (validated.folder === "fleet-images") {
            try {
                await requireAdmin();
            } catch (authError: unknown) {
                return {
                    success: false,
                    error:
                        authError instanceof Error
                            ? authError.message
                            : "Accès administrateur requis pour les images de flotte.",
                    code: ERROR_CODES.INSUFFICIENT_PERMISSIONS.code,
                };
            }
            if (validated.fileType === "application/pdf") {
                return {
                    success: false,
                    error: "Les véhicules nécessitent une image (JPG, PNG ou WEBP).",
                    code: ERROR_CODES.INVALID_FORMAT.code,
                };
            }
        }

        // Partage exactement le même quota progressif unifié que POST /api/upload
        const rl = await checkRateLimit({
            scope: "s3-upload",
            limit: 12,
            windowSeconds: 600,
            dailyLimit: 40,
            cooldownStepsSeconds: [120, 900],
            dailyBanAfterStrikes: 3,
        });
        if (!rl.allowed) {
            return {
                success: false,
                error:
                    rl.message ||
                    "Trop de requêtes de téléversement. Veuillez patienter.",
                code: "RATE_LIMITED",
            };
        }

        // Assainir strictement le nom + extension forcée par le MIME + suffixe UUID imprédictible
        const normalizedFolder =
            validated.folder === "quotes" ? "quotes-uploads" : validated.folder;
        const safeExt = MIME_TO_EXT[validated.fileType] || "bin";
        const baseName = validated.fileName
            .replace(/\.[^.]+$/, "")
            .replace(/\.\./g, "_")
            .replace(/[^a-zA-Z0-9_-]/g, "_")
            .slice(0, 60);
        const randomId = crypto.randomUUID().slice(0, 12);
        const uniqueKey = `${normalizedFolder}/${Date.now()}_${randomId}_${baseName || "file"}.${safeExt}`;

        const uploadUrl = await getUploadUrl(
            uniqueKey,
            validated.fileType,
            300
        );
        const isPrivateKyc = normalizedFolder === "partners-kyc";
        const publicUrl = isPrivateKyc
            ? null
            : normalizedFolder === "fleet-images"
              ? `/api/fleet-image/${uniqueKey}`
              : `/api/attachments/${uniqueKey}`;

        return {
            success: true,
            uploadUrl,
            publicUrl,
            key: uniqueKey,
        };
    } catch (error: unknown) {
        logger.error("Presigned Upload URL Error", error);
        if (error instanceof z.ZodError) {
            return {
                success: false,
                error: error.issues[0].message,
                code: ERROR_CODES.INVALID_FORMAT.code,
            };
        }
        const errorResponse = handleError(error);
        return {
            success: false,
            error: errorResponse.message,
            code: errorResponse.code,
        };
    }
}

/**
 * Génère une URL pré-signée de lecture (validité 300s) pour un document KYC partenaire.
 * Strictement réservé aux administrateurs authentifiés (`requireAdmin()`).
 */
export async function getKycDocumentSignedUrlAction(key: string): Promise<{
    data: { signedUrl: string; expiresInSeconds: number } | null;
    error: string | null;
}> {
    try {
        await requireAdmin();

        const parsed = kycKeySchema.safeParse(key);
        if (!parsed.success) {
            return {
                data: null,
                error:
                    parsed.error.issues[0]?.message ||
                    "Clé de document KYC non valide.",
            };
        }

        const signedUrl = await getPrivateDownloadUrl(parsed.data, 300);
        return {
            data: { signedUrl, expiresInSeconds: 300 },
            error: null,
        };
    } catch (error: unknown) {
        logger.error("getKycDocumentSignedUrlAction error", error);
        return {
            data: null,
            error:
                error instanceof Error
                    ? error.message
                    : "Impossible de générer le lien sécurisé du document KYC.",
        };
    }
}
