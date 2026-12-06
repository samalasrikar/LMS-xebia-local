import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useCategoriesQuery, useCoursesQuery } from "@/shared/hooks/usePortalQueries";
import { ListItemsSkeleton, QueryErrorState, RefreshingPill } from "@/shared/components/ui/data-states";

const COLORS = ["#6C1D5F", "#22c55e", "#7c3aed", "#f59e0b", "#2563eb"];
const EMOJIS = {
  frontend: "⚛️",
  backend: "⚙️",
  cloud: "☁️",
  devops: "🚀",
  "ai/ml": "🤖",
  security: "🔐",
  design: "🎨",
  business: "💼",
};

function getEmojiForCategory(name) {
  const normalized = (name ?? "").toLowerCase();
  for (const [key, val] of Object.entries(EMOJIS)) {
    if (normalized.includes(key)) return val;
  }
  return "📁";
}

export default function TopCategories() {
  const navigate = useNavigate();
  const categoriesQuery = useCategoriesQuery();
  const coursesQuery = useCoursesQuery();

  const cats = categoriesQuery.data;
  const courses = coursesQuery.data;
  const loading = (categoriesQuery.isPending && !cats) || (coursesQuery.isPending && !courses);
  const refreshing = (categoriesQuery.isFetching || coursesQuery.isFetching) && !loading;
  const isError = (categoriesQuery.isError && !cats) || (coursesQuery.isError && !courses);

  const categories = useMemo(() => {
    const safeCats = cats || [];
    const safeCourses = courses || [];
    const totalCourses = safeCourses.length;
    const mapped = safeCats.map((cat, idx) => {
      const catCourses = safeCourses.filter((c) => Number(c.categoryId) === Number(cat.id));
      const learners = catCourses.reduce((sum, c) => sum + (c.learners || 0), 0);
      return {
        id: cat.id,
        name: cat.name,
        courses: catCourses.length,
        learners,
        pct: totalCourses > 0 ? Math.round((catCourses.length / totalCourses) * 100) : 0,
        color: COLORS[idx % COLORS.length],
        emoji: getEmojiForCategory(cat.name),
      };
    });
    return mapped.sort((a, b) => b.courses - a.courses).slice(0, 5);
  }, [cats, courses]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-[18px] py-3.5 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <div className="text-[13px] font-bold text-slate-900">Top Categories</div>
            <RefreshingPill refreshing={refreshing} />
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">By course distribution</div>
        </div>
        <button
          onClick={() => navigate("/categories")}
          className="text-[12px] font-medium text-slate-500 border border-slate-200 rounded-md px-2.5 py-1 hover:bg-slate-50 transition-colors cursor-pointer"
        >
          Manage
        </button>
      </div>

      {/* Category list */}
      <div className="px-[18px] py-1">
        {loading ? (
          <ListItemsSkeleton count={4} className="-mx-[18px]" />
        ) : isError ? (
          <div className="py-4">
            <QueryErrorState
              compact
              title="Unable to load categories"
              message="Failed to retrieve category distribution."
              onRetry={() => {
                categoriesQuery.refetch();
                coursesQuery.refetch();
              }}
            />
          </div>
        ) : categories.length === 0 ? (
          <div className="py-8 text-center text-[12px] text-slate-400">
            No categories found.
          </div>
        ) : (
          categories.map((cat, i) => (
            <div
              key={cat.id}
              className={`flex items-center gap-3 py-3 ${
                i < categories.length - 1 ? "border-b border-slate-100" : ""
              }`}
            >
              {/* Emoji icon */}
              <div className="w-8 h-8 rounded-md bg-slate-50 flex items-center justify-center text-base flex-shrink-0 border border-slate-100">
                {cat.emoji}
              </div>

              {/* Name + meta */}
              <div className="flex-1 min-w-0">
                <div
                  className="text-[13px] font-semibold text-slate-800 truncate cursor-pointer hover:text-[#6C1D5F] transition-colors"
                  onClick={() => navigate(`/categories/${cat.id}`)}
                >
                  {cat.name}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {cat.courses} courses · {cat.learners} learners
                </div>
              </div>

              {/* Percentage + progress bar */}
              <div className="flex-shrink-0 text-right min-w-[72px]">
                <div className="text-[12px] font-bold text-slate-800 mb-1">{cat.pct}%</div>
                <div className="h-1.5 w-[72px] bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${cat.pct}%`, background: cat.color }}
                  />
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
