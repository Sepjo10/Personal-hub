import { Suspense } from "react";
import type { Metadata } from "next";
import { ViewSkeleton } from "@/components/common/view-skeleton";
import { TodayView } from "@/features/planner/today-view";
import type { SearchParams } from "@/features/planner/search-params";

export const metadata: Metadata = { title: "Hoy" };

// ?fecha=AAAA-MM-DD abre otro día (por ejemplo, al pulsarlo en la vista Mes).
export default function TodayPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<ViewSkeleton />}>
      <TodayView searchParams={searchParams} />
    </Suspense>
  );
}
