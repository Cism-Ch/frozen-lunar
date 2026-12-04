"use client";

import { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { SectionContainer } from "@/components/layout/SectionContainer";
import {
    Activity,
    AlertTriangle,
    Bot,
    CheckCircle2,
    Clock,
    Database,
    HardDrive,
    Mail,
    MapPin,
    RefreshCw,
    Send,
    Server,
    ShieldAlert,
    ShieldCheck,
    Unlock,
    XCircle,
    Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { motion, usePrefersReducedMotion } from "@/components/ui/motion";
import { fadeInUp, staggerContainer, transitions } from "@/lib/animations";
import type {
    HealthReport,
    ServiceCategory,
    ServiceHealthItem,
    ServiceStatus,
} from "@/lib/health-check";
import {
    getActiveRateLimitBansAction,
    getAdminHealthReportAction,
    sendTestAlertEmailAction,
    unbanRateLimitAction,
    type AdminHealthSnapshot,
} from "@/app/actions/health-actions";
import type { ActiveRateLimitBan } from "@/lib/rate-limit";

interface StatusDashboardProps {
    mode: "public" | "admin";
    initialReport: HealthReport;
    initialDiagnostics?: AdminHealthSnapshot["diagnostics"];
}

const STATUS_META: Record<
    ServiceStatus,
    {
        label: string;
        badgeClass: string;
        dotClass: string;
        icon: typeof CheckCircle2;
    }
> = {
    operational: {
        label: "Opérationnel",
        badgeClass:
            "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
        dotClass: "bg-emerald-500",
        icon: CheckCircle2,
    },
    degraded: {
        label: "Dégradé",
        badgeClass:
            "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
        dotClass: "bg-amber-500",
        icon: AlertTriangle,
    },
    outage: {
        label: "Indisponible",
        badgeClass: "border-destructive/30 bg-destructive/10 text-destructive",
        dotClass: "bg-destructive",
        icon: XCircle,
    },
    unconfigured: {
        label: "Non configuré",
        badgeClass: "border-border bg-muted text-muted-foreground",
        dotClass: "bg-muted-foreground",
        icon: Clock,
    },
};

const OVERALL_BANNER: Record<
    HealthReport["overallStatus"],
    {
        title: string;
        subtitle: string;
        cardClass: string;
        iconClass: string;
        icon: typeof CheckCircle2;
    }
> = {
    operational: {
        title: "Tous les systèmes essentiels sont opérationnels",
        subtitle:
            "Les services de devis, base de données, messagerie et cartographie répondent normalement.",
        cardClass:
            "border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-500/10",
        iconClass: "text-emerald-600 dark:text-emerald-400",
        icon: CheckCircle2,
    },
    degraded: {
        title: "Performance dégradée sur un ou plusieurs services",
        subtitle:
            "La plateforme reste accessible. Des mécanismes de secours (relais IA, Mode Robot) assurent la continuité.",
        cardClass: "border-amber-500/30 bg-amber-500/5 dark:bg-amber-500/10",
        iconClass: "text-amber-600 dark:text-amber-400",
        icon: AlertTriangle,
    },
    outage: {
        title: "Incident critique détecté sur une dépendance",
        subtitle:
            "Nos équipes techniques ont été notifiées automatiquement pour rétablir le service au plus vite.",
        cardClass: "border-destructive/40 bg-destructive/5",
        iconClass: "text-destructive",
        icon: XCircle,
    },
};

const CATEGORY_LABELS: Record<ServiceCategory, string> = {
    core: "Cœur & Données",
    infrastructure: "Infrastructure",
    messaging: "Messagerie",
    ai: "Intelligence Artificielle",
    maps: "Cartographie",
};

function getServiceIcon(service: ServiceHealthItem) {
    switch (service.id) {
        case "supabase-postgres":
            return Database;
        case "upstash-redis":
            return Zap;
        case "upstash-qstash":
            return Server;
        case "tigris-s3":
            return HardDrive;
        case "resend":
        case "gmail-smtp":
            return Mail;
        case "gemini-ai":
        case "openrouter-ai":
            return Bot;
        case "osm-geocoding":
            return MapPin;
        default:
            return Activity;
    }
}

function formatTime(iso: string): string {
    try {
        return new Intl.DateTimeFormat("fr-FR", {
            dateStyle: "short",
            timeStyle: "medium",
        }).format(new Date(iso));
    } catch {
        return iso;
    }
}

export function StatusDashboard({
    mode,
    initialReport,
    initialDiagnostics,
}: StatusDashboardProps) {
    const prefersReducedMotion = usePrefersReducedMotion();
    const [report, setReport] = useState<HealthReport>(initialReport);
    const [diagnostics, setDiagnostics] = useState(initialDiagnostics);
    const [isRefreshing, setIsRefreshing] = useState(false);

    // État du formulaire de test Resend (mode admin uniquement)
    const [testRecipient, setTestRecipient] = useState(
        initialDiagnostics?.defaultAlertRecipient || ""
    );
    const [isSendingTest, setIsSendingTest] = useState(false);
    const [lastTestResult, setLastTestResult] = useState<{
        recipient: string;
        sender: string;
        provider: string;
        sentAt: string;
    } | null>(null);

    // Console admin des IP / identifiants bloqués 24h
    const [activeBans, setActiveBans] = useState<ActiveRateLimitBan[]>([]);
    const [isLoadingBans, setIsLoadingBans] = useState(false);
    const [unbanningKey, setUnbanningKey] = useState<string | null>(null);

    const loadActiveBans = useCallback(async () => {
        if (mode !== "admin") return;
        setIsLoadingBans(true);
        try {
            const res = await getActiveRateLimitBansAction();
            if (!res.error && res.data) {
                setActiveBans(res.data);
            }
        } finally {
            setIsLoadingBans(false);
        }
    }, [mode]);

    useEffect(() => {
        if (mode !== "admin") return;
        let cancelled = false;
        async function fetchInitialBans() {
            const res = await getActiveRateLimitBansAction();
            if (!cancelled && !res.error && res.data) {
                setActiveBans(res.data);
            }
        }
        void fetchInitialBans();
        return () => {
            cancelled = true;
        };
    }, [mode]);

    const handleUnban = async (ban: ActiveRateLimitBan) => {
        const key = `${ban.scope}:${ban.identifier}`;
        setUnbanningKey(key);
        try {
            const res = await unbanRateLimitAction({
                scope: ban.scope,
                identifier: ban.identifier,
            });
            if (res.error || !res.data?.unbanned) {
                toast.error(res.error || "Impossible de lever le blocage.");
                return;
            }
            setActiveBans((prev) =>
                prev.filter(
                    (b) =>
                        !(
                            b.scope === ban.scope &&
                            b.identifier === ban.identifier
                        )
                )
            );
            toast.success(
                `Accès rétabli pour ${ban.identifier} (${ban.scope}).`
            );
        } finally {
            setUnbanningKey(null);
        }
    };

    const handleRefresh = useCallback(
        async (forceBypassCache = false) => {
            setIsRefreshing(true);
            try {
                if (mode === "admin") {
                    const res =
                        await getAdminHealthReportAction(forceBypassCache);
                    if (res.error || !res.data) {
                        toast.error(
                            res.error ||
                                "Impossible d'actualiser l'état des services."
                        );
                        return;
                    }
                    setReport(res.data.report);
                    setDiagnostics(res.data.diagnostics);
                    toast.success(
                        forceBypassCache
                            ? "Sondes exécutées en direct (hors cache)"
                            : "État des services actualisé"
                    );
                } else {
                    const response = await fetch("/api/health", {
                        cache: "no-store",
                    });
                    if (response.status === 429) {
                        toast.error(
                            "Limite de rafraîchissement atteinte. Veuillez patienter quelques secondes."
                        );
                        return;
                    }
                    const json = (await response.json()) as HealthReport;
                    if (json && Array.isArray(json.services)) {
                        setReport(json);
                        toast.success("Statut actualisé");
                    }
                }
            } catch {
                toast.error("Erreur réseau lors de la vérification du statut.");
            } finally {
                setIsRefreshing(false);
            }
        },
        [mode]
    );

    const handleSendTestAlert = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSendingTest(true);
        try {
            const res = await sendTestAlertEmailAction({
                recipientEmail: testRecipient.trim() || undefined,
            });
            if (res.error || !res.data) {
                toast.error(
                    res.error || "Échec de l'envoi de l'email de test."
                );
                return;
            }
            setLastTestResult({
                recipient: res.data.recipient,
                sender: res.data.sender,
                provider: res.data.provider,
                sentAt: res.data.sentAt,
            });
            toast.success(
                `Email d'alerte de test envoyé à ${res.data.recipient} (${res.data.provider})`
            );
        } catch {
            toast.error("Erreur inattendue lors du test Resend.");
        } finally {
            setIsSendingTest(false);
        }
    };

    const banner = OVERALL_BANNER[report.overallStatus];
    const BannerIcon = banner.icon;

    const dashboardContent = (
        <div className="space-y-6">
            {/* En-tête */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                    <div className="flex items-center gap-2">
                        <Activity className="text-primary h-5 w-5" />
                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                            {mode === "admin"
                                ? "Supervision & Uptime"
                                : "Statut des Services"}
                        </h1>
                    </div>
                    <p className="text-muted-foreground text-sm">
                        Disponibilité en temps réel des dépendances techniques
                        de HBC Logistique (Côte d&apos;Ivoire).
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        variant="outline"
                        onClick={() => handleRefresh(false)}
                        disabled={isRefreshing}
                        className="min-h-[44px] gap-2"
                    >
                        <RefreshCw
                            className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
                        />
                        Actualiser
                    </Button>

                    {mode === "admin" && (
                        <Button
                            onClick={() => handleRefresh(true)}
                            disabled={isRefreshing}
                            className="min-h-[44px] gap-2"
                        >
                            <Zap className="h-4 w-4" />
                            Sonder en direct
                        </Button>
                    )}
                </div>
            </div>

            {/* Bannière d'état global */}
            <Card className={banner.cardClass}>
                <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-4">
                        <div className="bg-background/80 rounded-xl border p-3 shadow-xs">
                            <BannerIcon
                                className={`h-6 w-6 ${banner.iconClass}`}
                            />
                        </div>
                        <div className="space-y-1">
                            <h2 className="text-lg font-semibold">
                                {banner.title}
                            </h2>
                            <p className="text-muted-foreground text-sm">
                                {banner.subtitle}
                            </p>
                        </div>
                    </div>

                    <div className="text-muted-foreground flex flex-col items-start gap-1 text-xs sm:items-end">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                            <Clock className="h-3.5 w-3.5" />
                            Dernière vérification :{" "}
                            {formatTime(report.checkedAt)}
                        </span>
                        <Badge variant="outline" className="text-[11px]">
                            {report.cached
                                ? "Cache Redis (TTL 30s)"
                                : "Sonde directe"}
                        </Badge>
                    </div>
                </CardContent>
            </Card>

            {/* Indicateurs synthétiques */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Card>
                    <CardContent className="p-4">
                        <p className="text-muted-foreground text-xs font-medium">
                            Opérationnels
                        </p>
                        <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                            {report.summary.operational} /{" "}
                            {report.summary.total}
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="p-4">
                        <p className="text-muted-foreground text-xs font-medium">
                            Dégradés
                        </p>
                        <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
                            {report.summary.degraded}
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="p-4">
                        <p className="text-muted-foreground text-xs font-medium">
                            Indisponibles
                        </p>
                        <p className="text-destructive mt-1 text-2xl font-bold">
                            {report.summary.outage}
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="p-4">
                        <p className="text-muted-foreground text-xs font-medium">
                            Latence moyenne
                        </p>
                        <p className="mt-1 text-2xl font-bold">
                            {report.summary.averageLatencyMs !== null
                                ? `${report.summary.averageLatencyMs} ms`
                                : "—"}
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Grille des dépendances */}
            <motion.div
                className="grid gap-4 md:grid-cols-2"
                initial={prefersReducedMotion ? false : "hidden"}
                animate="visible"
                variants={staggerContainer}
            >
                {report.services.map((service) => {
                    const meta = STATUS_META[service.status];
                    const ServiceIcon = getServiceIcon(service);

                    return (
                        <motion.div
                            key={service.id}
                            variants={fadeInUp}
                            transition={transitions.smooth}
                        >
                            <Card className="h-full transition-shadow hover:shadow-md">
                                <CardHeader className="pb-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-center gap-3">
                                            <div className="bg-primary/10 text-primary rounded-lg p-2">
                                                <ServiceIcon className="h-4 w-4" />
                                            </div>
                                            <div>
                                                <CardTitle className="text-base leading-snug">
                                                    {service.name}
                                                </CardTitle>
                                                <CardDescription className="mt-0.5 flex items-center gap-2 text-xs">
                                                    <span>
                                                        {
                                                            CATEGORY_LABELS[
                                                                service.category
                                                            ]
                                                        }
                                                    </span>
                                                    {service.critical && (
                                                        <span className="text-foreground/80 font-medium">
                                                            • Critique
                                                        </span>
                                                    )}
                                                </CardDescription>
                                            </div>
                                        </div>

                                        <Badge
                                            variant="outline"
                                            className={`min-w-[7.5rem] gap-1.5 ${meta.badgeClass}`}
                                        >
                                            <span
                                                className={`h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`}
                                            />
                                            {meta.label}
                                        </Badge>
                                    </div>
                                </CardHeader>
                                <CardContent className="pt-0">
                                    <div className="flex items-center justify-between gap-3 text-xs">
                                        <p className="text-muted-foreground">
                                            {service.message}
                                        </p>
                                        <span className="bg-muted text-foreground shrink-0 rounded-md px-2 py-1 font-mono text-[11px]">
                                            {service.latencyMs !== null
                                                ? `${service.latencyMs} ms`
                                                : "N/A"}
                                        </span>
                                    </div>
                                </CardContent>
                            </Card>
                        </motion.div>
                    );
                })}
            </motion.div>

            {/* Panneau Admin : Test Resend & Diagnostics */}
            {mode === "admin" && diagnostics && (
                <>
                    <Separator />
                    <Card>
                        <CardHeader>
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <div className="flex items-center gap-2">
                                    <ShieldCheck className="text-primary h-5 w-5" />
                                    <CardTitle className="text-lg">
                                        Test d&apos;alerte Email (Resend / Gmail
                                        SMTP) &amp; Configuration
                                    </CardTitle>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <Badge
                                        variant={
                                            diagnostics.resendConfigured
                                                ? "default"
                                                : "secondary"
                                        }
                                    >
                                        {diagnostics.resendConfigured
                                            ? "Resend configuré"
                                            : "Resend absent"}
                                    </Badge>
                                    <Badge
                                        variant={
                                            diagnostics.gmailConfigured
                                                ? "default"
                                                : "secondary"
                                        }
                                        className={
                                            diagnostics.gmailConfigured
                                                ? "bg-emerald-600 text-white"
                                                : ""
                                        }
                                    >
                                        {diagnostics.gmailConfigured
                                            ? "Gmail SMTP actif"
                                            : "Gmail SMTP absent"}
                                    </Badge>
                                </div>
                            </div>
                            <CardDescription>
                                Vérifiez la délivrabilité réelle des emails
                                d&apos;avertissement administrateur (cascade
                                Resend → Gmail SMTP). En cas de panne critique,
                                un verrou Redis de 30 minutes évite les envois
                                répétés.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="bg-muted/40 grid gap-3 rounded-lg border p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                                <div>
                                    <span className="text-muted-foreground block">
                                        Expéditeur (EMAIL_FROM)
                                    </span>
                                    <span className="font-mono font-medium">
                                        {diagnostics.emailSender}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-muted-foreground block">
                                        Relais Gmail (GMAIL_USER)
                                    </span>
                                    <span className="font-mono font-medium">
                                        {diagnostics.gmailUser ||
                                            "Non configuré"}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-muted-foreground block">
                                        Destinataire par défaut
                                    </span>
                                    <span className="font-mono font-medium">
                                        {diagnostics.defaultAlertRecipient}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-muted-foreground block">
                                        Environnement / Verrou Redis
                                    </span>
                                    <span className="font-mono font-medium">
                                        {diagnostics.environment} •{" "}
                                        {diagnostics.redisConfigured
                                            ? "Redis actif"
                                            : "Mémoire locale"}
                                    </span>
                                </div>
                            </div>

                            <form
                                onSubmit={handleSendTestAlert}
                                className="flex flex-col gap-3 sm:flex-row"
                            >
                                <Input
                                    type="email"
                                    value={testRecipient}
                                    onChange={(e) =>
                                        setTestRecipient(e.target.value)
                                    }
                                    placeholder="Email destinataire (optionnel)"
                                    aria-label="Adresse email destinataire pour le test email"
                                    className="min-h-[44px] flex-1"
                                />
                                <Button
                                    type="submit"
                                    disabled={
                                        isSendingTest ||
                                        (!diagnostics.resendConfigured &&
                                            !diagnostics.gmailConfigured)
                                    }
                                    className="min-h-[44px] shrink-0 gap-2"
                                >
                                    <Send className="h-4 w-4" />
                                    {isSendingTest
                                        ? "Envoi en cours..."
                                        : "Envoyer un email test"}
                                </Button>
                            </form>

                            {lastTestResult && (
                                <p className="text-xs text-emerald-600 dark:text-emerald-400">
                                    Dernier test envoyé avec succès à{" "}
                                    <span className="font-mono font-medium">
                                        {lastTestResult.recipient}
                                    </span>{" "}
                                    via{" "}
                                    <span className="font-mono font-semibold">
                                        {lastTestResult.provider}
                                    </span>{" "}
                                    depuis{" "}
                                    <span className="font-mono">
                                        {lastTestResult.sender}
                                    </span>{" "}
                                    ({formatTime(lastTestResult.sentAt)}).
                                </p>
                            )}
                        </CardContent>
                    </Card>

                    {/* Console Sécurité & IP Bloquées (24h) */}
                    <Card className="border-amber-500/20">
                        <CardHeader>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <CardTitle className="flex items-center gap-2 text-lg">
                                    <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                                    Sécurité &amp; IP Bloquées (24h)
                                </CardTitle>
                                <div className="flex items-center gap-2">
                                    <Badge
                                        variant={
                                            activeBans.length > 0
                                                ? "destructive"
                                                : "secondary"
                                        }
                                    >
                                        {activeBans.length} blocage
                                        {activeBans.length > 1 ? "s" : ""} actif
                                        {activeBans.length > 1 ? "s" : ""}
                                    </Badge>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => void loadActiveBans()}
                                        disabled={isLoadingBans}
                                        className="gap-1.5"
                                    >
                                        <RefreshCw
                                            className={`h-3.5 w-3.5 ${isLoadingBans ? "animate-spin" : ""}`}
                                        />
                                        Actualiser
                                    </Button>
                                </div>
                            </div>
                            <CardDescription>
                                Liste les adresses IP ou identifiants suspendus
                                24h par le bouclier anti-abus (authentification,
                                formulaires publics, uploads S3). Débloquez un
                                client légitime en un clic.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {activeBans.length === 0 ? (
                                <div className="bg-muted/30 text-muted-foreground flex items-center gap-2 rounded-lg border border-dashed p-4 text-sm">
                                    <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                    Aucun blocage journalier actif actuellement.
                                </div>
                            ) : (
                                <div className="divide-y rounded-lg border">
                                    {activeBans.map((ban) => {
                                        const rowKey = `${ban.scope}:${ban.identifier}`;
                                        const isUnbanning =
                                            unbanningKey === rowKey;
                                        return (
                                            <div
                                                key={rowKey}
                                                className="flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center"
                                            >
                                                <div className="min-w-0 space-y-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <Badge
                                                            variant="outline"
                                                            className="font-mono text-xs"
                                                        >
                                                            {ban.scope}
                                                        </Badge>
                                                        <span className="truncate font-mono text-sm font-medium">
                                                            {ban.identifier}
                                                        </span>
                                                    </div>
                                                    <p className="text-muted-foreground text-xs">
                                                        Temps restant :{" "}
                                                        <span className="font-medium">
                                                            {ban.remainingLabel}
                                                        </span>{" "}
                                                        • Source :{" "}
                                                        <span className="font-mono">
                                                            {ban.source}
                                                        </span>
                                                    </p>
                                                </div>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={isUnbanning}
                                                    onClick={() =>
                                                        void handleUnban(ban)
                                                    }
                                                    className="shrink-0 gap-1.5 border-emerald-500/30 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
                                                >
                                                    <Unlock className="h-3.5 w-3.5" />
                                                    {isUnbanning
                                                        ? "Déblocage..."
                                                        : "Débloquer"}
                                                </Button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </>
            )}

            {/* Pied de page public */}
            {mode === "public" && (
                <div className="text-muted-foreground flex flex-col items-center justify-between gap-2 border-t pt-6 text-center text-xs sm:flex-row sm:text-left">
                    <p>
                        Point de contrôle JSON disponible sur{" "}
                        <code className="bg-muted rounded px-1.5 py-0.5">
                            /api/health
                        </code>
                        .
                    </p>
                    <Link
                        href="/contact"
                        className="text-primary font-medium hover:underline"
                    >
                        Signaler un incident au support HBC Logistique
                    </Link>
                </div>
            )}
        </div>
    );

    if (mode === "public") {
        return (
            <div className="flex min-h-screen flex-col">
                <Header />
                <main className="flex-1">
                    <SectionContainer className="bg-background pt-12 md:pt-16">
                        <div className="mx-auto max-w-5xl">
                            {dashboardContent}
                        </div>
                    </SectionContainer>
                </main>
                <Footer />
            </div>
        );
    }

    return dashboardContent;
}
