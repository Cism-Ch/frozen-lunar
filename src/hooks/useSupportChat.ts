import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Message, QuickReply } from "@/lib/support-agent/types";
import { AGENT_CONFIG } from "@/lib/support-agent/config";
import {
    generateMockResponse,
    createMessage,
    createTypingMessage,
    getCurrentQuickReplies,
    resetConversation,
} from "@/lib/support-agent/mock-responses";
import {
    FlowOption,
    getTutorial,
    getContextualQuickReplies,
    Tutorial,
} from "@/lib/support-agent/tutorials";
import {
    QuoteFlowData,
    QuoteFlowState,
    startQuoteFlow,
    processFlowAnswer,
    applyProfileContactsToFlow,
    getStepMessage,
    getStepOptions,
    createInitialFlowState,
} from "@/lib/support-agent/quote-flow";
import { toast } from "sonner";
import { createQuoteAction } from "@/app/actions/quote-management";
import { getClientDashboardAction } from "@/app/actions/client-space-actions";
import {
    getAiStatusAction,
    generateSupportAiAction,
    lookupSupportQuoteAction,
} from "@/app/actions/ai-actions";
import {
    submitChatFeedbackAction,
    type FeedbackLabelValue,
} from "@/app/actions/feedback-actions";
import { logger } from "@/lib/logger";

export interface ChatLocationWidgetData {
    step: "pickup" | "dropoff";
    placeholder: string;
    defaultValue?: string;
    savedAddresses: Array<{ label: string; address: string }>;
}

interface ClientPrefillProfile {
    fullName: string;
    email: string;
    phone: string;
    defaultPickup: string | null;
    defaultDropoff: string | null;
    savedAddresses: Array<{ label: string; address: string }>;
}

export interface ChatItem {
    type:
        | "message"
        | "options"
        | "tutorial"
        | "quote_options"
        | "quote_location"
        | "quote_summary"
        | "quote_success";
    data:
        | Message
        | FlowOption[]
        | Tutorial
        | { label: string; value: string }[]
        | ChatLocationWidgetData
        | Partial<QuoteFlowData>
        | { quoteId: string };
    id: string;
}

