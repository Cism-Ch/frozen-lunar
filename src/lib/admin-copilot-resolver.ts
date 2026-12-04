import prisma from "@/lib/prisma";

/**
 * Extrait les références de devis HBC mentionnées dans un prompt administrateur :
 * - Format standard : `HBC-2026-143025-4K8M2P`
 * - Format court historique : `HBC-2026-4K8M` ou `HBC-4K8M2P`
 */
export function extractQuoteReferenceTokens(text: string): string[] {
    const matches = text.match(/#?HBC-[A-Z0-9]{4,}(?:-[A-Z0-9]{4,})*/gi) || [];
    const normalized = matches.map((m) => m.replace(/^#/, "").toUpperCase());
    return Array.from(new Set(normalized));
}

/**
 * Extrait les adresses email mentionnées dans un prompt pour recherche ciblée.
 */
export function extractEmailTokens(text: string): string[] {
    const matches =
        text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
    return Array.from(new Set(matches.map((m) => m.toLowerCase())));
}

/**
 * Résout un devis à partir de :
 * 1. son `id` Prisma (CUID exact),
 * 2. son `trackingCode` exact (insensible à la casse, ex: `HBC-2026-143025-4K8M2P`),
 * 3. un code court `HBC-XXXXXX` ou un suffixe de `trackingCode` / `id`.
 */
export async function resolveQuoteByRefOrId(refOrId: string) {
    const clean = refOrId.trim().replace(/^#/, "");
    if (!clean) return null;

    // 1. Correspondance exacte sur id ou trackingCode
    const exact = await prisma.quote.findFirst({
        where: {
            OR: [
                { id: clean },
                { trackingCode: { equals: clean, mode: "insensitive" } },
            ],
        },
    });
    if (exact) return exact;

    // 2. Tolérance sur format HBC-... (suffixe court ou préfixe partiel)
    const upper = clean.toUpperCase();
    if (upper.startsWith("HBC-")) {
        const parts = upper.split("-").filter(Boolean);
        const lastSegment = parts[parts.length - 1] || "";

        const byTracking = await prisma.quote.findFirst({
            where: {
                OR: [
                    { trackingCode: { contains: upper, mode: "insensitive" } },
                    ...(lastSegment.length >= 4
                        ? [
                              {
                                  trackingCode: {
                                      endsWith: lastSegment,
                                      mode: "insensitive" as const,
                                  },
                              },
                              {
                                  id: {
                                      endsWith: lastSegment.toLowerCase(),
                                      mode: "insensitive" as const,
                                  },
                              },
                          ]
                        : []),
                ],
            },
            orderBy: { date: "desc" },
        });
        if (byTracking) return byTracking;
    }

    // 3. Repli suffixe d'ID (ex: 6 derniers caractères d'un CUID)
    if (clean.length >= 4) {
        return prisma.quote.findFirst({
            where: {
                OR: [
                    { id: { endsWith: clean, mode: "insensitive" } },
                    { trackingCode: { endsWith: clean, mode: "insensitive" } },
                ],
            },
            orderBy: { date: "desc" },
        });
    }

    return null;
}

/**
 * Résout un véhicule de la flotte par `id`, `slug` ou recherche partielle sur `name`.
 */
export async function resolveVehicleByIdOrName(idOrName: string) {
    const clean = idOrName.trim();
    if (!clean) return null;

    const exact = await prisma.vehicle.findFirst({
        where: {
            OR: [
                { id: clean },
                { slug: { equals: clean, mode: "insensitive" } },
                { name: { equals: clean, mode: "insensitive" } },
            ],
        },
    });
    if (exact) return exact;

    return prisma.vehicle.findFirst({
        where: {
            OR: [
                { name: { contains: clean, mode: "insensitive" } },
                { slug: { contains: clean, mode: "insensitive" } },
            ],
        },
        orderBy: { sortOrder: "asc" },
    });
}

/**
 * Résout une candidature partenaire par `id`, `companyName` ou `email`.
 */
export async function resolvePartnerByIdOrName(idOrName: string) {
    const clean = idOrName.trim();
    if (!clean) return null;

    const exact = await prisma.partnerApplication.findFirst({
        where: {
            OR: [
                { id: clean },
                { email: { equals: clean, mode: "insensitive" } },
                { companyName: { equals: clean, mode: "insensitive" } },
            ],
        },
    });
    if (exact) return exact;

    return prisma.partnerApplication.findFirst({
        where: {
            companyName: { contains: clean, mode: "insensitive" },
        },
        orderBy: { createdAt: "desc" },
    });
}
