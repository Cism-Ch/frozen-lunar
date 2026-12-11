import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import prisma from "@/lib/prisma";
import {
    sendTransactionalEmail,
    isAnyEmailProviderConfigured,
    EMAIL_SENDER,
} from "@/lib/email";
import { PasswordResetEmail } from "@/components/emails/PasswordResetEmail";
import { notifyAdminNewIpLogin } from "@/lib/admin-security-alerts";
import { logger } from "@/lib/logger";

/**
 * Configuration de Better Auth avec Prisma adapter
 *
 * Better Auth gère:
 * - L'authentification email/mot de passe
 * - Les sessions avec cookies sécurisés
 * - Le hachage automatique des mots de passe
 * - Les champs personnalisés (role)
 *
 * Voir: https://better-auth.com pour la documentation complète
 */
// Validation stricte du secret d'authentification
const authSecret = process.env.BETTER_AUTH_SECRET;

if (!authSecret) {
    if (process.env.NODE_ENV === "production") {
        throw new Error(
            "❌ [FATAL SECURITY] BETTER_AUTH_SECRET est manquant en production. Impossible d'initialiser Better-Auth sans clé secrète robuste."
        );
    }
    logger.warn(
        "⚠️ [SECURITY WARNING] BETTER_AUTH_SECRET n'est pas défini en local. Utilisation d'une clé temporaire réservée au développement."
    );
}

function resolveTrustedOrigins(): string[] {
    const origins = new Set<string>();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
    const betterAuthUrl = process.env.BETTER_AUTH_URL?.trim();
    const vercelUrl = process.env.VERCEL_URL?.trim();

    if (appUrl) origins.add(appUrl.replace(/\/+$/, ""));
    if (betterAuthUrl) origins.add(betterAuthUrl.replace(/\/+$/, ""));
    if (vercelUrl) {
        origins.add(
            vercelUrl.startsWith("http") ? vercelUrl : `https://${vercelUrl}`
        );
    }
    if (process.env.NODE_ENV !== "production") {
        origins.add("http://localhost:3000");
        origins.add("http://127.0.0.1:3000");
    }
    return Array.from(origins);
}

export const auth = betterAuth({
    secret: authSecret || "dev-only-local-secret-key-frozen-lunar-min-32-chars",
    baseURL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    trustedOrigins: resolveTrustedOrigins(),

    // Configuration de l'adaptateur de base de données
    database: prismaAdapter(prisma, {
        provider: "postgresql",
    }),

    // Activation de l'authentification par email/mot de passe avec flux de réinitialisation
    emailAndPassword: {
        enabled: true,
        resetPasswordTokenExpiresIn: 60 * 60, // 1 heure (3600 secondes)
        revokeSessionsOnPasswordReset: true, // Invalidation automatique des sessions actives
        sendResetPassword: async ({ user, token }) => {
            const appUrl =
                process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
            const resetUrl = `${appUrl}/auth/reset-password?token=${token}`;
            const userRole = (user as { role?: string }).role || "user";

            try {
                if (isAnyEmailProviderConfigured()) {
                    const res = await sendTransactionalEmail({
                        from: EMAIL_SENDER,
                        to: user.email,
                        subject:
                            userRole === "admin"
                                ? "Sécurité HBC Logistique : Réinitialisation de votre mot de passe Administrateur"
                                : "HBC Logistique : Réinitialisation de votre mot de passe",
                        react: PasswordResetEmail({
                            name: user.name || "Utilisateur",
                            resetUrl,
                            role: userRole,
                            expiresInMinutes: 60,
                        }),
                    });
                    logger.info(
                        `📧 [RESET PASSWORD] Email envoyé avec succès à ${user.email} (${res.provider})`,
                        {
                            email: user.email,
                            role: userRole,
                            provider: res.provider,
                        }
                    );
                } else if (process.env.NODE_ENV !== "production") {
                    logger.warn(
                        `⚠️ [DEV RESET PASSWORD] Clé Resend absente. Lien généré pour ${user.email} (${userRole}) : ${resetUrl}`,
                        { email: user.email, role: userRole }
                    );
                } else {
                    logger.error(
                        "❌ [RESET PASSWORD] RESEND_KEY absente en production : impossible d'envoyer l'email de réinitialisation",
                        undefined,
                        { email: user.email, role: userRole }
                    );
                }
            } catch (mailError: unknown) {
                logger.error(
                    "❌ [RESET PASSWORD] Erreur lors de l'envoi de l'email",
                    mailError,
                    { email: user.email, role: userRole }
                );
            }
        },
    },

    // Configuration des champs personnalisés pour l'utilisateur
    user: {
        additionalFields: {
            role: {
                type: "string",
                defaultValue: "user", // Valeur par défaut pour les nouveaux utilisateurs
                input: false, // CRIT-01: Empêche toute auto-attribution de rôle à l'inscription
            },
        },
    },

    // Configuration de la gestion des sessions
    session: {
        cookieCache: {
            enabled: true,
            maxAge: 5 * 60, // Cache de 5 minutes pour réduire les requêtes DB
        },
    },

    // Hook de sécurité : alerte email non-bloquante lors d'une connexion admin depuis une nouvelle IP
    databaseHooks: {
        session: {
            create: {
                after: async (session) => {
                    try {
                        const user = await prisma.user.findUnique({
                            where: { id: session.userId },
                            select: {
                                id: true,
                                email: true,
                                name: true,
                                role: true,
                            },
                        });
                        if (user?.role === "admin") {
                            void notifyAdminNewIpLogin({
                                userId: user.id,
                                email: user.email,
                                name: user.name,
                                ipAddress: session.ipAddress,
                                userAgent: session.userAgent,
                            }).catch((err: unknown) => {
                                logger.warn(
                                    "Admin new-IP login alert failed (non-blocking)",
                                    {
                                        error:
                                            err instanceof Error
                                                ? err.message
                                                : String(err),
                                    }
                                );
                            });
                        }
                    } catch (error: unknown) {
                        logger.warn(
                            "databaseHooks.session.create.after error",
                            {
                                error:
                                    error instanceof Error
                                        ? error.message
                                        : String(error),
                            }
                        );
                    }
                },
            },
        },
    },
});
