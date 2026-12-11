"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
    Activity,
    ArrowUpRight,
    Bot,
    CheckCircle2,
    FileText,
    Handshake,
    Loader2,
    Mail,
    MessageSquare,
    Play,
    Send,
    ShieldAlert,
    ShieldBan,
    Sparkles,
    Truck,
    User,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import {
    askAdminCopilotAction,
    executeAdminCopilotAction,
    type AdminCopilotDataItem,
    type AdminProposedAction,
} from "@/app/actions/admin-agent-actions";

interface CopilotMessage {
    id: string;
    role: "admin" | "assistant";
    text: string;
    dataItems?: AdminCopilotDataItem[];
    proposedAction?: AdminProposedAction | null;
    actionExecuted?: boolean;
    source?: string;
}

const QUICK_PROMPTS = [
    {
        label: "Résumé du jour",
        prompt: "Fais-moi un résumé opérationnel du jour",
        icon: Sparkles,
    },
    {
        label: "Devis en attente",
        prompt: "Liste les devis en attente de validation",
        icon: FileText,
    },
    {
        label: "Messages non lus",
        prompt: "Liste les messages de contact non lus",
        icon: Mail,
    },
    {
        label: "Avis clients",
        prompt: "Affiche les nouveaux avis clients à traiter",
        icon: MessageSquare,
    },
    {
        label: "Stock de la flotte",
        prompt: "Affiche l'état des stocks et tarifs de la flotte",
        icon: Truck,
    },
    {
        label: "Partenaires en étude",
        prompt: "Liste les candidatures partenaires en attente",
        icon: Handshake,
    },
    {
        label: "IP bloquées 24h",
        prompt: "Liste les IP bloquées 24h actuellement",
        icon: ShieldBan,
    },
    {
        label: "Santé des services",
        prompt: "Vérifie la santé des services et d'Upstash Redis",
        icon: Activity,
    },
] as const;

const TOOL_LABELS: Record<AdminProposedAction["tool"], string> = {
    update_quote_status: "Statut devis + email client invariant",
    update_quote_amount: "Montant devis",
    add_quote_note: "Note interne devis",
    resend_quote_email: "Renvoi email statut client",
    update_vehicle_stock: "Stock flotte",
    update_vehicle_price: "Tarif journalier FCFA",
    update_partner_status: "Décision partenaire KYC",
    mark_contacts_read: "Messages contact lus",
    update_feedback_status: "Statut avis client",
    unban_rate_limit: "Levée de blocage IP 24h",
};

function formatActionConfirmDetails(action: AdminProposedAction): string {
    const parts: string[] = [action.summary];
    if (action.tool === "update_quote_status") {
        parts.push(`Cible : ${action.quoteId} → ${action.status}`);
        if (action.amount) parts.push(`Montant : ${action.amount}`);
        if (action.reason) parts.push(`Motif : ${action.reason}`);
        parts.push(
            "Un email client invariant HBC sera automatiquement envoyé."
        );
    } else if (action.tool === "update_quote_amount") {
        parts.push(
            `Devis : ${action.quoteId} • Nouveau montant : ${action.amount}`
        );
    } else if (action.tool === "add_quote_note") {
        parts.push(`Devis : ${action.quoteId} • Note : ${action.note}`);
    } else if (action.tool === "resend_quote_email") {
        parts.push(`Devis : ${action.quoteId}`);
        if (action.customNote) parts.push(`Précision : ${action.customNote}`);
    } else if (action.tool === "update_vehicle_stock") {
        parts.push(
            `Véhicule : ${action.vehicleId} • Nouveau stock : ${action.availableQuantity}`
        );
    } else if (action.tool === "update_vehicle_price") {
        parts.push(
            `Véhicule : ${action.vehicleId} • Nouveau tarif : ${action.dailyRateFcfa.toLocaleString("fr-FR")} FCFA / jour`
        );
    } else if (action.tool === "update_partner_status") {
        parts.push(`Partenaire : ${action.partnerId} → ${action.status}`);
    } else if (action.tool === "mark_contacts_read") {
        parts.push(
            action.contactIds?.length
                ? `${action.contactIds.length} message(s) sélectionné(s)`
                : "Tous les messages non lus"
        );
    } else if (action.tool === "update_feedback_status") {
        parts.push(`Avis : ${action.feedbackId} → ${action.status}`);
    } else if (action.tool === "unban_rate_limit") {
        parts.push(
            `Scope : ${action.scope} • Identifiant : ${action.identifier}`
        );
    }
    return parts.join(" — ");
}

