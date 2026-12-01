import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

const ContentSecurityPolicy = `
    default-src 'self';
    script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"};
    style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
    img-src 'self' blob: data: https:;
    font-src 'self' data: https://fonts.gstatic.com;
    connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.upstash.io https://fly.storage.tigris.dev https://generativelanguage.googleapis.com https://openrouter.ai https://photon.komoot.io https://nominatim.openstreetmap.org;
    frame-ancestors 'self';
    form-action 'self';
    base-uri 'self';
    object-src 'none';
    ${isProd ? "upgrade-insecure-requests;" : ""}
`
    .replace(/\s{2,}/g, " ")
    .trim();

const securityHeaders = [
    {
        key: "Content-Security-Policy",
        value: ContentSecurityPolicy,
    },
    {
        key: "X-DNS-Prefetch-Control",
        value: "on",
    },
    {
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains; preload",
    },
    {
        key: "X-Frame-Options",
        value: "SAMEORIGIN",
    },
    {
        key: "X-Content-Type-Options",
        value: "nosniff",
    },
    {
        key: "Referrer-Policy",
        value: "strict-origin-when-cross-origin",
    },
    {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=(self), browsing-topics=()",
    },
    {
        key: "X-XSS-Protection",
        value: "1; mode=block",
    },
    {
        key: "Cross-Origin-Opener-Policy",
        value: "same-origin",
    },
    {
        key: "Cross-Origin-Resource-Policy",
        value: "same-origin",
    },
];

const nextConfig: NextConfig = {
    poweredByHeader: false,
    serverExternalPackages: ["pg", "@prisma/adapter-pg"],
    images: {
        formats: ["image/avif", "image/webp"],
    },
    async headers() {
        return [
            {
                source: "/:path*",
                headers: securityHeaders,
            },
        ];
    },
};

export default nextConfig;
