"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
    Truck,
    Mail,
    Phone,
    MapPin,
    Facebook,
    Linkedin,
    Instagram,
    Loader2,
    CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { COMPANY_CONFIG } from "@/lib/company-config";
import { subscribeNewsletterAction } from "@/app/actions/newsletter-actions";
import {
    getPublicSocialLinksAction,
    type PublicSocialLinks,
} from "@/app/actions/settings-actions";

function XIcon({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
            className={className}
        >
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
    );
}

export function Footer() {
    const currentYear = new Date().getFullYear();
    const [newsletterEmail, setNewsletterEmail] = useState("");
    const [newsletterTrap, setNewsletterTrap] = useState("");
    const [subscribing, setSubscribing] = useState(false);
    const [subscribed, setSubscribed] = useState(false);
    const [socialLinks, setSocialLinks] = useState<PublicSocialLinks>({
        facebook: null,
        x: null,
        linkedin: null,
        instagram: null,
    });

    useEffect(() => {
        let active = true;
        async function loadSocials() {
            const res = await getPublicSocialLinksAction();
            if (active && res.data) {
                setSocialLinks(res.data);
            }
        }
        void loadSocials();
        return () => {
            active = false;
        };
    }, []);

    const activeSocialItems = [
        {
            icon: Facebook,
            href: socialLinks.facebook,
            label: "Facebook",
        },
        {
            icon: XIcon,
            href: socialLinks.x,
            label: "X",
        },
        {
            icon: Linkedin,
            href: socialLinks.linkedin,
            label: "LinkedIn",
        },
        {
            icon: Instagram,
            href: socialLinks.instagram,
            label: "Instagram",
        },
    ].filter(
        (
            item
        ): item is { icon: typeof Facebook; href: string; label: string } =>
            Boolean(item.href)
    );

    const handleNewsletterSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = newsletterEmail.trim();
        if (!trimmed || subscribing) return;

        setSubscribing(true);
        try {
            const res = await subscribeNewsletterAction({
                email: trimmed,
                source: "footer",
                website: newsletterTrap,
            });
            if (res.error || !res.data) {
                toast.error(
                    res.error || "Impossible de finaliser votre inscription."
                );
            } else {
                toast.success(res.data.message);
                setSubscribed(true);
                setNewsletterEmail("");
            }
        } catch {
            toast.error("Erreur réseau lors de l'inscription à la newsletter.");
        } finally {
            setSubscribing(false);
        }
    };

    return (
        <footer className="bg-muted/30 w-full border-t">
            <div className="container mx-auto px-4 py-12 md:px-6 md:py-16 lg:px-8">
                {/* Main Footer Content */}
                <div className="grid gap-10 text-center sm:grid-cols-2 sm:text-left lg:grid-cols-4">
                    {/* Company Info */}
                    <div className="flex flex-col items-center space-y-4 sm:items-start">
                        <Link
                            href="/"
                            className="group flex items-center gap-2"
                        >
                            <div className="bg-primary/10 group-hover:bg-primary/20 rounded-lg p-2 transition-colors">
                                <Truck className="text-primary h-6 w-6" />
                            </div>
                            <span className="text-lg font-bold tracking-tight">
                                HBC LOGISTIQUE
                            </span>
                        </Link>
                        <p className="text-muted-foreground mx-auto max-w-xs text-sm leading-relaxed sm:mx-0">
                            Votre sécurité, notre priorité. Solutions
                            logistiques complètes pour professionnels et
                            particuliers.
                        </p>
                        {/* Social Links — affichés uniquement si configurés dans /admin/settings */}
                        {activeSocialItems.length > 0 && (
                            <div className="flex justify-center gap-2 sm:justify-start">
                                {activeSocialItems.map((social) => (
                                    <a
                                        key={social.label}
                                        href={social.href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        aria-label={`Suivez-nous sur ${social.label}`}
                                        className="bg-muted hover:bg-primary/10 hover:text-primary group border-border/50 flex h-11 min-h-[44px] w-11 min-w-[44px] items-center justify-center rounded-lg border transition-all focus-visible:ring-2 focus-visible:outline-none"
                                    >
                                        <social.icon className="h-4 w-4 transition-transform group-hover:scale-110" />
                                    </a>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Services */}
                    <div className="space-y-4">
                        <h3 className="text-sm font-semibold tracking-wider uppercase">
                            Services
                        </h3>
                        <ul className="space-y-3 text-sm">
                            {[
                                {
                                    name: "Transport de Matériaux",
                                    href: "/services",
                                },
                                {
                                    name: "Transport de Containers",
                                    href: "/services",
                                },
                                {
                                    name: "Transport de Machines",
                                    href: "/services",
                                },
                                {
                                    name: "Notre Flotte",
                                    href: "/flotte",
                                },
                                {
                                    name: "Tous nos services",
                                    href: "/services",
                                },
                            ].map((item) => (
                                <li
                                    key={item.name}
                                    className="flex justify-center sm:justify-start"
                                >
                                    <Link
                                        href={item.href}
                                        className="text-muted-foreground hover:text-primary group inline-flex items-center transition-colors"
                                    >
                                        <span className="transition-transform group-hover:translate-x-1">
                                            {item.name}
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Company */}
                    <div className="space-y-4">
                        <h3 className="text-sm font-semibold tracking-wider uppercase">
                            Entreprise
                        </h3>
                        <ul className="space-y-3 text-sm">
                            {[
                                { name: "À propos", href: "/about" },
                                {
                                    name: "Devenir Partenaire",
                                    href: "/partenaires",
                                },
                                {
                                    name: "Espace Client",
                                    href: "/espace-client",
                                },
                                { name: "Contact", href: "/contact" },
                                {
                                    name: "Mentions légales",
                                    href: "/legal/mentions-legales",
                                },
                                { name: "CGV", href: "/legal/cgv" },
                                {
                                    name: "Charte Qualité & Sécurité",
                                    href: "/legal/charte-qualite-securite",
                                },
                                {
                                    name: "Espace Admin",
                                    href: "/admin/dashboard",
                                },
                            ].map((item) => (
                                <li
                                    key={item.name}
                                    className="flex justify-center sm:justify-start"
                                >
                                    <Link
                                        href={item.href}
                                        className="text-muted-foreground hover:text-primary group inline-flex items-center transition-colors"
                                    >
                                        <span className="transition-transform group-hover:translate-x-1">
                                            {item.name}
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Contact & Newsletter */}
                    <div className="space-y-4">
                        <h3 className="text-sm font-semibold tracking-wider uppercase">
                            Contact
                        </h3>
                        <ul className="text-muted-foreground space-y-3 text-sm">
                            <li className="flex items-start justify-center gap-2 sm:justify-start">
                                <MapPin className="text-primary mt-0.5 h-4 w-4 flex-shrink-0" />
                                <span>
                                    {COMPANY_CONFIG.address.street}
                                    <br />
                                    {COMPANY_CONFIG.address.city},{" "}
                                    {COMPANY_CONFIG.address.country}
                                </span>
                            </li>
                            <li className="flex items-center justify-center gap-2 sm:justify-start">
                                <Mail className="text-primary h-4 w-4 flex-shrink-0" />
                                <a
                                    href={`mailto:${COMPANY_CONFIG.contact.email}`}
                                    className="hover:text-primary transition-colors"
                                >
                                    {COMPANY_CONFIG.contact.email}
                                </a>
                            </li>
                            <li className="flex items-center justify-center gap-2 sm:justify-start">
                                <Phone className="text-primary h-4 w-4 flex-shrink-0" />
                                <a
                                    href={`tel:${COMPANY_CONFIG.contact.phoneRaw}`}
                                    className="hover:text-primary transition-colors"
                                >
                                    {COMPANY_CONFIG.contact.phoneDisplay}
                                </a>
                            </li>
                        </ul>

                        {/* Newsletter */}
                        <div className="space-y-2 pt-4">
                            <p className="text-sm font-medium">Newsletter</p>
                            {subscribed ? (
                                <div className="flex items-center justify-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs font-medium text-emerald-700 sm:justify-start dark:text-emerald-400">
                                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                                    <span>
                                        Inscription confirmée ! Vérifiez votre
                                        boîte mail.
                                    </span>
                                </div>
                            ) : (
                                <form
                                    onSubmit={handleNewsletterSubmit}
                                    className="relative flex flex-col justify-center gap-2 sm:flex-row sm:justify-start"
                                >
                                    <input
                                        type="text"
                                        name="website"
                                        tabIndex={-1}
                                        autoComplete="off"
                                        aria-hidden="true"
                                        value={newsletterTrap}
                                        onChange={(e) =>
                                            setNewsletterTrap(e.target.value)
                                        }
                                        className="pointer-events-none absolute -left-[9999px] h-0 w-0 opacity-0"
                                    />
                                    <Input
                                        type="email"
                                        required
                                        value={newsletterEmail}
                                        onChange={(e) =>
                                            setNewsletterEmail(e.target.value)
                                        }
                                        disabled={subscribing}
                                        placeholder="Votre email"
                                        className="h-11 text-sm sm:h-10"
                                        aria-label="Adresse email pour la newsletter"
                                    />
                                    <Button
                                        type="submit"
                                        disabled={subscribing}
                                        className="h-11 w-full px-5 font-semibold sm:h-10 sm:w-auto"
                                    >
                                        {subscribing ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                            "S'inscrire"
                                        )}
                                    </Button>
                                </form>
                            )}
                        </div>
                    </div>
                </div>

                {/* Bottom Bar — Copyright officiel & signature */}
                <div className="mt-12 flex flex-col items-center justify-between gap-2 border-t pt-8 text-center sm:flex-row sm:text-left">
                    <p className="text-muted-foreground text-sm text-balance">
                        © {currentYear} {COMPANY_CONFIG.legalName}. Tous droits
                        réservés.
                    </p>
                    <p className="text-muted-foreground text-xs">
                        Abidjan, Côte d&apos;Ivoire (OHADA / ARTCI) • Conçu
                        &amp; développé par{" "}
                        <span className="text-foreground font-semibold">
                            Cism-Ch
                        </span>
                    </p>
                </div>
            </div>
        </footer>
    );
}
