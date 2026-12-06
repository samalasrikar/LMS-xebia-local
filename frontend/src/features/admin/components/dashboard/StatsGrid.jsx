import { useNavigate } from "react-router-dom";
import { BookOpen, Target, FileText, Users, Award, UserCheck } from "lucide-react";
import { useDashboardStatsQuery } from "@/shared/hooks/usePortalQueries";
import { StatsRowSkeleton, QueryErrorState, RefreshingPill } from "@/shared/components/ui/data-states";

const CARDS = [
  {
    key: "totalCategories",
    label: "Categories",
    icon: BookOpen,
    iconBg: "bg-[#6C1D5F]/10",
    iconColor: "text-[#6C1D5F]",
    fallback: 0,
    to: "/categories",
  },
  {
    key: "totalCourses",
    label: "Active Courses",
    icon: BookOpen,
    iconBg: "bg-emerald-50",
    iconColor: "text-emerald-600",
    fallback: 0,
    to: "/courses",
  },
  {
    key: "totalModules",
    label: "Modules",
    icon: Target,
    iconBg: "bg-amber-50",
    iconColor: "text-amber-600",
    fallback: 0,
    to: "/module-management",
  },
  {
    key: "totalContents",
    label: "Content Items",
    icon: FileText,
    iconBg: "bg-blue-50",
    iconColor: "text-blue-600",
    fallback: 0,
    to: "/content-library",
  },
  {
    key: "totalStudents",
    label: "Total Students",
    icon: Users,
    iconBg: "bg-indigo-50",
    iconColor: "text-indigo-600",
    fallback: 0,
    to: "/learners",
  },
  {
    key: "totalEnrollments",
    label: "Total Enrollments",
    icon: Award,
    iconBg: "bg-purple-50",
    iconColor: "text-purple-600",
    fallback: 0,
    to: "/learners?status=Active",
  },
  {
    key: "totalInstructors",
    label: "Total Instructors",
    icon: UserCheck,
    iconBg: "bg-rose-50",
    iconColor: "text-rose-600",
    fallback: 0,
    to: "/admin/trainers",
  },
];

export default function StatsGrid() {
  const navigate = useNavigate();
  const { data: stats, isPending, isFetching, isError, refetch } = useDashboardStatsQuery();
  const loading = isPending && !stats;

  if (loading) {
    return (
      <StatsRowSkeleton
        count={6}
        className="grid grid-cols-2 lg:grid-cols-6 gap-3.5"
        cardClassName="rounded-xl p-5 gap-2.5"
      />
    );
  }

  if (isError && !stats) {
    return (
      <QueryErrorState
        compact
        title="Failed to load statistics"
        message="Unable to fetch live dashboard KPIs. Please retry."
        onRetry={() => refetch()}
      />
    );
  }

  const isDbEmpty = stats && 
    stats.totalCategories === 0 && 
    stats.totalCourses === 0 && 
    stats.totalModules === 0 && 
    stats.totalContents === 0;

  return (
    <div className="space-y-4">
      {isFetching && (
        <div className="flex justify-end">
          <RefreshingPill refreshing />
        </div>
      )}
      {isDbEmpty && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-[13px] text-amber-800 font-medium">
          ⚠️ The database currently has no records. You can start by creating a new category or course using the Quick Actions.
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {CARDS.map((card) => {
          const Icon = card.icon;
          const value = stats ? (stats[card.key] ?? card.fallback) : card.fallback;

          return (
            <button
              key={card.key}
              type="button"
              onClick={() => card.to && navigate(card.to)}
              className="text-left bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-2.5 hover:-translate-y-0.5 hover:shadow-md hover:border-[#6C1D5F]/30 transition-all duration-200 cursor-pointer"
            >
              {/* Top row */}
              <div className="flex items-start justify-between w-full">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">
                  {card.label}
                </div>
                <div className={`w-8 h-8 rounded-lg ${card.iconBg} ${card.iconColor} flex items-center justify-center flex-shrink-0`}>
                  <Icon size={14} />
                </div>
              </div>

              {/* Value */}
              <div className="text-[26px] font-bold text-slate-900 tracking-tight leading-none">
                {typeof value === "number" ? value.toLocaleString() : value}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}