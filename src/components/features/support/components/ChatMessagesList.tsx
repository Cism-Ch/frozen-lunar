import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
    Calendar,
    CheckCircle,
    Check,
    Edit3,
    ChevronRight,
    FileText,
    Mail,
    MapPin,
    MessageSquarePlus,
    Phone,
    Truck,
    User,
    UserCheck,
    X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { LocationPicker } from "@/components/features/LocationPicker";
import { safeFormatDate } from "@/lib/date-utils";

import { Message } from "@/lib/support-agent/types";
import { FlowOption, Tutorial } from "@/lib/support-agent/tutorials";
import { QuoteFlowData } from "@/lib/support-agent/quote-flow";
import { ChatItem, ChatLocationWidgetData } from "@/hooks/useSupportChat";

import { ChatMessage } from "../ChatMessage";
import { ChatOptions } from "../ChatOptions";
import { ChatTutorial } from "../ChatTutorial";

interface ChatMessagesListProps {
    items: ChatItem[];
    isLoading: boolean;
    onOptionSelect: (
        option: FlowOption | { label: string; value: string }
    ) => void;
    onLocationSelect?: (address: string) => void;
    messagesEndRef: React.RefObject<HTMLDivElement | null>;
}

export function ChatMessagesList({
    items,
    isLoading,
    onOptionSelect,
    onLocationSelect,
    messagesEndRef,
}: ChatMessagesListProps) {
    return (
        <div className="bg-background/50 flex-1 space-y-4 overflow-y-auto scroll-smooth p-4">
            <AnimatePresence mode="popLayout">
                {items.map((item) => {
                    if (item.type === "message") {
                        return (
                            <ChatMessage
                                key={item.id}
                                message={item.data as Message}
                            />
                        );
                    }
                    if (item.type === "options") {
                        return (
                            <ChatOptions
                                key={item.id}
                                options={item.data as FlowOption[]}
                                onSelect={onOptionSelect}
                                isLoading={isLoading}
                            />
                        );
                    }
                    if (item.type === "tutorial") {
                        return (
                            <ChatTutorial
                                key={item.id}
                                tutorial={item.data as Tutorial}
                            />
                        );
                    }
                    if (item.type === "quote_options") {
                        return (
                            <QuoteOptionsButtons
                                key={item.id}
                                options={
                                    item.data as {
                                        label: string;
                                        value: string;
                                    }[]
                                }
                                onSelect={onOptionSelect}
                                isLoading={isLoading}
                            />
                        );
                    }
                    if (item.type === "quote_location") {
                        return (
                            <ChatLocationCard
                                key={item.id}
                                data={item.data as ChatLocationWidgetData}
                                isLoading={isLoading}
                                onSubmit={(addr) => onLocationSelect?.(addr)}
                            />
                        );
                    }
                    if (item.type === "quote_summary") {
                        return (
                            <QuoteSummaryCard
                                key={item.id}
                                data={item.data as Partial<QuoteFlowData>}
                            />
                        );
                    }
                    if (item.type === "quote_success") {
                        const successData = item.data as { quoteId: string };
                        return (
                            <motion.div
                                key={item.id}
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="mx-4 my-2 flex flex-col items-center gap-3 rounded-2xl border border-green-500/20 bg-green-500/10 p-6"
                            >
                                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-green-500/20">
                                    <CheckCircle className="h-7 w-7 text-green-600 dark:text-green-400" />
                                </div>
                                <div className="text-center">
                                    <p className="mb-1 text-lg font-bold text-green-800 dark:text-green-300">
                                        Devis enregistré !
                                    </p>
                                    <p className="text-sm text-green-700/80 dark:text-green-400/80">
                                        Référence:{" "}
                                        <span className="font-mono font-medium select-all">
                                            {successData.quoteId}
                                        </span>
                                    </p>
                                </div>
                            </motion.div>
                        );
                    }
                    return null;
                })}
            </AnimatePresence>
            <div ref={messagesEndRef} className="h-1" />
        </div>
    );
}

function stripEmojis(text: string): string {
    return text
        .replace(
            /[\p{Emoji_Presentation}\p{Extended_Pictographic}\u200d\uFE0F]/gu,
            ""
        )
        .replace(/^[^\wÀ-ÿ]+\s*/, "")
        .trim();
}

