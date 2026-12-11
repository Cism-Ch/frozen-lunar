"use client";

import { useMemo, useState } from "react";
import {
    Database,
    Edit,
    Minus,
    Plus,
    Search,
    Trash2,
    Truck,
    Loader2,
    Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
    compressFileForUpload,
    formatFileSize,
    MAX_SERVER_UPLOAD_BYTES,
} from "@/lib/file-compression";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
    FleetLayoutToggle,
    FleetPaginationBar,
    useFleetGridLayout,
} from "@/components/features/fleet/FleetGridControls";
import {
    formatFcfaRate,
    formatQuantityBadge,
    resolveVehicleImageUrl,
    VEHICLE_CATEGORY_META,
    type FleetVehicleCategory,
    type FleetVehicleItem,
} from "@/lib/fleet-catalog";
import {
    adjustVehicleStockAction,
    createVehicleAction,
    deleteVehicleAction,
    getAdminFleetAction,
    seedDefaultFleetAction,
    updateVehicleAction,
} from "@/app/actions/fleet-actions";

interface AdminFleetClientProps {
    initialVehicles: FleetVehicleItem[];
}

interface VehicleFormState {
    slug: string;
    name: string;
    category: FleetVehicleCategory;
    capacityLabel: string;
    description: string;
    totalQuantity: string;
    availableQuantity: string;
    dailyRateFcfa: string;
    imageUrl: string;
    specsText: string;
    isActive: boolean;
    sortOrder: string;
}

const EMPTY_FORM: VehicleFormState = {
    slug: "",
    name: "",
    category: "HEAVY_HAUL",
    capacityLabel: "",
    description: "",
    totalQuantity: "2",
    availableQuantity: "2",
    dailyRateFcfa: "",
    imageUrl: "",
    specsText: "",
    isActive: true,
    sortOrder: "10",
};