export function useSupportChat(onClose: () => void) {
    const router = useRouter();
    const [chatItems, setChatItems] = useState<ChatItem[]>([
        {
            type: "message",
            data: AGENT_CONFIG.welcomeMessage,
            id: "welcome",
        },
    ]);
    const [isLoading, setIsLoading] = useState(false);
    const [aiAvailable, setAiAvailable] = useState(true);
    const [activeMode, setActiveMode] = useState<"ai" | "robot">("ai");
    const [aiMode, setAiMode] = useState<
        "gemini" | "openrouter" | "resilient_local"
    >("gemini");
    const [currentQuickReplies, setCurrentQuickReplies] = useState<
        QuickReply[]
    >(AGENT_CONFIG.quickReplies);
    const [quoteFlowState, setQuoteFlowState] = useState<QuoteFlowState>(
        createInitialFlowState()
    );
    const [pendingFeedback, setPendingFeedback] = useState<{
        label: FeedbackLabelValue;
        tags: string[];
        summary: string;
        sentiment: "positive" | "neutral" | "negative";
        rawMessage: string;
    } | null>(null);
    const [prefillProfile, setPrefillProfile] =
        useState<ClientPrefillProfile | null>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    // Initialisation dynamique du statut de l'IA (Mode IA Cloud vs Mode Robot)
    useEffect(() => {
        let isMounted = true;
        getAiStatusAction()
            .then((res) => {
                if (isMounted && res.data?.isAvailable) {
                    setAiAvailable(true);
                    setActiveMode("ai");
                    setAiMode(res.data.mode);
                } else if (isMounted) {
                    setAiAvailable(false);
                    setActiveMode("robot");
                    setAiMode("resilient_local");
                }
            })
            .catch(() => {
                if (isMounted) {
                    setAiAvailable(false);
                    setActiveMode("robot");
                    setAiMode("resilient_local");
                }
            });
        return () => {
            isMounted = false;
        };
    }, []);

    const toggleChatMode = () => {
        if (!aiAvailable) return;
        setActiveMode((prev) => {
            const next = prev === "ai" ? "robot" : "ai";
            setAiMode(next === "robot" ? "resilient_local" : "gemini");
            return next;
        });
    };

    // Auto-scroll logic
    const scrollToBottom = () => {
        if (messagesEndRef.current) {
            messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
        }
    };

    useEffect(() => {
        scrollToBottom();
    }, [chatItems]);

    // Reset when modal closes is handled by parent or effect in component,
    // but here we provide a restart method.

    const restartChat = () => {
        resetConversation();
        setChatItems([
            {
                type: "message",
                data: AGENT_CONFIG.welcomeMessage,
                id: "welcome",
            },
        ]);
        setCurrentQuickReplies(AGENT_CONFIG.quickReplies);
        setQuoteFlowState(createInitialFlowState());
    };

    const addTypingThenMessage = async (content: string, delay = 800) => {
        const typingMessage = createTypingMessage();
        setChatItems((prev) => [
            ...prev,
            { type: "message", data: typingMessage, id: typingMessage.id },
        ]);

        await new Promise((resolve) => setTimeout(resolve, delay));

        setChatItems((prev) => {
            const filtered = prev.filter(
                (item) =>
                    !(
                        item.type === "message" &&
                        (item.data as Message).isTyping
                    )
            );
            const assistantMessage = createMessage(content, "assistant");
            return [
                ...filtered,
                {
                    type: "message",
                    data: assistantMessage,
                    id: assistantMessage.id,
                },
            ];
        });
    };

    const pushStepWidgets = (
        state: QuoteFlowState,
        profile: ClientPrefillProfile | null
    ) => {
        if (state.currentStep === "pickup" || state.currentStep === "dropoff") {
            const isPickup = state.currentStep === "pickup";
            const savedList: Array<{ label: string; address: string }> = [];
            if (isPickup && profile?.defaultPickup) {
                savedList.push({
                    label: "Départ par défaut",
                    address: profile.defaultPickup,
                });
            }
            if (!isPickup && profile?.defaultDropoff) {
                savedList.push({
                    label: "Livraison par défaut",
                    address: profile.defaultDropoff,
                });
            }
            if (profile?.savedAddresses?.length) {
                for (const addr of profile.savedAddresses.slice(0, 4)) {
                    if (!savedList.some((s) => s.address === addr.address)) {
                        savedList.push(addr);
                    }
                }
            }
            if (savedList.length === 0) {
                savedList.push(
                    {
                        label: "Port Autonome d'Abidjan",
                        address: "Port Autonome d'Abidjan, Vridi, Abidjan",
                    },
                    {
                        label: "Zone Industrielle Yopougon",
                        address: "Zone Industrielle de Yopougon, Abidjan",
                    }
                );
            }

            setChatItems((prev) => [
                ...prev,
                {
                    type: "quote_location",
                    data: {
                        step: state.currentStep as "pickup" | "dropoff",
                        placeholder: isPickup
                            ? "Rechercher le lieu de départ ou ouvrir la carte..."
                            : "Rechercher le lieu d'arrivée ou ouvrir la carte...",
                        defaultValue: isPickup
                            ? profile?.defaultPickup || ""
                            : profile?.defaultDropoff || "",
                        savedAddresses: savedList,
                    },
                    id: `quote_loc_${state.currentStep}_${Date.now()}`,
                },
            ]);
            return;
        }

        if (state.currentStep === "date") {
            setChatItems((prev) => [
                ...prev,
                {
                    type: "quote_options",
                    data: [
                        { label: "Demain", value: "demain" },
                        { label: "Dans 3 jours", value: "dans 3 jours" },
                        { label: "Dans 1 semaine", value: "dans 1 semaine" },
                    ],
                    id: `quote_date_${Date.now()}`,
                },
            ]);
            return;
        }

        if (state.currentStep === "contact_name" && profile) {
            const opts: { label: string; value: string }[] = [];
            if (profile.fullName && profile.email && profile.phone) {
                opts.push({
                    label: `Utiliser mon profil (${profile.fullName} • ${profile.phone})`,
                    value: "use_all_profile_contacts",
                });
            }
            if (profile.fullName) {
                opts.push({
                    label: `Nom uniquement : ${profile.fullName}`,
                    value: profile.fullName,
                });
            }
            if (opts.length > 0) {
                setChatItems((prev) => [
                    ...prev,
                    {
                        type: "quote_options",
                        data: opts,
                        id: `quote_name_${Date.now()}`,
                    },
                ]);
            }
            return;
        }

        if (state.currentStep === "contact_email" && profile?.email) {
            setChatItems((prev) => [
                ...prev,
                {
                    type: "quote_options",
                    data: [
                        {
                            label: `Utiliser : ${profile.email}`,
                            value: profile.email,
                        },
                    ],
                    id: `quote_email_${Date.now()}`,
                },
            ]);
            return;
        }

        if (state.currentStep === "contact_phone" && profile?.phone) {
            setChatItems((prev) => [
                ...prev,
                {
                    type: "quote_options",
                    data: [
                        {
                            label: `Utiliser : ${profile.phone}`,
                            value: profile.phone,
                        },
                    ],
                    id: `quote_phone_${Date.now()}`,
                },
            ]);
            return;
        }

        if (state.currentStep === "confirm") {
            setChatItems((prev) => [
                ...prev,
                {
                    type: "quote_summary",
                    data: state.data,
                    id: `quote_summary_${Date.now()}`,
                },
            ]);
        }

        const options = getStepOptions(state);
        if (options) {
            setChatItems((prev) => [
                ...prev,
                {
                    type: "quote_options",
                    data: options,
                    id: `quote_opts_${Date.now()}`,
                },
            ]);
        }
    };

    const handleStartQuoteFlow = async (guided: boolean) => {
        if (guided) {
            // Pré-chargement discret du profil client connecté pour l'auto-remplissage
            let loadedProfile = prefillProfile;
            if (!loadedProfile) {
                try {
                    const dashRes = await getClientDashboardAction();
                    if (dashRes.data) {
                        loadedProfile = {
                            fullName:
                                dashRes.data.profile?.companyName ||
                                dashRes.data.user.name ||
                                "",
                            email: dashRes.data.user.email || "",
                            phone: dashRes.data.profile?.phone || "",
                            defaultPickup:
                                dashRes.data.profile?.defaultPickup ?? null,
                            defaultDropoff:
                                dashRes.data.profile?.defaultDropoff ?? null,
                            savedAddresses:
                                dashRes.data.profile?.savedAddresses ?? [],
                        };
                        setPrefillProfile(loadedProfile);
                    }
                } catch {
                    // Visiteur non connecté : parcours standard sans pré-remplissage
                }
            }

            const newState = startQuoteFlow();
            setQuoteFlowState(newState);

            await addTypingThenMessage(getStepMessage(newState), 450);
            pushStepWidgets(newState, loadedProfile);
        } else {
            // Redirect to form
            await addTypingThenMessage(
                "Je vous redirige vers notre formulaire de devis complet en ligne."
            );
            setChatItems((prev) => [
                ...prev,
                {
                    type: "quote_options",
                    data: [
                        {
                            label: "Ouvrir le formulaire de devis",
                            value: "open_form",
                        },
                    ],
                    id: `form_link_${Date.now()}`,
                },
            ]);
        }
    };

    const handleQuoteFlowAnswer = async (answer: string) => {
        const userMessage = createMessage(answer, "user");
        setChatItems((prev) => [
            ...prev,
            { type: "message", data: userMessage, id: userMessage.id },
        ]);
        setIsLoading(true);

        await new Promise((resolve) => setTimeout(resolve, 300));

        const { newState, complete, cancelled, error } = processFlowAnswer(
            quoteFlowState,
            answer
        );
        setQuoteFlowState(newState);

        if (cancelled) {
            await addTypingThenMessage(
                "Parcours devis annulé. Je reste disponible si vous avez d'autres questions ou souhaitez reprendre plus tard."
            );
            setCurrentQuickReplies(AGENT_CONFIG.quickReplies);
            setIsLoading(false);
            return;
        }

        if (error) {
            await addTypingThenMessage(error);
            setIsLoading(false);
            return;
        }

        if (complete) {
            try {
                const data = newState.data;
                const result = await createQuoteAction({
                    clientName: data.fullName || "",
                    email: data.email || "",
                    phone: data.phone || "",
                    itemType: data.itemType || "",
                    pickupLocation: data.pickup || "",
                    dropoffLocation: data.dropoff || "",
                    transportDate:
                        data.transportDate || new Date().toISOString(),
                    userNotes: data.userNotes,
                    supplementaryInfo: data.supplementaryInfo as
                        Record<string, unknown> | undefined,
                    source: "chat",
                });

                if (!result.success || !result.quote) {
                    throw new Error(
                        result.error || "Erreur lors de la création du devis"
                    );
                }

                const quoteRef = result.quote.trackingCode || result.quote.id;

                setChatItems((prev) => [
                    ...prev,
                    {
                        type: "quote_success",
                        data: { quoteId: quoteRef },
                        id: `success_${Date.now()}`,
                    },
                ]);

                await addTypingThenMessage(
                    `Votre demande de devis (${quoteRef}) a bien été transmise à notre équipe d'exploitation. Nous reviendrons vers vous sous 24h ouvrées avec votre offre personnalisée.\n\nAvez-vous d'autres questions ou préoccupations, ou souhaitez-vous clôturer cette discussion ?`,
                    500
                );

                setChatItems((prev) => [
                    ...prev,
                    {
                        type: "quote_options",
                        data: [
                            {
                                label: "Oui, clôturer la discussion",
                                value: "close_chat",
                            },
                            {
                                label: "J'ai une autre question",
                                value: "continue_chat",
                            },
                        ],
                        id: `quote_closing_${Date.now()}`,
                    },
                ]);

                toast.success("Devis créé avec succès !");
            } catch (error: unknown) {
                logger.error("Error creating quote in support chat", error);
                await addTypingThenMessage(
                    "Une erreur s'est produite lors de l'enregistrement. Veuillez réessayer ou utiliser notre formulaire en ligne."
                );
            }
        } else {
            await addTypingThenMessage(getStepMessage(newState), 400);
            pushStepWidgets(newState, prefillProfile);
        }

        setIsLoading(false);
    };

    const sendMessage = async (content: string) => {
        if (!content.trim() || isLoading) return;

        if (quoteFlowState.isActive) {
            await handleQuoteFlowAnswer(content);
            return;
        }

        const lowerContent = content.toLowerCase();
        // En Mode Secours Robot uniquement, on propose directement le parcours devis sur mots-clés.
        // En Mode IA normal, on laisse l'assistant IA dialoguer chaleureusement avec le client.
        if (
            activeMode === "robot" &&
            (lowerContent.includes("devis") ||
                lowerContent.includes("prix") ||
                lowerContent.includes("tarif"))
        ) {
            const userMessage = createMessage(content, "user");
            setChatItems((prev) => [
                ...prev,
                { type: "message", data: userMessage, id: userMessage.id },
            ]);
            setIsLoading(true);

            await addTypingThenMessage(
                "Je peux vous aider à configurer votre demande de devis étape par étape.\n\nComment souhaitez-vous procéder ?"
            );

            setChatItems((prev) => [
                ...prev,
                {
                    type: "quote_options",
                    data: [
                        {
                            label: "Création guidée (questions pas à pas)",
                            value: "guided",
                        },
                        {
                            label: "Remplir le formulaire en ligne",
                            value: "manual",
                        },
                    ],
                    id: `quote_choice_${Date.now()}`,
                },
            ]);

            setIsLoading(false);
            return;
        }

        const userMessage = createMessage(content, "user");
        setChatItems((prev) => [
            ...prev,
            { type: "message", data: userMessage, id: userMessage.id },
        ]);
        setIsLoading(true);

        const typingMessage = createTypingMessage();
        setChatItems((prev) => [
            ...prev,
            { type: "message", data: typingMessage, id: typingMessage.id },
        ]);

        try {
            let handledByAi = false;

            // Tier 1 : Mode IA (Gemini 2.5 Flash -> fallback OpenRouter) si actif
            if (activeMode === "ai") {
                try {
                    const history = chatItems
                        .filter(
                            (item): item is ChatItem & { data: Message } =>
                                item.type === "message" &&
                                !(item.data as Message).isTyping
                        )
                        .map((item) => ({
                            role:
                                item.data.role === "assistant"
                                    ? ("assistant" as const)
                                    : ("user" as const),
                            content: item.data.content,
                        }));

                    const aiResult = await generateSupportAiAction({
                        message: content,
                        history,
                    });

                    if (aiResult.data) {
                        handledByAi = true;
                        setAiMode(aiResult.data.source);

                        setChatItems((prev) =>
                            prev.filter(
                                (item) =>
                                    !(
                                        item.type === "message" &&
                                        (item.data as Message).isTyping
                                    )
                            )
                        );

                        const assistantMessage = createMessage(
                            aiResult.data.message,
                            "assistant",
                            aiResult.data.category,
                            aiResult.data.sentiment
                        );

                        setChatItems((prev) => [
                            ...prev,
                            {
                                type: "message",
                                data: assistantMessage,
                                id: assistantMessage.id,
                            },
                        ]);

                        if (aiResult.data.tutorialId) {
                            const tutorial = getTutorial(
                                aiResult.data.tutorialId
                            );
                            if (tutorial) {
                                setChatItems((prev) => [
                                    ...prev,
                                    {
                                        type: "tutorial",
                                        data: tutorial,
                                        id: `tutorial_${Date.now()}`,
                                    },
                                ]);
                            }
                        }

                        if (aiResult.data.feedbackCandidate) {
                            setPendingFeedback({
                                ...aiResult.data.feedbackCandidate,
                                rawMessage: content,
                            });
                            setChatItems((prev) => [
                                ...prev,
                                {
                                    type: "quote_options",
                                    data: [
                                        {
                                            label: "Oui, transmettre mon avis à l'équipe",
                                            value: "confirm_feedback",
                                        },
                                        {
                                            label: "Non merci, pas besoin",
                                            value: "cancel_feedback",
                                        },
                                    ],
                                    id: `feedback_confirm_${Date.now()}`,
                                },
                            ]);
                        }

                        if (
                            aiResult.data.suggestedAction === "start_quote_flow"
                        ) {
                            setChatItems((prev) => [
                                ...prev,
                                {
                                    type: "quote_options",
                                    data: [
                                        {
                                            label: "Création guidée (questions pas à pas)",
                                            value: "guided",
                                        },
                                        {
                                            label: "Remplir le formulaire en ligne",
                                            value: "manual",
                                        },
                                    ],
                                    id: `quote_choice_${Date.now()}`,
                                },
                            ]);
                        }

                        // Si l'IA détecte un besoin d'escalade, on suggère un contact humain immédiat
                        if (aiResult.data.shouldEscalate) {
                            setCurrentQuickReplies([
                                {
                                    id: "contact_human_urgent",
                                    label: "Parler à un conseiller",
                                    text: "Je souhaite contacter un conseiller humain",
                                    category: "general",
                                },
                                {
                                    id: "quote_help",
                                    label: "Demander un devis",
                                    text: "Je souhaite obtenir un devis pour mon transport",
                                    category: "quote",
                                },
                            ]);
                        } else if (aiResult.data.category === "transport") {
                            setCurrentQuickReplies(
                                getContextualQuickReplies("afterTrackingHelp")
                            );
                        }
                    }
                } catch (aiErr: unknown) {
                    logger.warn(
                        "Échec Mode IA cloud, basculement automatique vers le Mode Robot",
                        { error: String(aiErr) }
                    );
                }
            }

            // Tier 2 : Mode Robot de secours (avec vérification réelle en base pour les références HBC-...)
            if (!handledByAi) {
                if (!aiAvailable) {
                    setActiveMode("robot");
                    setAiMode("resilient_local");
                }

                // Vérification réelle en base PostgreSQL si référence HBC-... + email/téléphone présents
                const recentUserTexts = [
                    content,
                    ...chatItems
                        .filter(
                            (item): item is ChatItem & { data: Message } =>
                                item.type === "message" &&
                                (item.data as Message).role === "user"
                        )
                        .slice(-5)
                        .reverse()
                        .map((item) => item.data.content),
                ];
                let detectedRef: string | null = null;
                let detectedContact: string | null = null;
                for (const txt of recentUserTexts) {
                    if (!detectedRef) {
                        const m = txt.match(
                            /hbc[-\s]?[0-9a-zA-Z]+(?:-[0-9a-zA-Z]+)*/i
                        );
                        if (m)
                            detectedRef = m[0]
                                .toUpperCase()
                                .replace(/\s+/g, "-");
                    }
                    if (!detectedContact) {
                        const em = txt.match(
                            /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/
                        );
                        if (em) {
                            detectedContact = em[0].trim();
                        } else {
                            const ph = txt.match(/(?:\+?\d[\d\s.-]{7,18}\d)/);
                            if (ph && ph[0].replace(/\D/g, "").length >= 8) {
                                detectedContact = ph[0].trim();
                            }
                        }
                    }
                    if (detectedRef && detectedContact) break;
                }

                if (detectedRef && detectedContact) {
                    const lookupRes = await lookupSupportQuoteAction({
                        reference: detectedRef,
                        emailOrPhone: detectedContact,
                    });

                    setChatItems((prev) =>
                        prev.filter(
                            (item) =>
                                !(
                                    item.type === "message" &&
                                    (item.data as Message).isTyping
                                )
                        )
                    );

                    const lookupMessage = lookupRes.data
                        ? `Voici le statut vérifié de votre dossier **${lookupRes.data.reference}** :\n\n• **Statut :** ${lookupRes.data.statusLabel}\n• **Prestation :** ${lookupRes.data.itemType}\n• **Trajet :** ${lookupRes.data.pickupLocation} → ${lookupRes.data.dropoffLocation}\n• **Date prévue :** ${lookupRes.data.transportDate}`
                        : `Je n'ai pas pu confirmer le dossier **${detectedRef}** : ${lookupRes.error || "référence introuvable ou coordonnées non concordantes."}\n\nVérifiez votre code de suivi ou contactez directement notre équipe pour une assistance immédiate.`;

                    const assistantMessage = createMessage(
                        lookupMessage,
                        "assistant",
                        "transport",
                        lookupRes.data ? "positive" : "neutral"
                    );
                    setChatItems((prev) => [
                        ...prev,
                        {
                            type: "message",
                            data: assistantMessage,
                            id: assistantMessage.id,
                        },
                    ]);
                    setCurrentQuickReplies(
                        getContextualQuickReplies("afterTrackingHelp")
                    );
                    return;
                }

                const response = await generateMockResponse(content);

                setChatItems((prev) =>
                    prev.filter(
                        (item) =>
                            !(
                                item.type === "message" &&
                                (item.data as Message).isTyping
                            )
                    )
                );

                const assistantMessage = createMessage(
                    response.message,
                    "assistant",
                    response.category,
                    response.sentiment
                );
                setChatItems((prev) => [
                    ...prev,
                    {
                        type: "message",
                        data: assistantMessage,
                        id: assistantMessage.id,
                    },
                ]);

                if (response.options && response.options.length > 0) {
                    setChatItems((prev) => [
                        ...prev,
                        {
                            type: "options",
                            data: response.options!,
                            id: `options_${Date.now()}`,
                        },
                    ]);
                }

                if (response.showTutorial && response.tutorialContent) {
                    const tutorialId =
                        response.tutorialId ||
                        response.options?.find((o) => o.tutorialId)
                            ?.tutorialId ||
                        (response.category === "transport"
                            ? "track-transport"
                            : undefined);
                    if (tutorialId) {
                        const tutorial = getTutorial(tutorialId);
                        if (tutorial) {
                            setChatItems((prev) => [
                                ...prev,
                                {
                                    type: "tutorial",
                                    data: tutorial,
                                    id: `tutorial_${Date.now()}`,
                                },
                            ]);
                        }
                    }
                }

                if (response.quickReplyContext) {
                    setCurrentQuickReplies(getCurrentQuickReplies());
                }
            }
        } catch (error: unknown) {
            // Tier 3 : Filet de sécurité absolu en cas d'exception imprévue
            logger.error(
                "Erreur critique support chat (Tier 3 de secours activé)",
                error
            );
            setChatItems((prev) => {
                const filtered = prev.filter(
                    (item) =>
                        !(
                            item.type === "message" &&
                            (item.data as Message).isTyping
                        )
                );
                const errorMessage = createMessage(
                    "Nos conseillers restent disponibles directement par téléphone ou via notre formulaire de devis en ligne.",
                    "assistant"
                );
                return [
                    ...filtered,
                    {
                        type: "message",
                        data: errorMessage,
                        id: errorMessage.id,
                    },
                ];
            });
        } finally {
            setIsLoading(false);
        }
    };

    const handleOptionSelect = (
        option: FlowOption | { label: string; value: string }
    ) => {
        // Narrowing type
        const val = "value" in option ? option.value : option.label;
        const label = option.label;

        // Check for post-quote closing confirmation
        if (val === "close_chat") {
            const userMessage = createMessage(label, "user");
            setChatItems((prev) => [
                ...prev,
                { type: "message", data: userMessage, id: userMessage.id },
            ]);
            void addTypingThenMessage(
                "Merci pour votre confiance ! Toute l'équipe HBC Logistique reste à votre disposition. À très bientôt !",
                350
            ).then(() => {
                setTimeout(() => onClose(), 900);
            });
            return;
        } else if (val === "continue_chat") {
            const userMessage = createMessage(label, "user");
            setChatItems((prev) => [
                ...prev,
                { type: "message", data: userMessage, id: userMessage.id },
            ]);
            setQuoteFlowState(createInitialFlowState());
            setCurrentQuickReplies(AGENT_CONFIG.quickReplies);
            void addTypingThenMessage(
                "Avec plaisir ! Quelle autre question ou préoccupation puis-je traiter pour vous ?",
                350
            );
            return;
        } else if (val === "use_all_profile_contacts" && prefillProfile) {
            const userMessage = createMessage(label, "user");
            setChatItems((prev) => [
                ...prev,
                { type: "message", data: userMessage, id: userMessage.id },
            ]);
            const nextState = applyProfileContactsToFlow(quoteFlowState, {
                fullName: prefillProfile.fullName,
                email: prefillProfile.email,
                phone: prefillProfile.phone,
            });
            setQuoteFlowState(nextState);
            setIsLoading(true);
            void addTypingThenMessage(getStepMessage(nextState), 350).then(
                () => {
                    pushStepWidgets(nextState, prefillProfile);
                    setIsLoading(false);
                }
            );
            return;
        }

        // Check for feedback confirmation options
        if (val === "confirm_feedback") {
            const userMessage = createMessage(label, "user");
            setChatItems((prev) => [
                ...prev,
                { type: "message", data: userMessage, id: userMessage.id },
            ]);
            if (pendingFeedback) {
                const toSave = pendingFeedback;
                setPendingFeedback(null);
                setIsLoading(true);
                void submitChatFeedbackAction({
                    label: toSave.label,
                    tags: toSave.tags,
                    sentiment: toSave.sentiment,
                    summary: toSave.summary,
                    rawMessage: toSave.rawMessage,
                    source: "support_chat",
                })
                    .then(async (res) => {
                        if (res.data) {
                            const tagsStr =
                                res.data.tags.length > 0
                                    ? ` (${res.data.tags.map((t) => `#${t}`).join(" ")})`
                                    : "";
                            await addTypingThenMessage(
                                `Merci beaucoup ! Votre retour a bien été transmis à notre équipe d'administration sous la catégorie **${res.data.label}**${tagsStr}.`
                            );
                            toast.success("Avis transmis à l'équipe HBC");
                        } else {
                            await addTypingThenMessage(
                                res.error ||
                                    "Je n'ai pas pu enregistrer votre avis pour le moment, mais notre équipe reste joignable depuis la page Contact."
                            );
                        }
                    })
                    .finally(() => setIsLoading(false));
            }
            return;
        } else if (val === "cancel_feedback") {
            const userMessage = createMessage(label, "user");
            setChatItems((prev) => [
                ...prev,
                { type: "message", data: userMessage, id: userMessage.id },
            ]);
            setPendingFeedback(null);
            void addTypingThenMessage(
                "Entendu, je n'enregistre pas ce message. Je reste à votre écoute si je peux vous aider pour autre chose !"
            );
            return;
        }

        // Check for quote specific options
        if (val === "guided") {
            const userMessage = createMessage(label, "user");
            setChatItems((prev) => [
                ...prev,
                { type: "message", data: userMessage, id: userMessage.id },
            ]);
            handleStartQuoteFlow(true);
        } else if (val === "manual" || val === "open_form") {
            const userMessage = createMessage(label, "user");
            setChatItems((prev) => [
                ...prev,
                { type: "message", data: userMessage, id: userMessage.id },
            ]);
            onClose();
            router.push("/devis");
        } else if ("value" in option && option.value) {
            // It's a quote flow answer or simple option with value
            // If we are in quote flow or if the value matches a known quote flow answer
            if (quoteFlowState.isActive) {
                handleQuoteFlowAnswer(val);
            } else {
                // Regular option select that acts as sending a message
                sendMessage(label);
            }
        } else {
            sendMessage(label);
        }
    };

    // Compatibility wrapper for components that expect specific types
    const handleFlowOptionSelect = (option: FlowOption) =>
        sendMessage(option.label);
    const handleQuoteOptionSelect = (option: {
        label: string;
        value: string;
    }) => handleOptionSelect(option);

    return {
        chatItems,
        isLoading,
        aiMode,
        activeMode,
        aiAvailable,
        toggleChatMode,
        currentQuickReplies,
        quoteFlowState,
        messagesEndRef,
        sendMessage,
        restartChat,
        handleOptionSelect,
        handleLocationSelect: handleQuoteFlowAnswer,
        handleFlowOptionSelect,
        handleQuoteOptionSelect,
        setQuoteFlowState,
        setChatItems,
        setCurrentQuickReplies,
    };
}
