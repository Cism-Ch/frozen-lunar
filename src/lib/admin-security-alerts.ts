import { redis, resolveUpstashRedisConfig } from "@/lib/redis";
import {
    EMAIL_SENDER,
    isAnyEmailProviderConfigured,
    sendTransactionalEmail,
} from "@/lib/email";
import { COMPANY_CONFIG } from "@/lib/company-config";
import { AdminAlertEmail } from "@/components/emails/AdminAlertEmail";
import { logger } from "@/lib/logger";

const KNOWN_IPS_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 jours
const knownAdminIpsMemory = new Map<string, Set<string>>();

export interface AdminNewIpLoginInput {
    userId: string;
    email: string;
    name?: string | null;
    ipAddress?: string | null;
    userAgent?: string | null;
}

export interface AdminNewIpLoginResult {
    alerted: boolean;
    reason:
        | "missing_ip"
        | "known_ip"
        | "first_baseline"
        | "alert_sent"
        | "mail_unconfigured";
}

export function resetAdminKnownIpsForTest(): void {
    knownAdminIpsMemory.clear();
}

/**
 * Détecte une connexion administrateur depuis une adresse IP jamais vue sur les 30 derniers jours
 * et envoie une alerte de sécurité non-bloquante par email.
 */
export async function notifyAdminNewIpLogin(
    input: AdminNewIpLoginInput
): Promise<AdminNewIpLoginResult> {
    const cleanIp = input.ipAddress?.trim();
    if (!cleanIp || cleanIp === "unknown") {
        return { alerted: false, reason: "missing_ip" };
    }

    const key = `admin:known-ips:${input.userId}`;
    const config = resolveUpstashRedisConfig();
    let isFirstBaseline = false;
    let isKnownIp = false;

    if (config.isConfigured) {
        try {
            const existing = (await redis.smembers(key)) as string[];
            if (existing.length === 0) {
                isFirstBaseline = true;
            } else if (existing.includes(cleanIp)) {
                isKnownIp = true;
            }
            await redis.sadd(key, cleanIp);
            await redis.expire(key, KNOWN_IPS_TTL_SECONDS);
        } catch (error: unknown) {
            logger.warn("Admin known-IP Redis check failed", {
                userId: input.userId,
                error: error instanceof Error ? error.message : String(error),
            });
            return { alerted: false, reason: "known_ip" };
        }
    } else {
        const set = knownAdminIpsMemory.get(key) ?? new Set<string>();
        if (set.size === 0) {
            isFirstBaseline = true;
        } else if (set.has(cleanIp)) {
            isKnownIp = true;
        }
        set.add(cleanIp);
        knownAdminIpsMemory.set(key, set);
    }

    if (isFirstBaseline) {
        return { alerted: false, reason: "first_baseline" };
    }
    if (isKnownIp) {
        return { alerted: false, reason: "known_ip" };
    }

    logger.warn("Admin login detected from new IP address", {
        userId: input.userId,
        email: input.email,
        ipAddress: cleanIp,
    });

    if (!isAnyEmailProviderConfigured()) {
        return { alerted: false, reason: "mail_unconfigured" };
    }

    const recipient =
        process.env.ADMIN_NOTIFICATION_EMAIL?.trim() ||
        input.email ||
        COMPANY_CONFIG.contact.email;
    const timestamp = new Date().toISOString();

    await sendTransactionalEmail({
        from: EMAIL_SENDER,
        to: [recipient],
        subject: `[ALERTE SÉCURITÉ] Connexion Admin depuis une nouvelle IP — ${COMPANY_CONFIG.shortName}`,
        react: AdminAlertEmail({
            title: "Nouvelle connexion administrateur détectée",
            severity: "warning",
            source: `Authentification Admin (${input.email})`,
            summary: `Le compte administrateur ${input.name || input.email} s'est connecté depuis une adresse IP inhabituelle (${cleanIp}).`,
            details: `IP : ${cleanIp} | Navigateur : ${input.userAgent || "Inconnu"} | Si vous n'êtes pas à l'origine de cette connexion, réinitialisez immédiatement votre mot de passe.`,
            timestamp,
        }),
    });

    return { alerted: true, reason: "alert_sent" };
}
