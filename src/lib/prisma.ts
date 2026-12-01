import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * Vérifie que la variable d'environnement DATABASE_URL est configurée
 * Cette vérification permet d'éviter des erreurs cryptiques au runtime
 */
function validateDatabaseConfig(): string {
    const url = process.env.DATABASE_URL?.trim();
    if (!url) {
        throw new Error(
            "❌ DATABASE_URL n'est pas configurée.\n" +
                "Veuillez créer un fichier .env à la racine du projet avec:\n" +
                'DATABASE_URL="postgresql://user:password@localhost:5432/frozen_lunar?schema=public"\n' +
                "Voir .env.example pour plus de détails."
        );
    }
    return url;
}

/**
 * Crée une instance singleton du client Prisma 7 via l'adaptateur PostgreSQL (@prisma/adapter-pg).
 * Le pool pg est dimensionné pour les environnements serverless (Vercel + Supabase Transaction Pooler).
 */
const prismaClientSingleton = () => {
    const connectionString = validateDatabaseConfig();

    const pool = new Pool({
        connectionString,
        max: process.env.NODE_ENV === "production" ? 10 : 5,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
    });

    const adapter = new PrismaPg(pool);

    return new PrismaClient({
        adapter,
        log:
            process.env.NODE_ENV === "development"
                ? ["error", "warn"]
                : ["error"],
    });
};

// Déclaration TypeScript pour le singleton global
declare global {
    var prismaGlobal: undefined | ReturnType<typeof prismaClientSingleton>;
}

// En développement, réinitialiser le singleton si de nouveaux modèles ont été générés après le démarrage
if (
    process.env.NODE_ENV !== "production" &&
    globalThis.prismaGlobal &&
    !("systemSettings" in globalThis.prismaGlobal)
) {
    globalThis.prismaGlobal = undefined;
}

// Utiliser le singleton global en développement, créer une nouvelle instance en production
const prisma = globalThis.prismaGlobal ?? prismaClientSingleton();

export default prisma;

// Sauvegarder le singleton en développement pour éviter les reconnexions lors du HMR
if (process.env.NODE_ENV !== "production") globalThis.prismaGlobal = prisma;
