import type { Metadata } from "next";
import { Nunito_Sans } from "next/font/google";
import "./globals.css";
import { LayoutWrapper } from "@/components/layout/LayoutWrapper";
import { JsonLd } from "@/components/layout/JsonLd";
import { COMPANY_CONFIG } from "@/lib/company-config";

const nunitoSans = Nunito_Sans({
    subsets: ["latin"],
    weight: ["300", "400", "500", "600", "700", "800"],
    variable: "--font-sans",
    display: "swap",
    fallback: ["system-ui", "arial"],
});

const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL || COMPANY_CONFIG.contact.website;

export const metadata: Metadata = {
    metadataBase: new URL(baseUrl),
    title: {
        default:
            "HBC SERVICE CASH LOGISTIQUE IMMOBILIÈRE — Votre sécurité, Notre priorité",
        template: "%s | HBC Logistique",
    },
    description:
        "Plateforme digitale de logistique en Côte d'Ivoire : transport de matériaux, containers, charpentes, machines industrielles, modules préfabriqués et transport de personnel/passagers (Bus 64 places, Minibus Coaster 30 places). Devis gratuit en ligne.",
    keywords: [
        "logistique Côte d'Ivoire",
        "transport Abidjan",
        "transport exceptionnel",
        "transport matériaux",
        "containers",
        "charpentes métalliques",
        "machines industrielles",
        "transport de personnel",
        "location bus 64 places",
        "minibus Coaster 30 places",
        "HBC Logistique",
        "devis transport FCFA",
    ],
    authors: [{ name: COMPANY_CONFIG.legalName }, { name: "Cism-Ch" }],
    creator: "Cism-Ch",
    publisher: COMPANY_CONFIG.legalName,
    openGraph: {
        type: "website",
        locale: "fr_CI",
        url: baseUrl,
        title: "HBC SERVICE CASH LOGISTIQUE IMMOBILIÈRE — Votre sécurité, Notre priorité",
        description:
            "Transport spécialisé de matériaux, containers, charpentes, machines et transport de personnel/passagers en Côte d'Ivoire. Devis rapide en ligne.",
        siteName: COMPANY_CONFIG.shortName,
    },
    twitter: {
        card: "summary_large_image",
        title: "HBC SERVICE CASH LOGISTIQUE IMMOBILIÈRE",
        description:
            "Transport lourd, logistique et transport de personnel/passagers en Côte d'Ivoire.",
    },
    robots: {
        index: true,
        follow: true,
    },
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="fr" suppressHydrationWarning>
            <body className={`${nunitoSans.variable} font-sans antialiased`}>
                <JsonLd />
                <LayoutWrapper>{children}</LayoutWrapper>
            </body>
        </html>
    );
}
