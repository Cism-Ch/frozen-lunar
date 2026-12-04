import React from "react";
import { Badge } from "@/components/ui/badge";
import { Ban, CheckCircle, Clock, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type QuoteStatusType =
    | "Validé"
    | "VALIDATED"
    | "En attente"
    | "PENDING"
    | "Refusé"
    | "REJECTED"
    | "Annulé"
    | "CANCELLED"
    | string;

interface QuoteStatusBadgeProps {
    status: QuoteStatusType;
    className?: string;
    showIcon?: boolean;
}

/**
 * Composant de Badge de Statut Devis unifié
 * Utilisé uniformément sur le Dashboard, la liste des devis, les détails et les tiroirs.
 */
export function QuoteStatusBadge({
    status,
    className,
    showIcon = true,
}: QuoteStatusBadgeProps) {
    const normalized = String(status).trim();
    const isValide =
        normalized === "Validé" || normalized.toUpperCase() === "VALIDATED";
    const isRefuse =
        normalized === "Refusé" || normalized.toUpperCase() === "REJECTED";
    const isAnnule =
        normalized === "Annulé" || normalized.toUpperCase() === "CANCELLED";
    const isEnAttente =
        normalized === "En attente" || normalized.toUpperCase() === "PENDING";

    const baseStatusClass =
        "min-w-[6.75rem] font-medium tracking-wide shadow-2xs";

    if (isValide) {
        return (
            <Badge
                variant="default"
                className={cn(
                    baseStatusClass,
                    "bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-700",
                    className
                )}
            >
                {showIcon && <CheckCircle />}
                Validé
            </Badge>
        );
    }

    if (isRefuse) {
        return (
            <Badge
                variant="destructive"
                className={cn(
                    baseStatusClass,
                    "bg-red-600 text-white hover:bg-red-700 dark:bg-red-700",
                    className
                )}
            >
                {showIcon && <XCircle />}
                Refusé
            </Badge>
        );
    }

    if (isAnnule) {
        return (
            <Badge
                variant="outline"
                className={cn(
                    baseStatusClass,
                    "border-muted-foreground/30 bg-muted text-muted-foreground",
                    className
                )}
            >
                {showIcon && <Ban />}
                Annulé
            </Badge>
        );
    }

    if (isEnAttente) {
        return (
            <Badge
                variant="secondary"
                className={cn(
                    baseStatusClass,
                    "border-amber-500/20 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-400",
                    className
                )}
            >
                {showIcon && <Clock />}
                En attente
            </Badge>
        );
    }

    // Statut par défaut / Inconnu
    return (
        <Badge
            variant="outline"
            className={cn(baseStatusClass, "text-muted-foreground", className)}
        >
            {status}
        </Badge>
    );
}