function renderQuoteOptionIcon(value: string) {
    const val = value.toLowerCase();
    if (val === "oui" || val === "confirm" || val === "confirm_feedback") {
        return <Check className="mr-2 h-4 w-4 shrink-0 text-emerald-500" />;
    }
    if (val === "close_chat" || val === "cancel_feedback") {
        return <X className="mr-2 h-4 w-4 shrink-0 text-rose-500" />;
    }
    if (val === "continue_chat") {
        return (
            <MessageSquarePlus className="text-primary mr-2 h-4 w-4 shrink-0" />
        );
    }
    if (val === "use_all_profile_contacts") {
        return <UserCheck className="mr-2 h-4 w-4 shrink-0 text-emerald-600" />;
    }
    if (val === "modifier" || val === "edit") {
        return <Edit3 className="mr-2 h-4 w-4 shrink-0 text-amber-500" />;
    }
    if (val.includes("form") || val === "open_form") {
        return <FileText className="text-primary mr-2 h-4 w-4 shrink-0" />;
    }
    return <ChevronRight className="text-primary/70 mr-2 h-4 w-4 shrink-0" />;
}

function ChatLocationCard({
    data,
    isLoading,
    onSubmit,
}: {
    data: ChatLocationWidgetData;
    isLoading: boolean;
    onSubmit: (address: string) => void;
}) {
    const [address, setAddress] = useState(data.defaultValue || "");
    const [submitted, setSubmitted] = useState(false);

    const handleConfirm = (selected?: string) => {
        const finalAddr = (selected ?? address).trim();
        if (finalAddr.length < 5 || isLoading || submitted) return;
        setAddress(finalAddr);
        setSubmitted(true);
        onSubmit(finalAddr);
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-card border-border/80 space-y-3 rounded-2xl border p-3.5 shadow-sm"
        >
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wide uppercase">
                <MapPin className="text-primary h-4 w-4 shrink-0" />
                <span>
                    {data.step === "pickup"
                        ? "Point de chargement (départ)"
                        : "Point de livraison (arrivée)"}
                </span>
            </div>

            {data.savedAddresses.length > 0 && !submitted && (
                <div className="space-y-1.5">
                    <p className="text-muted-foreground text-[11px] font-medium">
                        Adresses enregistrées / rapides :
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                        {data.savedAddresses.map((item) => (
                            <button
                                key={`${item.label}-${item.address}`}
                                type="button"
                                disabled={isLoading}
                                onClick={() => handleConfirm(item.address)}
                                className="border-border bg-muted/40 hover:border-primary/50 hover:bg-primary/10 inline-flex min-h-[34px] max-w-full items-center gap-1 rounded-lg border px-2.5 py-1 text-left text-xs font-medium transition-colors"
                            >
                                <MapPin className="text-primary h-3 w-3 shrink-0" />
                                <span className="truncate">{item.label}</span>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {submitted ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{address}</span>
                </div>
            ) : (
                <>
                    <LocationPicker
                        value={address}
                        onChange={setAddress}
                        placeholder={data.placeholder}
                    />
                    <Button
                        type="button"
                        size="sm"
                        disabled={isLoading || address.trim().length < 5}
                        onClick={() => handleConfirm()}
                        className="min-h-[40px] w-full gap-1.5 rounded-xl font-semibold"
                    >
                        <Check className="h-4 w-4" />
                        Valider cette localisation
                    </Button>
                </>
            )}
        </motion.div>
    );
}

function QuoteSummaryCard({ data }: { data: Partial<QuoteFlowData> }) {
    const formattedDate = data.transportDate
        ? safeFormatDate(data.transportDate, "dd MMM yyyy")
        : "Non spécifiée";

    const info = data.supplementaryInfo;
    const technicalRows: Array<{ label: string; value: string }> = [];
    if (info) {
        if (info.materialType)
            technicalRows.push({
                label: "Matériau",
                value: String(info.materialType),
            });
        if (info.containerSize)
            technicalRows.push({
                label: "Taille",
                value: String(info.containerSize),
            });
        if (info.containerType)
            technicalRows.push({
                label: "Type",
                value: String(info.containerType),
            });
        if (info.weight)
            technicalRows.push({ label: "Poids", value: String(info.weight) });
        if (info.dimensions)
            technicalRows.push({
                label: "Dimensions",
                value: String(info.dimensions),
            });
        if (info.accessInfo)
            technicalRows.push({
                label: "Accès",
                value: String(info.accessInfo),
            });
        if (info.specialRequirements)
            technicalRows.push({
                label: "Précisions",
                value: String(info.specialRequirements),
            });
    }

    return (
        <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-card border-primary/25 overflow-hidden rounded-2xl border shadow-sm"
        >
            <div className="bg-[#001F3D] px-4 py-2.5 text-white">
                <p className="text-xs font-bold tracking-wider uppercase">
                    Récapitulatif de votre devis
                </p>
            </div>
            <div className="divide-border/50 divide-y px-4 py-2 text-xs">
                <div className="flex items-start gap-2.5 py-2">
                    <Truck className="text-primary mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <div className="min-w-0">
                        <span className="text-muted-foreground block text-[10px] uppercase">
                            Marchandise
                        </span>
                        <span className="font-semibold">
                            {data.itemType || "Non spécifié"}
                        </span>
                    </div>
                </div>
                <div className="flex items-start gap-2.5 py-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <div className="min-w-0">
                        <span className="text-muted-foreground block text-[10px] uppercase">
                            Départ
                        </span>
                        <span className="font-medium break-words">
                            {data.pickup || "Non spécifié"}
                        </span>
                    </div>
                </div>
                <div className="flex items-start gap-2.5 py-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                    <div className="min-w-0">
                        <span className="text-muted-foreground block text-[10px] uppercase">
                            Arrivée
                        </span>
                        <span className="font-medium break-words">
                            {data.dropoff || "Non spécifié"}
                        </span>
                    </div>
                </div>
                <div className="flex items-start gap-2.5 py-2">
                    <Calendar className="text-primary mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <div>
                        <span className="text-muted-foreground block text-[10px] uppercase">
                            Date souhaitée
                        </span>
                        <span className="font-medium">{formattedDate}</span>
                    </div>
                </div>
                <div className="grid grid-cols-1 gap-1.5 py-2">
                    <div className="flex items-center gap-2">
                        <User className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
                        <span className="font-medium">
                            {data.fullName || "Non spécifié"}
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        <Mail className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
                        <span className="truncate font-mono text-[11px]">
                            {data.email || "Non spécifié"}
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        <Phone className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
                        <span className="font-mono text-[11px]">
                            {data.phone || "Non spécifié"}
                        </span>
                    </div>
                </div>
                {technicalRows.length > 0 && (
                    <div className="space-y-1 py-2">
                        <span className="text-muted-foreground block text-[10px] uppercase">
                            Détails techniques
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                            {technicalRows.map((row) => (
                                <span
                                    key={row.label}
                                    className="bg-muted rounded-md px-2 py-0.5 text-[11px]"
                                >
                                    <span className="text-muted-foreground">
                                        {row.label} :
                                    </span>{" "}
                                    <span className="font-medium">
                                        {row.value}
                                    </span>
                                </span>
                            ))}
                        </div>
                    </div>
                )}
                {data.userNotes && (
                    <div className="flex items-start gap-2 py-2">
                        <FileText className="text-muted-foreground mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="text-muted-foreground break-words">
                            {data.userNotes}
                        </span>
                    </div>
                )}
            </div>
        </motion.div>
    );
}

// Local Helper Component for Quote Options
function QuoteOptionsButtons({
    options,
    onSelect,
    isLoading,
}: {
    options: { label: string; value: string }[];
    onSelect: (option: { label: string; value: string }) => void;
    isLoading: boolean;
}) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="ml-auto flex w-full max-w-[90%] flex-col gap-2 sm:ml-0"
        >
            {options.map((option, index) => (
                <motion.div
                    key={option.value}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.05 }}
                >
                    <Button
                        variant="outline"
                        onClick={() => onSelect(option)}
                        disabled={isLoading}
                        className={cn(
                            "h-auto w-full justify-start rounded-xl px-4 py-3 text-left",
                            "bg-background hover:bg-primary/5 hover:border-primary/40",
                            "border-input/60 shadow-2xs",
                            "transition-all duration-200 active:scale-[0.98]",
                            "group touch-manipulation"
                        )}
                    >
                        {renderQuoteOptionIcon(option.value)}
                        <span className="text-sm font-medium">
                            {stripEmojis(option.label)}
                        </span>
                    </Button>
                </motion.div>
            ))}
        </motion.div>
    );
}
