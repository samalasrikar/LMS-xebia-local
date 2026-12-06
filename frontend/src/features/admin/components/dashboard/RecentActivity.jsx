import { useNavigate } from "react-router-dom";
import { ClipboardCheck, UserPlus, CreditCard, Award, AlertTriangle } from "lucide-react";
import { useCoursesQuery } from "@/shared/hooks/usePortalQueries";
import { ListItemsSkeleton, QueryErrorState, RefreshingPill } from "@/shared/components/ui/data-states";

/* ─── Activity type config ─────────────────────────────────────────── */
const TYPE_CONFIG = {
  course_created:   { Icon: ClipboardCheck, bg: "bg-emerald-50",   color: "text-emerald-600" },
  student_enrolled: { Icon: UserPlus,       bg: "bg-blue-50",      color: "text-blue-600"    },
  payment_received: { Icon: CreditCard,     bg: "bg-amber-50",     color: "text-amber-600"   },
  cert_issued:      { Icon: Award,          bg: "bg-[#f5f3ff]",    color: "text-[#7c3aed]"   },
  alert:            { Icon: AlertTriangle,  bg: "bg-red-50",       color: "text-red-500"     },
};

function formatTimeAgo(dateStr) {
  if (!dateStr) return "recently";
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function RecentActivity() {
  const navigate = useNavigate();
  const { data: courses = [], isPending, isFetching, isError, refetch } = useCoursesQuery();
  const loading = isPending && courses.length === 0;
  const activities = courses?.length
    ? (() => {
        const types = ["course_created", "student_enrolled", "payment_received", "cert_issued"];
        return courses.slice(-4).reverse().map((c, i) => ({
          id: c.id ?? i,
          type: types[i % types.length],
          text: i === 0
            ? <><strong>{c.title}</strong> was published</>
            : i === 1
              ? <>New learner joined <strong>{c.title}</strong></>
              : i === 2
                ? <>Certificate issued for <strong>{c.title}</strong></>
                : <>Enrollment spike in <strong>{c.title}</strong></>,
          time: c.updatedAt ?? c.createdAt ?? null,
        }));
      })()
    : [];

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-[18px] py-3.5 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="text-[13px] font-bold text-slate-900">Recent Activity</div>
            <RefreshingPill refreshing={isFetching && !loading} />
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Latest platform events</div>
        </div>
        <button onClick={() => navigate("/admin/notifications")} className="text-[12px] font-medium text-slate-500 border border-slate-200 rounded-md px-2.5 py-1 hover:bg-slate-50 transition-colors cursor-pointer outline-none">
          View all
        </button>
      </div>

      {/* Activity feed */}
      <div className="divide-y divide-slate-100">
        {loading ? (
          <ListItemsSkeleton count={4} />
        ) : isError ? (
          <div className="p-4">
            <QueryErrorState
              compact
              title="Unable to load recent activity"
              message="Failed to fetch recent LMS activity."
              onRetry={() => refetch()}
            />
          </div>
        ) : activities.length === 0 ? (
          <div className="py-8 text-center text-[13px] text-slate-400">No recent activity.</div>
        ) : (
          activities.map((a) => {
            const cfg = TYPE_CONFIG[a.type] ?? TYPE_CONFIG.course_created;
            const { Icon } = cfg;
            return (
              <div key={a.id} className="flex items-start gap-2.5 px-[18px] py-3">
                <div className={`w-7 h-7 rounded-full ${cfg.bg} ${cfg.color} flex items-center justify-center flex-shrink-0 mt-0.5`}>
                  <Icon size={13} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[12px] text-slate-700 leading-snug">{a.text}</div>
                  <div className="text-[11px] text-slate-400 mt-1">{formatTimeAgo(a.time)}</div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
