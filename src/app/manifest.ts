import type { MetadataRoute } from "next";
import { COMPANY_CONFIG } from "@/lib/company-config";

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: COMPANY_CONFIG.legalName,
        short_name: COMPANY_CONFIG.shortName,
        description: `${COMPANY_CONFIG.slogan} — Transport lourd, conteneurs, engins de chantier et transport de personnel en Côte d'Ivoire.`,
        start_url: "/",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: "#0f172a",
        lang: "fr-CI",
    };
}
