import { notFound } from "next/navigation";
import { WEB_FINANCE_ENABLED } from "@/lib/club-web/features";

// Dues and settlements are hidden on the website for now (see src/lib/club-web/features.ts).
export default function FinanceLayout({ children }: { children: React.ReactNode }) {
    if (!WEB_FINANCE_ENABLED) notFound();
    return children;
}