export function AdminCopilotClient() {
    const [messages, setMessages] = useState<CopilotMessage[]>([
        {
            id: "welcome",
            role: "assistant",
            text: "Bonjour ! Je suis votre Copilote IA d'administration HBC Logistique. Demandez-moi des synthèses (devis, messages non lus, avis clients, flotte, partenaires, IP bloquées, santé) ou une action opérationnelle (valider/refuser/remettre en attente un devis par code HBC-..., ajuster un montant ou un stock, renvoyer un email client, marquer les contacts lus, débannir une IP). Chaque écriture passe par une confirmation explicite.",
        },
    ]);
    const [input, setInput] = useState("");
    const [isSending, setIsSending] = useState(false);
    const [confirmActionTarget, setConfirmActionTarget] = useState<{
        messageId: string;
        action: AdminProposedAction;
    } | null>(null);
    const [isExecuting, setIsExecuting] = useState(false);

    const msgCounterRef = useRef(0);
    const nextMsgId = (prefix: string) => {
        msgCounterRef.current += 1;
        return `${prefix}-${msgCounterRef.current}`;
    };

    const sendPrompt = async (promptText: string) => {
        const trimmed = promptText.trim();
        if (!trimmed || isSending) return;

        // Historique des 6 derniers échanges (hors message d'accueil statique)
        const history = messages
            .filter((m) => m.id !== "welcome")
            .slice(-6)
            .map((m) => ({
                role: m.role,
                text: m.text.slice(0, 800),
            }));

        setInput("");
        const userMsg: CopilotMessage = {
            id: nextMsgId("u"),
            role: "admin",
            text: trimmed,
        };
        setMessages((prev) => [...prev, userMsg]);
        setIsSending(true);

        try {
            const res = await askAdminCopilotAction({
                prompt: trimmed,
                history,
            });
            if (res.error || !res.data) {
                toast.error(res.error || "Le copilote n'a pas pu répondre.");
                return;
            }
            const botMsg: CopilotMessage = {
                id: nextMsgId("a"),
                role: "assistant",
                text: res.data.reply,
                dataItems: res.data.dataItems,
                proposedAction: res.data.proposedAction,
                source: res.data.source,
            };
            setMessages((prev) => [...prev, botMsg]);
        } finally {
            setIsSending(false);
        }
    };

    const handleConfirmExecute = async () => {
        if (!confirmActionTarget) return;
        setIsExecuting(true);
        try {
            const res = await executeAdminCopilotAction(
                confirmActionTarget.action
            );
            if (res.error || !res.data) {
                toast.error(res.error || "Échec de l'exécution de l'action.");
                return;
            }
            const executedMessage = res.data.message;
            toast.success(executedMessage);
            setMessages((prev) => [
                ...prev.map((m) =>
                    m.id === confirmActionTarget.messageId
                        ? { ...m, actionExecuted: true }
                        : m
                ),
                {
                    id: nextMsgId("exec"),
                    role: "assistant",
                    text: `Action exécutée avec succès : ${executedMessage}`,
                },
            ]);
        } finally {
            setIsExecuting(false);
            setConfirmActionTarget(null);
        }
    };

    return (
        <div className="space-y-6">
            <div className="space-y-1">
                <div className="flex items-center gap-2">
                    <Sparkles className="text-primary h-5 w-5" />
                    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                        Copilote IA Admin
                    </h1>
                </div>
                <p className="text-muted-foreground text-sm">
                    Pilotez vos opérations récurrentes par chat : consultez vos
                    dossiers ou exécutez des actions sécurisées (devis{" "}
                    <span className="font-mono text-xs">HBC-...</span>, flotte,
                    partenaires, contacts, avis, sécurité IP) avec confirmation
                    obligatoire.
                </p>
            </div>

            {/* Raccourcis rapides */}
            <div className="flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((item) => (
                    <Button
                        key={item.label}
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isSending}
                        onClick={() => void sendPrompt(item.prompt)}
                        className="min-h-[40px] gap-1.5 text-xs"
                    >
                        <item.icon className="text-primary h-3.5 w-3.5" />
                        {item.label}
                    </Button>
                ))}
            </div>

            {/* Fenêtre de chat */}
            <Card className="flex flex-col overflow-hidden border-2">
                <CardHeader className="bg-muted/30 border-b pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <CardTitle className="flex items-center gap-2 text-base">
                                <Bot className="text-primary h-4 w-4" />
                                Console Agent Opérationnel
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Exemples : « Valide le devis HBC-2026-... à 350
                                000 FCFA », « Marque les messages non lus comme
                                lus » ou « Passe le stock du Bus 64 places à 3 »
                            </CardDescription>
                        </div>
                        <Badge variant="outline" size="sm" className="gap-1">
                            <ShieldAlert className="text-primary h-3 w-3" />
                            Confirmation requise avant écriture
                        </Badge>
                    </div>
                </CardHeader>

                <CardContent className="max-h-[500px] min-h-[340px] space-y-4 overflow-y-auto p-5">
                    {messages.map((msg) => (
                        <div
                            key={msg.id}
                            className={`flex flex-col gap-2 ${
                                msg.role === "admin"
                                    ? "items-end"
                                    : "items-start"
                            }`}
                        >
                            <div className="text-muted-foreground flex items-center gap-1.5 text-[11px]">
                                {msg.role === "admin" ? (
                                    <>
                                        <User className="h-3 w-3" />
                                        <span>Administrateur</span>
                                    </>
                                ) : (
                                    <>
                                        <Bot className="text-primary h-3 w-3" />
                                        <span>Copilote IA HBC</span>
                                        {msg.source && (
                                            <Badge
                                                variant="secondary"
                                                size="sm"
                                            >
                                                {msg.source}
                                            </Badge>
                                        )}
                                    </>
                                )}
                            </div>

                            <div
                                className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[80%] ${
                                    msg.role === "admin"
                                        ? "bg-primary text-primary-foreground"
                                        : "bg-muted text-foreground"
                                }`}
                            >
                                {msg.text}
                            </div>

                            {msg.dataItems && msg.dataItems.length > 0 && (
                                <div className="grid w-full max-w-2xl gap-2 sm:grid-cols-2">
                                    {msg.dataItems.map((item, idx) => {
                                        const cardBody = (
                                            <>
                                                <div className="min-w-0 flex-1">
                                                    <p className="flex items-center gap-1 truncate font-semibold">
                                                        <span className="truncate">
                                                            {item.label}
                                                        </span>
                                                        {item.href && (
                                                            <ArrowUpRight className="text-primary h-3 w-3 shrink-0" />
                                                        )}
                                                    </p>
                                                    <p className="text-muted-foreground truncate">
                                                        {item.value}
                                                    </p>
                                                </div>
                                                {item.badge && (
                                                    <Badge
                                                        variant="outline"
                                                        size="sm"
                                                    >
                                                        {item.badge}
                                                    </Badge>
                                                )}
                                            </>
                                        );

                                        if (item.href) {
                                            return (
                                                <Link
                                                    key={`${item.label}-${idx}`}
                                                    href={item.href}
                                                    className="bg-background hover:border-primary/50 hover:bg-muted/30 flex items-center justify-between gap-2 rounded-xl border p-3 text-xs transition-colors"
                                                >
                                                    {cardBody}
                                                </Link>
                                            );
                                        }

                                        return (
                                            <div
                                                key={`${item.label}-${idx}`}
                                                className="bg-background flex items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                                            >
                                                {cardBody}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {msg.proposedAction && (
                                <Card className="border-primary/40 bg-primary/5 w-full max-w-xl border-2">
                                    <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                                        <div className="space-y-1 text-xs">
                                            <p className="text-primary font-semibold uppercase">
                                                {
                                                    TOOL_LABELS[
                                                        msg.proposedAction.tool
                                                    ]
                                                }
                                            </p>
                                            <p className="text-foreground font-medium">
                                                {msg.proposedAction.summary}
                                            </p>
                                        </div>

                                        {msg.actionExecuted ? (
                                            <Badge
                                                size="sm"
                                                className="gap-1 bg-emerald-600 text-white"
                                            >
                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                                Exécutée
                                            </Badge>
                                        ) : (
                                            <Button
                                                type="button"
                                                size="sm"
                                                onClick={() =>
                                                    setConfirmActionTarget({
                                                        messageId: msg.id,
                                                        action: msg.proposedAction!,
                                                    })
                                                }
                                                className="min-h-[40px] shrink-0 gap-1.5"
                                            >
                                                <Play className="h-3.5 w-3.5" />
                                                Exécuter...
                                            </Button>
                                        )}
                                    </CardContent>
                                </Card>
                            )}
                        </div>
                    ))}

                    {isSending && (
                        <div className="text-muted-foreground flex items-center gap-2 text-xs">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Le Copilote analyse votre demande...
                        </div>
                    )}
                </CardContent>

                <CardFooter className="border-t p-4">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            void sendPrompt(input);
                        }}
                        className="flex w-full gap-2"
                    >
                        <Input
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            placeholder="Demandez une tâche ou un rapport au Copilote IA..."
                            disabled={isSending}
                            className="min-h-[44px] flex-1"
                        />
                        <Button
                            type="submit"
                            disabled={isSending || !input.trim()}
                            className="min-h-[44px] shrink-0 gap-2"
                        >
                            {isSending ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Send className="h-4 w-4" />
                            )}
                            Envoyer
                        </Button>
                    </form>
                </CardFooter>
            </Card>

            {/* Modale centrée de confirmation obligatoire avant exécution d'une écriture DB */}
            <ConfirmDialog
                open={!!confirmActionTarget}
                onOpenChange={(open) => {
                    if (!open && !isExecuting) setConfirmActionTarget(null);
                }}
                title={
                    confirmActionTarget
                        ? `Confirmer : ${TOOL_LABELS[confirmActionTarget.action.tool]}`
                        : "Confirmer l'exécution de cette action ?"
                }
                description={
                    confirmActionTarget
                        ? formatActionConfirmDetails(confirmActionTarget.action)
                        : ""
                }
                confirmLabel={
                    isExecuting ? "Exécution..." : "Confirmer et exécuter"
                }
                onConfirm={() => {
                    void handleConfirmExecute();
                }}
            />
        </div>
    );
}
