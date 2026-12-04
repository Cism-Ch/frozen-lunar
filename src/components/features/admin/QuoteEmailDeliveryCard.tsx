"use client";

import { useState } from "react";
import {
    AlertTriangle,
    CheckCircle2,
    Clock,
    Loader2,
    Mail,
    RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { resendQuoteStatusEmailAction } from "@/app/actions/quote-management";
import type { QuoteStatusEmailDelivery } from "@/lib/quote-storage";
import { safeFormatDate } from "@/lib/date-utils";

interface QuoteEmailDeliveryCardProps {
    quoteId: string;
    clientEmail: string;
    quoteStatus: string;
    delivery?: QuoteStatusEmailDelivery;
    onResent: () => void;
}

const STATUS_LABEL_FR: Record<QuoteStatusEmailDelivery["forStatus"], string> = {
    VALIDATED: "Devis validé",
    REJECTED: "Dossier refusé",
    PENDING: "Remis en attente",
};

const PROVIDER_LABEL: Record<QuoteStatusEmailDelivery["provider"], string> = {
    resend: "Resend",
    gmail_smtp: "Gmail SMTP",
    none: "Aucun fournisseur",
};

/**
 * Composant de traçabilité de l'email client invariant (QuoteStatusUpdateEmail).
 * Remplace les anciens boutons de génération IA par un statut réel d'envoi + renvoi en 1 clic.
 */
export function QuoteEmailDeliveryCard({
    quoteId,
    clientEmail,
    quoteStatus,
    delivery,
    onResent,
}: QuoteEmailDeliveryCardProps) {
    const [resending, setResending] = useState(false);
    const isCancelled = quoteStatus === "Annulé";

    const handleResend = async () => {
        if (resending || isCancelled) return;
        setResending(true);
        try {
            const res = await resendQuoteStatusEmailAction(quoteId);
            if (res.error) {
                toast.error(res.error);
            } else if (res.data?.delivery) {
                toast.success(
                    `Email officiel envoyé à ${res.data.delivery.recipient} (${PROVIDER_LABEL[res.data.delivery.provider]}).`
                );
            }
            onResent();
        } catch {
            toast.error("Erreur lors du renvoi de l'email client.");
        } finally {
            setResending(false);
        }
    };

    const isSent = delivery?.status === "sent";
    const isFailed = delivery?.status === "failed";

    return (
        <div className="bg-muted/30 space-y-2.5 rounded-xl border p-3">
            <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase">
                    <Mail className="text-primary h-3.5 w-3.5 shrink-0" />
                    Email client
                </span>

                {isSent ? (
                    <Badge
                        size="sm"
                        className="min-w-[5.75rem] bg-emerald-600 text-white"
                    >
                        <CheckCircle2 />
                        Envoyé
                    </Badge>
                ) : isFailed ? (
                    <Badge
                        size="sm"
                        variant="destructive"
                        className="min-w-[5.75rem]"
                    >
                        <AlertTriangle />
                        Échec
                    </Badge>
                ) : (
                    <Badge
                        size="sm"
                        variant="outline"
                        className="text-muted-foreground min-w-[5.75rem]"
                    >
                        <Clock />
                        Non envoyé
                    </Badge>
                )}
            </div>

            {delivery ? (
                <div className="text-muted-foreground space-y-1 text-xs">
                    <p>
                        <span className="text-foreground font-medium">
                            {STATUS_LABEL_FR[delivery.forStatus]}
                        </span>{" "}
                        • {safeFormatDate(delivery.sentAt, "dd/MM/yyyy HH:mm")}
                    </p>
                    <p className="truncate font-mono text-[11px]">
                        {delivery.recipient} (
                        {PROVIDER_LABEL[delivery.provider]})
                    </p>
                    {delivery.reason && (
                        <p className="bg-background/80 text-foreground/90 rounded-md border px-2 py-1 text-[11px]">
                            Motif : {delivery.reason}
                        </p>
                    )}
                    {isFailed && delivery.error && (
                        <p className="text-destructive text-[11px] font-medium">
                            {delivery.error}
                        </p>
                    )}
                </div>
            ) : (
                <p className="text-muted-foreground text-xs">
                    L&apos;email officiel HBC Logistique sera envoyé
                    automatiquement à{" "}
                    <span className="font-mono text-[11px]">{clientEmail}</span>{" "}
                    dès la prochaine décision de statut.
                </p>
            )}

            {!isCancelled && (
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleResend}
                    disabled={resending}
                    className="w-full gap-1.5 text-xs"
                >
                    {resending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    {resending
                        ? "Envoi en cours..."
                        : isSent
                          ? "Renvoyer l'email officiel"
                          : "Envoyer l'email officiel"}
                </Button>
            )}
        </div>
    );
}
