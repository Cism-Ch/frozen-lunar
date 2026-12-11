import type { MetadataRoute } from "next";
import { COMPANY_CONFIG } from "@/lib/company-config";

export default function sitemap(): MetadataRoute.Sitemap {
    const baseUrl = (
        process.env.NEXT_PUBLIC_APP_URL || COMPANY_CONFIG.contact.website
    ).replace(/\/+$/, "");
    const lastModified = new Date();

    return [
        {
            url: baseUrl,
            lastModified,
            changeFrequency: "weekly",
            priority: 1.0,
        },
        {
            url: `${baseUrl}/services`,
            lastModified,
            changeFrequency: "monthly",
            priority: 0.9,
        },
        {
            url: `${baseUrl}/flotte`,
            lastModified,
            changeFrequency: "weekly",
            priority: 0.9,
        },
        {
            url: `${baseUrl}/devis`,
            lastModified,
            changeFrequency: "weekly",
            priority: 0.9,
        },
        {
            url: `${baseUrl}/partenaires`,
            lastModified,
            changeFrequency: "monthly",
            priority: 0.8,
        },
        {
            url: `${baseUrl}/about`,
            lastModified,
            changeFrequency: "monthly",
            priority: 0.8,
        },
        {
            url: `${baseUrl}/contact`,
            lastModified,
            changeFrequency: "monthly",
            priority: 0.8,
        },
        {
            url: `${baseUrl}/status`,
            lastModified,
            changeFrequency: "daily",
            priority: 0.5,
        },
        {
            url: `${baseUrl}/legal/cgv`,
            lastModified,
            changeFrequency: "yearly",
            priority: 0.3,
        },
        {
            url: `${baseUrl}/legal/mentions-legales`,
            lastModified,
            changeFrequency: "yearly",
            priority: 0.3,
        },
        {
            url: `${baseUrl}/legal/charte-qualite-securite`,
            lastModified,
            changeFrequency: "yearly",
            priority: 0.3,
        },
    ];
}