function slugify(value: string): string {
    return value
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

export function AdminFleetClient({ initialVehicles }: AdminFleetClientProps) {
    const [vehicles, setVehicles] =
        useState<FleetVehicleItem[]>(initialVehicles);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [isSeeding, setIsSeeding] = useState(false);

    // Filtres & pagination responsive 1×6 / 2×6 / 3×6
    const [selectedCategory, setSelectedCategory] = useState<
        "ALL" | FleetVehicleCategory
    >("ALL");
    const [searchQuery, setSearchQuery] = useState("");
    const [onlyOutOfStock, setOnlyOutOfStock] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);
    const [failedImages, setFailedImages] = useState<Record<string, boolean>>(
        {}
    );
    const {
        activeColumns,
        viewportMaxCols,
        pageSize,
        gridClassName,
        setColumns,
    } = useFleetGridLayout();

    // Modale création / édition
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingVehicle, setEditingVehicle] =
        useState<FleetVehicleItem | null>(null);
    const [form, setForm] = useState<VehicleFormState>(EMPTY_FORM);
    const [isSaving, setIsSaving] = useState(false);
    const [isUploadingImage, setIsUploadingImage] = useState(false);

    // Confirmation suppression
    const [deleteTarget, setDeleteTarget] = useState<FleetVehicleItem | null>(
        null
    );

    const handleVehicleImageUpload = async (
        e: React.ChangeEvent<HTMLInputElement>
    ) => {
        const rawFile = e.target.files?.[0];
        e.target.value = "";
        if (!rawFile) return;

        setIsUploadingImage(true);
        try {
            const { file, wasCompressed, originalSize, finalSize } =
                await compressFileForUpload(rawFile, {
                    maxDimension: 1400,
                    quality: 0.84,
                });

            if (file.size > MAX_SERVER_UPLOAD_BYTES) {
                toast.error(
                    `Image trop lourde (${formatFileSize(file.size)}). Maximum 4 Mo.`
                );
                return;
            }

            const formData = new FormData();
            formData.append("file", file);
            formData.append("folder", "fleet-images");

            const res = await fetch("/api/upload", {
                method: "POST",
                body: formData,
            });
            const json = (await res.json()) as {
                success?: boolean;
                publicUrl?: string | null;
                error?: string;
            };

            if (!res.ok || !json.success || !json.publicUrl) {
                toast.error(
                    json.error || "Impossible de téléverser l'image véhicule."
                );
                return;
            }

            setForm((prev) => ({ ...prev, imageUrl: json.publicUrl! }));
            toast.success(
                wasCompressed
                    ? `Photo optimisée (${formatFileSize(originalSize)} → ${formatFileSize(finalSize)}) et importée`
                    : "Photo du véhicule téléversée avec succès"
            );
        } catch {
            toast.error("Erreur lors du téléversement de l'image.");
        } finally {
            setIsUploadingImage(false);
        }
    };

    const reloadVehicles = async () => {
        const res = await getAdminFleetAction();
        if (res.data) {
            setVehicles(res.data);
        }
    };

    const openCreateDialog = () => {
        setEditingVehicle(null);
        setForm(EMPTY_FORM);
        setDialogOpen(true);
    };

    const openEditDialog = (v: FleetVehicleItem) => {
        setEditingVehicle(v);
        setForm({
            slug: v.slug,
            name: v.name,
            category: v.category,
            capacityLabel: v.capacityLabel,
            description: v.description,
            totalQuantity: String(v.totalQuantity),
            availableQuantity: String(v.availableQuantity),
            dailyRateFcfa:
                v.dailyRateFcfa !== null ? String(v.dailyRateFcfa) : "",
            imageUrl: v.imageUrl || "",
            specsText: v.specs.join("\n"),
            isActive: v.isActive,
            sortOrder: String(v.sortOrder),
        });
        setDialogOpen(true);
    };

    const handleAdjustStock = async (
        vehicle: FleetVehicleItem,
        delta: number
    ) => {
        setBusyId(vehicle.id);
        try {
            const res = await adjustVehicleStockAction(vehicle.id, delta);
            if (res.error || !res.data) {
                toast.error(res.error || "Impossible d'ajuster le stock.");
                return;
            }
            setVehicles((prev) =>
                prev.map((item) => (item.id === vehicle.id ? res.data! : item))
            );
            toast.success(
                `${res.data.name} : ${formatQuantityBadge(res.data.availableQuantity)}`
            );
        } finally {
            setBusyId(null);
        }
    };

    const handleSeedCatalog = async () => {
        setIsSeeding(true);
        try {
            const res = await seedDefaultFleetAction();
            if (res.error || !res.data) {
                toast.error(
                    res.error || "Erreur lors de l'initialisation du catalogue."
                );
                return;
            }
            await reloadVehicles();
            toast.success(
                "Les cartes par défaut (Côte d'Ivoire) ont été synchronisées."
            );
        } finally {
            setIsSeeding(false);
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);

        const payload = {
            slug: form.slug.trim() || slugify(form.name),
            name: form.name.trim(),
            category: form.category,
            capacityLabel: form.capacityLabel.trim(),
            description: form.description.trim(),
            totalQuantity: Number(form.totalQuantity) || 0,
            availableQuantity: Number(form.availableQuantity) || 0,
            dailyRateFcfa: form.dailyRateFcfa.trim()
                ? Number(form.dailyRateFcfa)
                : null,
            imageUrl: form.imageUrl.trim() || null,
            specs: form.specsText
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean),
            recommendedFor: editingVehicle?.recommendedFor ?? [],
            isActive: form.isActive,
            sortOrder: Number(form.sortOrder) || 0,
        };

        try {
            const res = editingVehicle
                ? await updateVehicleAction(editingVehicle.id, payload)
                : await createVehicleAction(payload);

            if (res.error || !res.data) {
                toast.error(res.error || "Échec de l'enregistrement.");
                return;
            }

            await reloadVehicles();
            setDialogOpen(false);
            toast.success(
                editingVehicle
                    ? "Véhicule mis à jour."
                    : "Véhicule ajouté à la flotte."
            );
        } finally {
            setIsSaving(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        setBusyId(deleteTarget.id);
        try {
            const res = await deleteVehicleAction(deleteTarget.id);
            if (res.error) {
                toast.error(res.error);
                return;
            }
            setVehicles((prev) =>
                prev.filter((item) => item.id !== deleteTarget.id)
            );
            toast.success(`${deleteTarget.name} supprimé.`);
        } finally {
            setBusyId(null);
            setDeleteTarget(null);
        }
    };

    const totalAvailable = vehicles.reduce(
        (sum, v) => sum + (v.isActive ? v.availableQuantity : 0),
        0
    );
    const totalPark = vehicles.reduce((sum, v) => sum + v.totalQuantity, 0);

    const filteredVehicles = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return vehicles.filter((v) => {
            if (selectedCategory !== "ALL" && v.category !== selectedCategory) {
                return false;
            }
            if (onlyOutOfStock && v.availableQuantity > 0) {
                return false;
            }
            if (!q) return true;
            return (
                v.name.toLowerCase().includes(q) ||
                v.capacityLabel.toLowerCase().includes(q) ||
                v.description.toLowerCase().includes(q) ||
                v.specs.some((s) => s.toLowerCase().includes(q))
            );
        });
    }, [vehicles, selectedCategory, searchQuery, onlyOutOfStock]);

    const totalPages = Math.max(
        1,
        Math.ceil(filteredVehicles.length / pageSize)
    );
    const safePage = Math.min(currentPage, totalPages);
    const paginatedVehicles = useMemo(() => {
        const start = (safePage - 1) * pageSize;
        return filteredVehicles.slice(start, start + pageSize);
    }, [filteredVehicles, safePage, pageSize]);

    return (
        <div className="space-y-6">
            {/* En-tête */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                    <div className="flex items-center gap-2">
                        <Truck className="text-primary h-5 w-5" />
                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                            Gestion de la Flotte &amp; Stocks
                        </h1>
                    </div>
                    <p className="text-muted-foreground text-sm">
                        Pilotez les véhicules visibles sur{" "}
                        <code className="bg-muted rounded px-1">/flotte</code>{" "}
                        et leurs quantités disponibles en temps réel.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        variant="outline"
                        onClick={handleSeedCatalog}
                        disabled={isSeeding}
                        className="min-h-[44px] gap-2"
                    >
                        {isSeeding ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <Database className="h-4 w-4" />
                        )}
                        Réinitialiser cartes par défaut
                    </Button>
                    <Button
                        onClick={openCreateDialog}
                        className="min-h-[44px] gap-2"
                    >
                        <Plus className="h-4 w-4" />
                        Ajouter un véhicule
                    </Button>
                </div>
            </div>

            {/* Synthèse */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Card>
                    <CardContent className="p-4">
                        <p className="text-muted-foreground text-xs font-medium">
                            Modèles référencés
                        </p>
                        <p className="mt-1 text-2xl font-bold">
                            {vehicles.length}
                        </p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <p className="text-muted-foreground text-xs font-medium">
                            Disponibles immédiatement
                        </p>
                        <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                            {String(totalAvailable).padStart(2, "0")} /{" "}
                            {String(totalPark).padStart(2, "0")}
                        </p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <p className="text-muted-foreground text-xs font-medium">
                            Modèles en rupture (Qté: 00)
                        </p>
                        <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
                            {
                                vehicles.filter(
                                    (v) => v.availableQuantity === 0
                                ).length
                            }
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Bloc de filtres identique à la flotte client + Sélecteur 1×6 / 2×6 / 3×6 */}
            <div className="bg-card space-y-3 rounded-xl border p-4 shadow-2xs">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <Tabs
                        value={selectedCategory}
                        onValueChange={(val) => {
                            setSelectedCategory(
                                val as "ALL" | FleetVehicleCategory
                            );
                            setCurrentPage(1);
                        }}
                        className="w-full lg:w-auto"
                    >
                        <TabsList className="no-scrollbar flex h-auto w-full flex-nowrap justify-start gap-1 overflow-x-auto p-1 sm:flex-wrap">
                            <TabsTrigger
                                value="ALL"
                                className="min-h-[38px] shrink-0 text-xs"
                            >
                                Toute la flotte ({vehicles.length})
                            </TabsTrigger>
                            {(
                                Object.keys(
                                    VEHICLE_CATEGORY_META
                                ) as FleetVehicleCategory[]
                            ).map((cat) => (
                                <TabsTrigger
                                    key={cat}
                                    value={cat}
                                    className="min-h-[38px] shrink-0 text-xs"
                                >
                                    {VEHICLE_CATEGORY_META[cat].shortLabel}
                                </TabsTrigger>
                            ))}
                        </TabsList>
                    </Tabs>

                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative min-w-[200px] flex-1 sm:w-56 sm:flex-none">
                            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
                            <Input
                                value={searchQuery}
                                onChange={(e) => {
                                    setSearchQuery(e.target.value);
                                    setCurrentPage(1);
                                }}
                                placeholder="Rechercher un véhicule..."
                                className="h-9 pl-9 text-sm"
                            />
                        </div>
                        <Button
                            type="button"
                            size="sm"
                            variant={onlyOutOfStock ? "default" : "outline"}
                            onClick={() => {
                                setOnlyOutOfStock((prev) => !prev);
                                setCurrentPage(1);
                            }}
                            className="h-9 text-xs font-semibold"
                        >
                            En rupture
                        </Button>
                        <FleetLayoutToggle
                            activeColumns={activeColumns}
                            viewportMaxCols={viewportMaxCols}
                            onSelect={(cols) => {
                                setColumns(cols);
                                setCurrentPage(1);
                            }}
                        />
                    </div>
                </div>
            </div>

            {/* Liste des véhicules */}
            {vehicles.length === 0 ? (
                <Card>
                    <CardContent className="flex flex-col items-center justify-center gap-4 p-10 text-center">
                        <Truck className="text-muted-foreground h-10 w-10" />
                        <div className="space-y-1">
                            <p className="font-semibold">
                                Aucun véhicule enregistré en base
                            </p>
                            <p className="text-muted-foreground text-sm">
                                Cliquez sur « Réinitialiser cartes par défaut »
                                pour charger automatiquement les modèles Côte
                                d&apos;Ivoire.
                            </p>
                        </div>
                    </CardContent>
                </Card>
            ) : filteredVehicles.length === 0 ? (
                <Card>
                    <CardContent className="p-10 text-center text-sm">
                        <p className="text-muted-foreground">
                            Aucun véhicule ne correspond à vos filtres actuels.
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <>
                    <div className={gridClassName}>
                        {paginatedVehicles.map((vehicle) => {
                            const catMeta =
                                VEHICLE_CATEGORY_META[vehicle.category];
                            const isBusy = busyId === vehicle.id;
                            const imgUrl = resolveVehicleImageUrl(vehicle);
                            const imgFailed = failedImages[vehicle.id];

                            return (
                                <Card
                                    key={vehicle.id}
                                    className={`flex h-full flex-col overflow-hidden ${
                                        vehicle.isActive ? "" : "opacity-65"
                                    }`}
                                >
                                    {/* Aperçu visuel propre aspect-16/10 avec fallback */}
                                    <div
                                        className={`relative aspect-16/10 w-full overflow-hidden border-b bg-linear-to-br ${catMeta.accentClass}`}
                                    >
                                        {!imgFailed ? (
                                            /* eslint-disable-next-line @next/next/no-img-element */
                                            <img
                                                src={imgUrl}
                                                alt={vehicle.name}
                                                loading="lazy"
                                                onError={() =>
                                                    setFailedImages((prev) => ({
                                                        ...prev,
                                                        [vehicle.id]: true,
                                                    }))
                                                }
                                                className="h-full w-full object-cover object-center transition-transform duration-500 hover:scale-105"
                                            />
                                        ) : (
                                            <div className="flex h-full w-full items-center justify-center">
                                                <Truck className="text-primary/40 h-14 w-14" />
                                            </div>
                                        )}
                                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-black/75 to-transparent" />
                                        <div className="absolute right-3 bottom-2.5 left-3 flex items-center justify-between text-white">
                                            <span className="rounded-md bg-black/60 px-2 py-0.5 text-xs font-medium backdrop-blur-xs">
                                                {catMeta.shortLabel}
                                            </span>
                                            <span className="rounded-md bg-black/70 px-2.5 py-0.5 font-mono text-xs font-bold backdrop-blur-xs">
                                                {formatFcfaRate(
                                                    vehicle.dailyRateFcfa
                                                )}
                                            </span>
                                        </div>
                                    </div>

                                    <CardHeader className="pb-2">
                                        <div className="flex items-start justify-between gap-3">
                                            <div>
                                                <CardTitle className="text-base">
                                                    {vehicle.name}
                                                </CardTitle>
                                                <CardDescription className="mt-0.5 text-xs">
                                                    {vehicle.capacityLabel}
                                                </CardDescription>
                                            </div>
                                            <div className="flex flex-wrap justify-end gap-1.5">
                                                {!vehicle.isActive && (
                                                    <Badge variant="secondary">
                                                        Masqué
                                                    </Badge>
                                                )}
                                                <Badge
                                                    variant="outline"
                                                    className={
                                                        vehicle.availableQuantity >
                                                        0
                                                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                                            : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                                    }
                                                >
                                                    {formatQuantityBadge(
                                                        vehicle.availableQuantity
                                                    )}
                                                </Badge>
                                            </div>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <p className="text-muted-foreground line-clamp-2 text-xs leading-relaxed">
                                            {vehicle.description}
                                        </p>

                                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                                            <div className="text-xs">
                                                <span className="text-muted-foreground block">
                                                    Stock disponible / Parc
                                                    total
                                                </span>
                                                <span className="font-mono text-sm font-semibold">
                                                    {String(
                                                        vehicle.availableQuantity
                                                    ).padStart(2, "0")}{" "}
                                                    /{" "}
                                                    {String(
                                                        vehicle.totalQuantity
                                                    ).padStart(2, "0")}{" "}
                                                    •{" "}
                                                    {formatFcfaRate(
                                                        vehicle.dailyRateFcfa
                                                    )}
                                                </span>
                                            </div>

                                            <div className="flex items-center gap-1.5">
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="outline"
                                                    disabled={
                                                        isBusy ||
                                                        vehicle.availableQuantity <=
                                                            0
                                                    }
                                                    onClick={() =>
                                                        handleAdjustStock(
                                                            vehicle,
                                                            -1
                                                        )
                                                    }
                                                    aria-label={`Diminuer le stock de ${vehicle.name}`}
                                                    className="h-10 w-10"
                                                >
                                                    <Minus className="h-4 w-4" />
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="outline"
                                                    disabled={
                                                        isBusy ||
                                                        vehicle.availableQuantity >=
                                                            vehicle.totalQuantity
                                                    }
                                                    onClick={() =>
                                                        handleAdjustStock(
                                                            vehicle,
                                                            1
                                                        )
                                                    }
                                                    aria-label={`Augmenter le stock de ${vehicle.name}`}
                                                    className="h-10 w-10"
                                                >
                                                    <Plus className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between gap-2">
                                            <Button
                                                type="button"
                                                variant="default"
                                                size="sm"
                                                onClick={() =>
                                                    openEditDialog(vehicle)
                                                }
                                                className="min-h-[40px] flex-1 gap-1.5"
                                            >
                                                <Edit className="h-3.5 w-3.5" />
                                                Affiner (Description / Prix /
                                                Image)
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() =>
                                                    setDeleteTarget(vehicle)
                                                }
                                                className="text-destructive hover:text-destructive min-h-[40px] gap-1.5"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                                Supprimer
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            );
                        })}
                    </div>
                    <FleetPaginationBar
                        currentPage={safePage}
                        totalPages={totalPages}
                        totalItems={filteredVehicles.length}
                        pageSize={pageSize}
                        onPageChange={setCurrentPage}
                    />
                </>
            )}

            {/* Dialog Création / Édition */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>
                            {editingVehicle
                                ? `Modifier : ${editingVehicle.name}`
                                : "Ajouter un modèle de véhicule"}
                        </DialogTitle>
                        <DialogDescription>
                            Définissez la capacité, le tarif journalier en FCFA
                            et les quantités disponibles pour le public.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleSave} className="space-y-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="v-name">Nom du véhicule</Label>
                                <Input
                                    id="v-name"
                                    required
                                    value={form.name}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            name: e.target.value,
                                            slug: editingVehicle
                                                ? prev.slug
                                                : slugify(e.target.value),
                                        }))
                                    }
                                    placeholder="Ex: Bus 64 places"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="v-slug">Slug URL</Label>
                                <Input
                                    id="v-slug"
                                    required
                                    value={form.slug}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            slug: e.target.value,
                                        }))
                                    }
                                    placeholder="bus-64-places"
                                />
                            </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label>Catégorie</Label>
                                <Select
                                    value={form.category}
                                    onValueChange={(val) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            category:
                                                val as FleetVehicleCategory,
                                        }))
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {(
                                            Object.keys(
                                                VEHICLE_CATEGORY_META
                                            ) as FleetVehicleCategory[]
                                        ).map((cat) => (
                                            <SelectItem key={cat} value={cat}>
                                                {
                                                    VEHICLE_CATEGORY_META[cat]
                                                        .label
                                                }
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="v-capacity">Capacité</Label>
                                <Input
                                    id="v-capacity"
                                    required
                                    value={form.capacityLabel}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            capacityLabel: e.target.value,
                                        }))
                                    }
                                    placeholder="Ex: 64 places assises"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="v-total">Parc total</Label>
                                <Input
                                    id="v-total"
                                    type="number"
                                    min={0}
                                    required
                                    value={form.totalQuantity}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            totalQuantity: e.target.value,
                                        }))
                                    }
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="v-avail">Disponibles</Label>
                                <Input
                                    id="v-avail"
                                    type="number"
                                    min={0}
                                    required
                                    value={form.availableQuantity}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            availableQuantity: e.target.value,
                                        }))
                                    }
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="v-rate">FCFA / jour</Label>
                                <Input
                                    id="v-rate"
                                    type="number"
                                    min={0}
                                    value={form.dailyRateFcfa}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            dailyRateFcfa: e.target.value,
                                        }))
                                    }
                                    placeholder="Sur devis"
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="v-image">
                                Photo d&apos;illustration (Lien URL ou
                                téléversement direct)
                            </Label>
                            <div className="flex flex-col gap-2 sm:flex-row">
                                <Input
                                    id="v-image"
                                    value={form.imageUrl}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            imageUrl: e.target.value,
                                        }))
                                    }
                                    placeholder="https://... ou /api/fleet-image/..."
                                    className="flex-1"
                                />
                                <Label
                                    htmlFor="v-image-upload"
                                    className="bg-secondary text-secondary-foreground hover:bg-secondary/80 inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md px-3.5 text-xs font-medium"
                                >
                                    {isUploadingImage ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Upload className="h-4 w-4" />
                                    )}
                                    Téléverser photo
                                </Label>
                                <input
                                    id="v-image-upload"
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={handleVehicleImageUpload}
                                    disabled={isUploadingImage}
                                    className="hidden"
                                />
                            </div>
                            {form.imageUrl.trim() && (
                                <div className="bg-muted relative h-28 w-full overflow-hidden rounded-lg border">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={form.imageUrl.trim()}
                                        alt="Aperçu véhicule"
                                        className="h-full w-full object-cover"
                                    />
                                </div>
                            )}
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="v-desc">
                                Description (catégorie &amp; usage en Côte
                                d&apos;Ivoire)
                            </Label>
                            <Textarea
                                id="v-desc"
                                rows={3}
                                required
                                value={form.description}
                                onChange={(e) =>
                                    setForm((prev) => ({
                                        ...prev,
                                        description: e.target.value,
                                    }))
                                }
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="v-specs">
                                Utilités cochées sur la carte (une utilité par
                                ligne)
                            </Label>
                            <Textarea
                                id="v-specs"
                                rows={4}
                                value={form.specsText}
                                onChange={(e) =>
                                    setForm((prev) => ({
                                        ...prev,
                                        specsText: e.target.value,
                                    }))
                                }
                                placeholder="Transport de personnel et navettes d'entreprise&#10;Liaisons interurbaines en Côte d'Ivoire"
                            />
                        </div>

                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <div>
                                <Label htmlFor="v-active">
                                    Visible sur le site public
                                </Label>
                                <p className="text-muted-foreground text-xs">
                                    Affiche le véhicule sur /flotte et dans le
                                    formulaire de devis.
                                </p>
                            </div>
                            <Switch
                                id="v-active"
                                checked={form.isActive}
                                onCheckedChange={(checked) =>
                                    setForm((prev) => ({
                                        ...prev,
                                        isActive: checked,
                                    }))
                                }
                            />
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setDialogOpen(false)}
                            >
                                Annuler
                            </Button>
                            <Button type="submit" disabled={isSaving}>
                                {isSaving
                                    ? "Enregistrement..."
                                    : editingVehicle
                                      ? "Enregistrer"
                                      : "Créer"}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={!!deleteTarget}
                onOpenChange={(open) => {
                    if (!open) setDeleteTarget(null);
                }}
                title="Supprimer ce véhicule ?"
                description={
                    deleteTarget
                        ? `Le modèle « ${deleteTarget.name} » sera retiré du catalogue de la flotte.`
                        : ""
                }
                confirmLabel="Supprimer"
                variant="destructive"
                onConfirm={handleConfirmDelete}
            />
        </div>
    );
}
