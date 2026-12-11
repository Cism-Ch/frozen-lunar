import type { MetadataRoute } from "next";
import { COMPANY_CONFIG } from "@/lib/company-config";

export default function robots(): MetadataRoute.Robots {
    const baseUrl = (
        process.env.NEXT_PUBLIC_APP_URL || COMPANY_CONFIG.contact.website
    ).replace(/\/+$/, "");

    return {
        rules: [
            {
                userAgent: "*",
                allow: [
                    "/",
                    "/about",
                    "/services",
                    "/flotte",
                    "/devis",
                    "/partenaires",
                    "/contact",
                    "/status",
                    "/legal/",
                ],
                disallow: [
                    "/admin/",
                    "/api/",
                    "/espace-client/",
                    "/auth/",
                    "/_next/",
                ],
            },
        ],
        sitemap: `${baseUrl}/sitemap.xml`,
    };
}
