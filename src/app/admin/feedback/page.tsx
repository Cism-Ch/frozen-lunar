import { Metadata } from "next";
import { requireAdmin } from "@/lib/auth-guard";
import { getAdminFeedbacksAction } from "@/app/actions/feedback-actions";
import { FeedbackAdminBoard } from "@/components/features/admin/FeedbackAdminBoard";

export const metadata: Metadata = {
    title: "Avis & Retours Clients | Administration HBC Logistique",
    description:
        "Classement et suivi des avis, suggestions et réclamations collectés via le chat support.",
};

export default async function AdminFeedbackPage() {
    await requireAdmin();
    const res = await getAdminFeedbacksAction();
    return <FeedbackAdminBoard initialFeedbacks={res.data ?? []} />;
}
