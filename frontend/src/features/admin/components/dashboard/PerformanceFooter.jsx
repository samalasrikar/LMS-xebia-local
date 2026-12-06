import { useDashboardStatsQuery } from "@/shared/hooks/usePortalQueries";
import { Skeleton } from "@/shared/components/ui/skeleton";

export default function PerformanceFooter() {
  const { data, isPending } = useDashboardStatsQuery();
  const isLoading = isPending && !data;

  const totalEntities =
    (data?.categories || 0) +
    (data?.courses || 0) +
    (data?.modules || 0) +
    (data?.subModules || 0) +
    (data?.contents || 0);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="bg-[#6C1D5F] p-6 rounded-3xl text-white">
        <h4 className="text-2xl font-bold">
          {isLoading ? <Skeleton className="h-7 w-28 bg-white/20" /> : "Live Data"}
        </h4>
        <p>Performance Overview</p>
      </div>

      <div className="bg-white p-6 rounded-3xl border border-[#d5c1cc]">
        <h4 className="text-2xl font-bold text-[#6C1D5F]">
          {isLoading ? <Skeleton className="h-7 w-16 bg-slate-200/80" /> : totalEntities}
        </h4>
        <p>Total Records</p>
      </div>
    </div>
  );
}