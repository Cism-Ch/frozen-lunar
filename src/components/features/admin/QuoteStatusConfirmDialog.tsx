"use client";

import { useState } from "react";
import { CheckCircle2, Clock, Loader2, Mail, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Quote } from "@/lib/quote-storage";

interface QuoteStatusConfirmDialogProps {
    open: boolean;
    targetStatus: Quote["status"] | null;
    quoteRef: string;
    clientEmail: string;
    isLoading: boolean;
    onOpenChange: (open: boolean) => void;
    onConfirm: (reason?: string) => Promise<void> | void;
}

const PRESET_REASONS: Record<string, string[]> = {
    "En attente": [
        "Informations complémentaires requises sur le chargement",
        "Vérification de disponibilité flotte / itinéraire en cours",
        "Ajustement tarifaire ou validation commerciale en cours",
        "Pièces justificatives (KYC / accès chantier) manquantes",
    ],
    Refusé: [
        "Zone géographique ou accès hors périmètre d'exploitation",
        "Capacité flotte indisponible à la date souhaitée",
        "Gabarit ou marchandise non compatible avec nos véhicules",
        "Conditions tarifaires ou délais non compatibles",
    ],
    Validé: [
        "Tarif confirmé — prise en charge planifiée selon vos disponibilités",
        "Merci de confirmer votre créneau de chargement depuis votre Espace Client",
    ],
};

/**
 * Modale renforcée de changement de statut devis :
 * - Permet de sélectionner une cause prédéfinie ou saisir une cause personnalisée
 * - Rend la cause obligatoire lors d'une remise "En attente"
 * - Informe explicitement de l'envoi automatique de l'email template invariant HBC
 */
export function QuoteStatusConfirmDialog({
    open,
    targetStatus,
    quoteRef,
    clientEmail,
    isLoading,
    onOpenChange,
    onConfirm,
}: QuoteStatusConfirmDialogProps) {
    const [reason, setReason] = useState("");

    const isPending = targetStatus === "En attente";
    const isRejected = targetStatus === "Refusé";
    const isValidated = targetStatus === "Validé";
    const presets = targetStatus ? (PRESET_REASONS[targetStatus] ?? []) : [];
    const trimmedReason = reason.trim();
    const isReasonMissing = isPending && trimmedReason.length < 3;

    const handleClose = (nextOpen: boolean) => {
        if (!nextOpen) {
            setReason("");
        }
        onOpenChange(nextOpen);
    };

    const handleSubmit = async () => {
        if (isReasonMissing || isLoading) return;
        await onConfirm(trimmedReason || undefined);
        setReason("");
    };

    return (
        <Dialog open={open} onOpenChange={handleClose}>
            <DialogContent className="sm:max-w-[540px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        {isValidated ? (
                            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        ) : isRejected ? (
                            <XCircle className="text-destructive h-5 w-5" />
                        ) : (
                            <Clock className="h-5 w-5 text-amber-500" />
                        )}
                        Passer le dossier {quoteRef} en « {targetStatus} » ?
                    </DialogTitle>
                    <DialogDescription>
                        {isPending
                            ? "Indiquez la cause exacte de la remise en attente. Elle sera enregistrée dans l'audit et transmise au client."
                            : isRejected
                              ? "Vous pouvez préciser le motif du refus qui sera communiqué au client dans l'email officiel."
                              : "Le dossier sera marqué comme validé et le client recevra immédiatement la confirmation officielle."}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    {presets.length > 0 && (
                        <div className="space-y-2">
                            <Label className="text-muted-foreground text-xs uppercase">
                                Motifs rapides
                            </Label>
                            <div className="flex flex-wrap gap-1.5">
                                {presets.map((preset) => {
                                    const active = trimmedReason === preset;
                                    return (
                                        <button
                                            key={preset}
                                            type="button"
                                            disabled={isLoading}
                                            onClick={() => setReason(preset)}
                                            className={`rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
                                                active
                                                    ? "border-primary bg-primary/10 text-primary font-semibold"
                                                    : "border-border bg-muted/40 text-foreground/80 hover:bg-muted"
                                            }`}
                                        >
                                            {preset}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div className="space-y-2">
                        <Label htmlFor="status-reason-input">
                            {isPending
                                ? "Cause de la remise en attente (obligatoire)"
                                : isRejected
                                  ? "Motif du refus (recommandé)"
                                  : "Précision pour le client (optionnel)"}
                        </Label>
                        <Textarea
                            id="status-reason-input"
                            rows={3}
                            maxLength={500}
                            value={reason}
                            disabled={isLoading}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder={
                                isPending
                                    ? "Ex : En attente des dimensions exactes de la machine ou du justificatif d'accès..."
                                    : isRejected
                                      ? "Ex : Date complète sur notre flotte porte-char..."
                                      : "Ex : Merci de confirmer l'horaire d'ouverture du chantier..."
                            }
                        />
                        {isReasonMissing && (
                            <p className="text-xs text-amber-600 dark:text-amber-400">
                                Sélectionnez un motif rapide ou saisissez une
                                cause (minimum 3 caractères).
                            </p>
                        )}
                    </div>

                    <div className="bg-muted/40 text-muted-foreground flex items-start gap-2 rounded-lg border p-3 text-xs">
                        <Mail className="text-primary mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                            L&apos;email officiel HBC Logistique (template
                            invariant) sera envoyé automatiquement à{" "}
                            <span className="text-foreground font-mono font-medium">
                                {clientEmail}
                            </span>
                            .
                        </span>
                    </div>
                </div>

                <DialogFooter className="gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        disabled={isLoading}
                        onClick={() => handleClose(false)}
                    >
                        Annuler
                    </Button>
                    <Button
                        type="button"
                        variant={isRejected ? "destructive" : "default"}
                        disabled={isLoading || isReasonMissing}
                        onClick={handleSubmit}
                        className="gap-1.5"
                    >
                        {isLoading && (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        )}
                        Confirmer et notifier le client
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
