"use client";

import { useMemo, useState } from "react";
import {
    AlertTriangle,
    Bug,
    CheckCircle2,
    Filter,
    Hash,
    HeartHandshake,
    Lightbulb,
    Loader2,
    MessageSquareQuote,
    Search,
    Sparkles,
    Tag,
    Trash2,
    Truck,
    Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { safeFormatDate } from "@/lib/date-utils";
import {
    deleteFeedbackAction,
    updateFeedbackStatusAction,
    type CustomerFeedbackDTO,
    type FeedbackLabelValue,
    type FeedbackStatusValue,
} from "@/app/actions/feedback-actions";

interface FeedbackAdminBoardProps {
    initialFeedbacks: CustomerFeedbackDTO[];
}

const LABEL_META: Record<
    FeedbackLabelValue,
    { label: string; badgeClass: string; icon: typeof Sparkles }
> = {
    COMPLIMENT: {
        label: "Compliment",
        badgeClass:
            "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
        icon: HeartHandshake,
    },
    SUGGESTION: {
        label: "Suggestion",
        badgeClass:
            "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400",
        icon: Lightbulb,
    },
    RECLAMATION: {
        label: "Réclamation",
        badgeClass:
            "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400",
        icon: AlertTriangle,
    },
    CONFLIT_LIVRAISON: {
        label: "Conflit livraison",
        badgeClass:
            "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-400",
        icon: Truck,
    },
    BUG_TECHNIQUE: {
        label: "Bug technique",
        badgeClass:
            "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-400",
        icon: Bug,
    },
    TARIF_DEVIS: {
        label: "Tarif / Devis",
        badgeClass:
            "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
        icon: Wallet,
    },
    AUTRE: {
        label: "Autre retour",
        badgeClass: "border-border bg-muted text-muted-foreground",
        icon: MessageSquareQuote,
    },
};

const STATUS_META: Record<
    FeedbackStatusValue,
    { label: string; badgeClass: string }
> = {
    NEW: {
        label: "Nouveau",
        badgeClass: "bg-[#FF7C24] text-white",
    },
    IN_REVIEW: {
        label: "En étude",
        badgeClass: "bg-sky-600 text-white",
    },
    RESOLVED: {
        label: "Traité",
        badgeClass: "bg-emerald-600 text-white",
    },
    ARCHIVED: {
        label: "Archivé",
        badgeClass: "bg-muted text-muted-foreground",
    },
};

/**
 * Interface admin dédiée au classement des avis clients collectés par le chat
 * sous forme de labels structurés et tags contextuels.
 */
export function FeedbackAdminBoard({
    initialFeedbacks,
}: FeedbackAdminBoardProps) {
    const [items, setItems] = useState<CustomerFeedbackDTO[]>(initialFeedbacks);
    const [selectedLabel, setSelectedLabel] = useState<
        "ALL" | FeedbackLabelValue
    >("ALL");
    const [selectedStatus, setSelectedStatus] = useState<
        "ALL" | FeedbackStatusValue
    >("ALL");
    const [selectedTag, setSelectedTag] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [updatingId, setUpdatingId] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const allTags = useMemo(() => {
        const counts = new Map<string, number>();
        for (const item of items) {
            for (const tag of item.tags) {
                counts.set(tag, (counts.get(tag) || 0) + 1);
            }
        }
        return Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 14);
    }, [items]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return items.filter((item) => {
            if (selectedLabel !== "ALL" && item.label !== selectedLabel) {
                return false;
            }
            if (selectedStatus !== "ALL" && item.status !== selectedStatus) {
                return false;
            }
            if (selectedTag && !item.tags.includes(selectedTag)) {
                return false;
            }
            if (!q) return true;
            return (
                item.summary.toLowerCase().includes(q) ||
                item.rawMessage.toLowerCase().includes(q) ||
                item.tags.some((t) => t.toLowerCase().includes(q)) ||
                (item.contactInfo || "").toLowerCase().includes(q)
            );
        });
    }, [items, selectedLabel, selectedStatus, selectedTag, search]);

    const newCount = items.filter((i) => i.status === "NEW").length;
    const positiveCount = items.filter(
        (i) => i.sentiment === "positive"
    ).length;
    const negativeCount = items.filter(
        (i) => i.sentiment === "negative"
    ).length;

    const handleStatusChange = async (
        id: string,
        status: FeedbackStatusValue
    ) => {
        setUpdatingId(id);
        try {
            const res = await updateFeedbackStatusAction({ id, status });
            if (res.data?.updated) {
                setItems((prev) =>
                    prev.map((it) => (it.id === id ? { ...it, status } : it))
                );
                toast.success("Statut mis à jour");
            } else {
                toast.error(res.error || "Erreur de mise à jour");
            }
        } finally {
            setUpdatingId(null);
        }
    };

    const handleDelete = async (id: string) => {
        setDeletingId(id);
        try {
            const res = await deleteFeedbackAction(id);
            if (res.data?.deleted) {
                setItems((prev) => prev.filter((it) => it.id !== id));
                toast.success("Avis supprimé");
            } else {
                toast.error(res.error || "Impossible de supprimer cet avis");
            }
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <div className="mx-auto max-w-6xl space-y-6">
            {/* En-tête */}
            <div className="from-card via-card to-primary/5 flex flex-col justify-between gap-4 rounded-2xl border bg-linear-to-r p-6 shadow-xs sm:flex-row sm:items-center">
                <div className="space-y-1">
                    <Badge className="gap-1 bg-[#001F3D] text-white">
                        <MessageSquareQuote className="h-3 w-3 text-[#FF7C24]" />
                        Collecte IA &amp; Voix du Client
                    </Badge>
                    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                        Avis &amp; Retours Clients
                    </h1>
                    <p className="text-muted-foreground text-sm">
                        Retours transmis volontairement depuis le chat support,
                        classés automatiquement par labels et tags contextuels.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                    <Badge className="bg-[#FF7C24] px-3 py-1 text-white">
                        {newCount} nouveau(x)
                    </Badge>
                    <Badge
                        variant="outline"
                        className="border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-emerald-700 dark:text-emerald-400"
                    >
                        {positiveCount} positif(s)
                    </Badge>
                    <Badge
                        variant="outline"
                        className="border-rose-500/30 bg-rose-500/10 px-3 py-1 text-rose-700 dark:text-rose-400"
                    >
                        {negativeCount} critique(s)
                    </Badge>
                </div>
            </div>

            {/* Barre de filtres Labels + Statut + Recherche */}
            <Card>
                <CardContent className="space-y-4 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <div className="relative flex-1">
                            <Search className="text-muted-foreground absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
                            <Input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Rechercher dans les avis, résumés ou tags..."
                                className="min-h-[42px] pl-9"
                            />
                        </div>
                        <Select
                            value={selectedStatus}
                            onValueChange={(v) =>
                                setSelectedStatus(
                                    v as "ALL" | FeedbackStatusValue
                                )
                            }
                        >
                            <SelectTrigger className="min-h-[42px] w-full sm:w-44">
                                <Filter className="mr-1.5 h-3.5 w-3.5 opacity-60" />
                                <SelectValue placeholder="Statut" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="ALL">
                                    Tous les statuts
                                </SelectItem>
                                <SelectItem value="NEW">Nouveau</SelectItem>
                                <SelectItem value="IN_REVIEW">
                                    En étude
                                </SelectItem>
                                <SelectItem value="RESOLVED">Traité</SelectItem>
                                <SelectItem value="ARCHIVED">
                                    Archivé
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Filtres par Label */}
                    <div className="flex flex-wrap gap-1.5">
                        <button
                            type="button"
                            onClick={() => setSelectedLabel("ALL")}
                            className={`min-h-[36px] rounded-xl border px-3 py-1 text-xs font-semibold transition-all ${
                                selectedLabel === "ALL"
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border bg-background hover:border-primary/40"
                            }`}
                        >
                            Tous ({items.length})
                        </button>
                        {(Object.keys(LABEL_META) as FeedbackLabelValue[]).map(
                            (key) => {
                                const count = items.filter(
                                    (i) => i.label === key
                                ).length;
                                return (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() => setSelectedLabel(key)}
                                        className={`min-h-[36px] rounded-xl border px-3 py-1 text-xs font-semibold transition-all ${
                                            selectedLabel === key
                                                ? "border-primary bg-primary text-primary-foreground"
                                                : "border-border bg-background hover:border-primary/40"
                                        }`}
                                    >
                                        {LABEL_META[key].label} ({count})
                                    </button>
                                );
                            }
                        )}
                    </div>

                    {/* Nuage de Tags contextuels */}
                    {allTags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 border-t pt-3">
                            <span className="text-muted-foreground mr-1 flex items-center gap-1 text-[11px] font-semibold uppercase">
                                <Tag className="h-3 w-3" />
                                Tags :
                            </span>
                            {allTags.map(([tag, count]) => (
                                <button
                                    key={tag}
                                    type="button"
                                    onClick={() =>
                                        setSelectedTag((prev) =>
                                            prev === tag ? null : tag
                                        )
                                    }
                                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition-colors ${
                                        selectedTag === tag
                                            ? "border-primary bg-primary/15 text-primary font-bold"
                                            : "border-border bg-muted/40 text-muted-foreground hover:text-foreground"
                                    }`}
                                >
                                    <Hash className="h-2.5 w-2.5" />
                                    {tag} ({count})
                                </button>
                            ))}
                            {selectedTag && (
                                <button
                                    type="button"
                                    onClick={() => setSelectedTag(null)}
                                    className="text-primary ml-1 text-xs font-semibold hover:underline"
                                >
                                    Effacer le tag
                                </button>
                            )}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Liste des avis */}
            {filtered.length === 0 ? (
                <Card>
                    <CardContent className="text-muted-foreground py-14 text-center text-sm">
                        Aucun avis client ne correspond à ces critères pour le
                        moment.
                    </CardContent>
                </Card>
            ) : (
                <div className="grid grid-cols-1 gap-4">
                    {filtered.map((item) => {
                        const lMeta = LABEL_META[item.label];
                        const sMeta = STATUS_META[item.status];
                        const LabelIcon = lMeta.icon;
                        return (
                            <Card key={item.id}>
                                <CardHeader className="pb-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <Badge
                                                variant="outline"
                                                className={lMeta.badgeClass}
                                            >
                                                <LabelIcon />
                                                {lMeta.label}
                                            </Badge>
                                            <Badge
                                                className={`min-w-[5.75rem] ${sMeta.badgeClass}`}
                                            >
                                                {sMeta.label}
                                            </Badge>
                                            <span className="text-muted-foreground font-mono text-xs">
                                                {safeFormatDate(
                                                    item.createdAt,
                                                    "dd MMM yyyy 'à' HH:mm"
                                                )}
                                            </span>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <Select
                                                value={item.status}
                                                disabled={
                                                    updatingId === item.id
                                                }
                                                onValueChange={(v) =>
                                                    handleStatusChange(
                                                        item.id,
                                                        v as FeedbackStatusValue
                                                    )
                                                }
                                            >
                                                <SelectTrigger className="h-9 w-36 text-xs">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="NEW">
                                                        Nouveau
                                                    </SelectItem>
                                                    <SelectItem value="IN_REVIEW">
                                                        En étude
                                                    </SelectItem>
                                                    <SelectItem value="RESOLVED">
                                                        Traité
                                                    </SelectItem>
                                                    <SelectItem value="ARCHIVED">
                                                        Archivé
                                                    </SelectItem>
                                                </SelectContent>
                                            </Select>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                className="h-9 w-9 text-rose-600 hover:bg-rose-500/10"
                                                onClick={() =>
                                                    handleDelete(item.id)
                                                }
                                                disabled={
                                                    deletingId === item.id
                                                }
                                                aria-label="Supprimer cet avis"
                                            >
                                                {deletingId === item.id ? (
                                                    <Loader2 className="h-4 w-4 animate-spin" />
                                                ) : (
                                                    <Trash2 className="h-4 w-4" />
                                                )}
                                            </Button>
                                        </div>
                                    </div>

                                    <CardTitle className="mt-2 text-base">
                                        {item.summary}
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3 pt-0">
                                    <blockquote className="bg-muted/30 text-foreground/90 rounded-xl border-l-2 border-[#FF7C24] px-3.5 py-2.5 text-sm leading-relaxed">
                                        &ldquo;{item.rawMessage}&rdquo;
                                    </blockquote>

                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap gap-1.5">
                                            {item.tags.map((tag) => (
                                                <Badge
                                                    key={tag}
                                                    variant="secondary"
                                                    className="font-mono text-[11px]"
                                                >
                                                    #{tag}
                                                </Badge>
                                            ))}
                                        </div>
                                        {item.status === "RESOLVED" && (
                                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                                Clôturé
                                            </span>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
