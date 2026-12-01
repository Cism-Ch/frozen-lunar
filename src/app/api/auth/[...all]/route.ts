import { NextRequest, NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

const handler = toNextJsHandler(auth);

export const GET = handler.GET;

/**
 * Enveloppe `POST /api/auth/[...all]` avec le moteur de rate-limiting progressif 3 paliers
 * (cooldown 2 min -> 15 min -> ban 24h) sur les endpoints sensibles de connexion/inscription.
 */
export async function POST(request: NextRequest) {
    const pathname = request.nextUrl.pathname.toLowerCase();
    const isSignIn = pathname.includes("/sign-in");
    const isSignUp = pathname.includes("/sign-up");
    const isForgetPwd =
        pathname.includes("/forget-password") ||
        pathname.includes("/reset-password");

    if (isSignIn || isSignUp || isForgetPwd) {
        const scope = isSignIn
            ? "auth-sign-in"
            : isSignUp
              ? "auth-sign-up"
              : "auth-reset";
        const limit = isSignIn ? 6 : 4;
        const dailyLimit = isSignIn ? 25 : 10;

        const rl = await checkRateLimit({
            scope,
            limit,
            windowSeconds: 600,
            dailyLimit,
            cooldownStepsSeconds: [120, 900],
            dailyBanAfterStrikes: 3,
        });

        if (!rl.allowed) {
            return NextResponse.json(
                {
                    code: "RATE_LIMITED",
                    message:
                        rl.message ||
                        "Trop de tentatives d'authentification. Veuillez patienter.",
                    tier: rl.tier,
                    retryAfterSeconds: rl.retryAfterSeconds,
                },
                {
                    status: 429,
                    headers: {
                        "Retry-After": String(rl.retryAfterSeconds),
                        "Cache-Control": "no-store",
                    },
                }
            );
        }
    }

    return handler.POST(request);
}
