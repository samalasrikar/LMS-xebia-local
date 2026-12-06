import React, { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import {
  Bell,
  Search,
  User,
  HelpCircle,
  LogOut,
  ExternalLink,
  ClipboardList,
  Megaphone,
  MessageSquare,
  Menu,
  X,
  LayoutDashboard,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/shared/components/ui/avatar";
import { Badge } from "@/shared/components/ui/badge";
import api from "@/shared/services/api";
import { useAuth } from "@/features/auth/context/AuthContext";
import { publishDataSync } from "@/shared/utils/dataSync";
import { resolveNotificationRoute } from "@/shared/utils/notificationRouting";
import { useNotificationsFeed } from "@/shared/hooks/usePortalQueries";
import HelpSupportDialog from "./HelpSupportDialog";

const getDropdownIconDetails = (category) => {
  switch (category) {
    case "reminder":
      return { icon: ClipboardList, color: "text-[#6C1D5F]", bg: "bg-[#6C1D5F]/10" };
    case "system":
      return { icon: Megaphone, color: "text-amber-600", bg: "bg-amber-50" };
    case "community":
      return { icon: MessageSquare, color: "text-teal-600", bg: "bg-teal-50" };
    default:
      return { icon: ClipboardList, color: "text-slate-500", bg: "bg-slate-50" };
  }
};

const formatRelativeTime = (dateString) => {
  if (!dateString) return "";
  try {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);

    if (diffMins < 60) return diffMins <= 0 ? "Just now" : `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffHours < 48) return "Yesterday";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
};

const PATH_METADATA = {
  "/trainer": { title: "Trainer Dashboard", breadcrumb: "Dashboard" },
  "/trainer/assignments": { title: "Assignments Workspace", breadcrumb: "Assignments" },
  "/trainer/quizzes": { title: "Quiz Center", breadcrumb: "Quizzes" },
  "/trainer/batches": { title: "My Assigned Batches", breadcrumb: "My Batches" },
  "/trainer/courses": { title: "My Assigned Courses", breadcrumb: "My Courses" },
  "/trainer/learners": { title: "My Learners", breadcrumb: "My Learners" },
  "/trainer/gradebook": { title: "Gradebook", breadcrumb: "Gradebook" },
  "/trainer/events": { title: "Events Catalog", breadcrumb: "Events" },
  "/trainer/profile": { title: "My Profile", breadcrumb: "Profile" },
  "/trainer/notifications": { title: "Notifications", breadcrumb: "Notifications" },
};

export default function TrainerTopbar({ onOpenMobileMenu }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const activeTrainerId = user?.userId || user?.id || "";
  const trainerDisplayName = user?.name || "Trainer";
  const trainerEmail = user?.email || "";
  const trainerInitials =
    trainerDisplayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "TR";
  const [scrolled, setScrolled] = useState(false);

  const [searchFocused, setSearchFocused] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const searchRef = useRef(null);
  const searchWrapperRef = useRef(null);

  const isMac =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/.test(navigator.userAgent);

  const { listQuery, unreadQuery } = useNotificationsFeed({ size: 5, refetchInterval: 30_000 });
  const notifications = listQuery.data || [];
  const unreadCount = unreadQuery.data ?? 0;

  const handleDropdownNotificationClick = useCallback(async (n) => {
    try {
      if (!n.read) {
        await api.put(`/notifications/${n.id}/read`);
        publishDataSync(["notifications"]);
      }
    } catch {
      // ignore error and still navigate
    }
    const route = resolveNotificationRoute(n, user?.role || "trainer");
    navigate(route || "/trainer/notifications");
  }, [navigate, user?.role]);

  const handleKeyDown = useCallback((e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "k") {
      e.preventDefault();
      searchRef.current?.focus();
    } else if (e.key === "Escape") {
      setShowSearchDropdown(false);
      setMobileSearchOpen(false);
    }
  }, [activeTrainerId, user?.role]);

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(event.target)) {
        setShowSearchDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [activeTrainerId, user?.role]);

  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSearchResults([]);
      setShowSearchDropdown(false);
      return;
    }

    setLoading(true);
    setShowSearchDropdown(true);

    const delayDebounceFn = setTimeout(async () => {
      try {
        const lowercaseQuery = searchQuery.toLowerCase();
        const getArray = (val) => {
          if (!val) return [];
          if (Array.isArray(val)) return val;
          if (val.content && Array.isArray(val.content)) return val.content;
          if (val.data && Array.isArray(val.data)) return val.data;
          return [];
        };

        const endpoints = [
          api.get("/assignments").then((r) => ({ category: "Assignments", data: getArray(r.data.data), type: "assignment" })),
          api.get("/quizzes").then((r) => ({ category: "Quizzes", data: getArray(r.data.data), type: "quiz" })),
          api.get("/batches?all=true").then((r) => ({ category: "Batches", data: getArray(r.data.data), type: "batch" })),
          api.get("/events").then((r) => ({ category: "Events", data: getArray(r.data.data), type: "event" })),
          api.get("/submissions").then((r) => ({ category: "Submissions", data: getArray(r.data.data), type: "submission" })),
        ];

        const responses = await Promise.allSettled(endpoints);
        const resultsGrouped = [];

        responses.forEach((res) => {
          if (res.status === "fulfilled") {
            const { category, data, type } = res.value;
            const filtered = data.filter((item) => {
              if (!item) return false;
              const name = (item.name || item.title || item.assignmentTitle || item.studentName || item.code || "").toLowerCase();
              const desc = (item.description || item.subject || "").toLowerCase();
              return name.includes(lowercaseQuery) || desc.includes(lowercaseQuery);
            });

            if (filtered.length > 0) {
              resultsGrouped.push({
                category,
                items: filtered.slice(0, 5).map((item) => {
                  const title = item.name || item.title || item.assignmentTitle || item.studentName || "Unnamed";
                  const description = item.description || item.code || item.subject || (item.score !== undefined ? `Score: ${item.score}` : "");
                  let path = "/trainer";
                  if (type === "assignment") {
                    path = item.id
                      ? `/trainer/gradebook?assignmentId=${encodeURIComponent(item.id)}&type=Assignments&view=completed`
                      : "/trainer/assignments";
                  } else if (type === "quiz") {
                    path = item.id
                      ? `/trainer/quizzes?quizId=${encodeURIComponent(item.id)}`
                      : "/trainer/quizzes";
                  } else if (type === "batch") {
                    path = `/trainer/batches?q=${encodeURIComponent(item.name || item.id || title)}`;
                  } else if (type === "event") {
                    path = item.id ? `/trainer/events/${item.id}` : "/trainer/events";
                  } else if (type === "submission") {
                    path = item.id
                      ? `/trainer/assignments/review/${item.id}${item.assignmentId ? `?assignmentId=${encodeURIComponent(item.assignmentId)}` : ""}`
                      : "/trainer/gradebook";
                  }
                  return { title, description, path };
                }),
              });
            }
          }
        });

        setSearchResults(resultsGrouped);
      } catch {
        setSearchResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  const currentPath =
    location.pathname.endsWith("/") && location.pathname !== "/trainer/"
      ? location.pathname.slice(0, -1)
      : location.pathname;

  const resolveMeta = (path) => {
    if (PATH_METADATA[path]) return PATH_METADATA[path];
    if (path.startsWith("/trainer/assignments/create") || path.startsWith("/trainer/assignments/edit")) {
      return { title: "Configure Assignment", breadcrumb: "Assignments / Configure" };
    }
    if (path.startsWith("/trainer/assignments/review")) {
      return { title: "Submission Review", breadcrumb: "Assignments / Review" };
    }
    if (path.startsWith("/trainer/quizzes/import")) {
      return { title: "Import Quiz Questions", breadcrumb: "Quizzes / Import" };
    }
    if (path.startsWith("/trainer/batches/create") || path.startsWith("/trainer/batches/edit")) {
      return { title: "Configure Batch", breadcrumb: "Batches / Configure" };
    }
    if (path.startsWith("/trainer/events/")) {
      return { title: "Event Details", breadcrumb: "Events / Details" };
    }
    return { title: "Trainer Workspace", breadcrumb: "Workspace" };
  };

  const meta = resolveMeta(currentPath);

  useEffect(() => {
    const main = document.querySelector("main");
    const handler = () => {
      const top = Math.max(window.scrollY || 0, main?.scrollTop || 0);
      setScrolled(top > 2);
    };
    window.addEventListener("scroll", handler, { passive: true });
    main?.addEventListener("scroll", handler, { passive: true });
    return () => {
      window.removeEventListener("scroll", handler);
      main?.removeEventListener("scroll", handler);
    };
  }, []);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <>
      <header
        className={`sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-white px-4 md:px-6 shrink-0 transition-shadow duration-200 ${
          scrolled
            ? "border-slate-200 shadow-[0_1px_3px_0_rgba(0,0,0,0.06)]"
            : "border-slate-200/80"
        }`}
      >
        {/* ── Left: Mobile Menu + Breadcrumb ── */}
        <div className="flex items-center gap-2.5 min-w-0">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              className="md:hidden w-9 h-9 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
            >
              <Menu size={18} />
            </button>
          )}
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="hidden sm:inline text-[12px] font-medium text-slate-400 shrink-0">
              Trainer
            </span>
            <span className="hidden sm:inline text-slate-300 text-[12px]">/</span>
            <span className="text-[13px] font-semibold text-slate-700 truncate">
              {meta.breadcrumb}
            </span>
          </div>
        </div>

        {/* ── Center: Global Search ── */}
        <div ref={searchWrapperRef} className="hidden md:flex flex-1 max-w-md mx-auto relative">
          <div
            className={`w-full flex items-center gap-2 rounded-lg border px-3 h-8 transition-all duration-150 ${
              searchFocused
                ? "border-[#6C1D5F]/40 ring-2 ring-[#6C1D5F]/10 bg-white"
                : "border-slate-200 bg-slate-50/80 hover:bg-slate-100/60 hover:border-slate-300"
            }`}
          >
            <Search size={14} className="text-slate-400 shrink-0" />
            <input
              ref={searchRef}
              type="text"
              aria-label="Search assignments, quizzes, batches, events"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => {
                setSearchFocused(true);
                if (searchQuery.trim().length >= 2) setShowSearchDropdown(true);
              }}
              onBlur={() => setSearchFocused(false)}
              placeholder="Search assignments, quizzes, batches, events..."
              className="flex-1 bg-transparent border-none outline-none text-[13px] text-slate-700 placeholder:text-slate-400 p-0"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setShowSearchDropdown(false);
                }}
                aria-label="Clear search"
                className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
              >
                <X size={13} />
              </button>
            ) : (
              <kbd className="hidden lg:inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-400 leading-none">
                {isMac ? "⌘" : "Ctrl"}
                <span className="text-[9px]">K</span>
              </kbd>
            )}
          </div>

          {showSearchDropdown && (
            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-slate-200 rounded-xl shadow-2xl z-[9999] max-h-80 overflow-y-auto p-1">
              {loading ? (
                <div className="px-4 py-6 text-center text-[13px] text-slate-500 flex items-center justify-center gap-2">
                  <div className="w-4 h-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
                  Searching...
                </div>
              ) : searchResults.length === 0 ? (
                <div className="px-4 py-6 text-center text-[13px] text-slate-400">
                  No results found for "{searchQuery}".
                </div>
              ) : (
                <div className="py-1">
                  {searchResults.map((group) => (
                    <div key={group.category} className="mb-2 last:mb-0">
                      <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        {group.category}
                      </div>
                      {group.items.map((item, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            navigate(item.path);
                            setShowSearchDropdown(false);
                            setSearchQuery("");
                          }}
                          className="w-full flex flex-col items-start px-3 py-2 hover:bg-slate-50 transition-colors text-left rounded-lg cursor-pointer"
                        >
                          <span className="text-[12.5px] font-semibold text-slate-700 truncate w-full">
                            {item.title}
                          </span>
                          {item.description && (
                            <span className="text-[11px] text-slate-400 truncate w-full mt-0.5">
                              {item.description}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Right: Actions ── */}
        <div className="flex items-center gap-2 ml-auto shrink-0">
          <button
            type="button"
            onClick={() => setMobileSearchOpen((v) => !v)}
            aria-label="Toggle search"
            className="md:hidden w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <Search size={16} />
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors relative cursor-pointer"
                aria-label="Notifications"
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#6C1D5F]/60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#6C1D5F]" />
                  </span>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-80 max-w-[calc(100vw-1.5rem)] p-0 rounded-xl shadow-lg border border-slate-200 flex flex-col overflow-hidden bg-white"
              style={{ maxHeight: "min(420px, 80vh)" }}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 shrink-0">
                <span className="text-[13px] font-semibold text-slate-800">Notifications</span>
                {unreadCount > 0 && (
                  <Badge
                    variant="secondary"
                    className="text-[10px] h-5 bg-[#6C1D5F]/10 text-[#6C1D5F] font-semibold"
                  >
                    {unreadCount} new
                  </Badge>
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto">
                <div className="py-1">
                  {notifications.length > 0 ? (
                    notifications.map((n) => {
                      const { icon: Icon, color, bg } = getDropdownIconDetails(n.category);
                      return (
                        <button
                          key={n.id}
                          type="button"
                          className={`w-full flex items-start gap-3 px-4 py-2.5 text-left hover:bg-slate-50 transition-colors cursor-pointer ${
                            !n.read ? "bg-[#6C1D5F]/[0.02]" : ""
                          }`}
                          onClick={() => handleDropdownNotificationClick(n)}
                        >
                          <div className={`shrink-0 w-8 h-8 rounded-lg ${bg} flex items-center justify-center mt-0.5`}>
                            <Icon size={14} className={color} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-[#6C1D5F] shrink-0" />}
                              <span className="text-[12.5px] font-semibold text-slate-700 truncate">
                                {n.title}
                              </span>
                            </div>
                            <p className="text-[11.5px] text-slate-500 mt-0.5 line-clamp-1">{n.description}</p>
                            <span className="text-[10.5px] text-slate-400 mt-0.5 block">
                              {formatRelativeTime(n.createdAt)}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  ) : (
                    <div className="px-4 py-6 text-center text-[12.5px] text-slate-400">
                      No new notifications.
                    </div>
                  )}
                </div>
              </div>

              <div className="shrink-0 border-t border-slate-100 px-4 py-2.5 bg-white">
                <Link
                  to="/trainer/notifications"
                  className="flex items-center justify-center gap-1.5 text-[12px] font-semibold text-[#6C1D5F] hover:text-[#84117C] transition-colors w-full"
                >
                  View All Notifications
                  <ExternalLink size={11} />
                </Link>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Trainer account menu"
                className="flex items-center justify-center rounded-full w-8 h-8 hover:bg-slate-100 transition-colors cursor-pointer select-none"
              >
                <Avatar className="h-7 w-7">
                  <AvatarFallback className="text-xs bg-[#6C1D5F] text-white">{trainerInitials}</AvatarFallback>
                </Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-56 rounded-xl shadow-lg border border-slate-200 p-1 bg-white"
            >
              <div className="px-3 py-2.5 min-w-0">
                <p className="text-[13px] font-bold text-slate-800 truncate">{trainerDisplayName}</p>
                {trainerEmail && (
                  <p className="text-[11px] text-slate-500 mt-0.5 [overflow-wrap:anywhere]">{trainerEmail}</p>
                )}
              </div>
              <DropdownMenuSeparator className="bg-slate-100" />

              <DropdownMenuItem asChild className="focus:bg-[#6C1D5F]/5 focus:text-[#6C1D5F] rounded-lg cursor-pointer">
                <Link to="/trainer/profile" className="flex items-center gap-2.5 px-3 py-2 text-[12.5px] font-medium w-full text-slate-700">
                  <User size={14} />
                  My Profile
                </Link>
              </DropdownMenuItem>

              <DropdownMenuItem asChild className="focus:bg-[#6C1D5F]/5 focus:text-[#6C1D5F] rounded-lg cursor-pointer">
                <Link to="/trainer" className="flex items-center gap-2.5 px-3 py-2 text-[12.5px] font-medium w-full text-slate-700">
                  <LayoutDashboard size={14} />
                  My Workspace
                </Link>
              </DropdownMenuItem>

              <DropdownMenuItem
                onSelect={() => setHelpOpen(true)}
                className="focus:bg-[#6C1D5F]/5 focus:text-[#6C1D5F] rounded-lg cursor-pointer flex items-center gap-2.5 px-3 py-2 text-[12.5px] font-medium text-slate-700"
              >
                <HelpCircle size={14} />
                Help &amp; Support
              </DropdownMenuItem>

              <DropdownMenuSeparator className="bg-slate-100" />

              <DropdownMenuItem
                onSelect={handleLogout}
                className="focus:bg-rose-50 focus:text-rose-600 rounded-lg cursor-pointer flex items-center gap-2.5 px-3 py-2 text-[12.5px] font-medium text-slate-700 hover:text-rose-600"
              >
                <LogOut size={14} className="text-rose-500" />
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Mobile Search Bar */}
      {mobileSearchOpen && (
        <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2.5 relative z-20">
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 h-9">
            <Search size={14} className="text-slate-400 shrink-0" />
            <input
              type="text"
              autoFocus
              aria-label="Mobile search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search assignments, quizzes, batches..."
              className="flex-1 bg-transparent border-none outline-none text-[13px] text-slate-700 placeholder:text-slate-400"
            />
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen(false);
                setSearchQuery("");
                setShowSearchDropdown(false);
              }}
              aria-label="Close mobile search"
              className="text-slate-400 hover:text-slate-700 p-1"
            >
              <X size={14} />
            </button>
          </div>
          {showSearchDropdown && (
            <div className="mt-2 bg-white border border-slate-200 rounded-xl shadow-lg max-h-64 overflow-y-auto p-1">
              {loading ? (
                <div className="px-4 py-4 text-center text-[12.5px] text-slate-500">Searching...</div>
              ) : searchResults.length === 0 ? (
                <div className="px-4 py-4 text-center text-[12.5px] text-slate-400">No results found.</div>
              ) : (
                searchResults.map((group) => (
                  <div key={group.category} className="mb-1.5 last:mb-0">
                    <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase">{group.category}</div>
                    {group.items.map((item, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          navigate(item.path);
                          setMobileSearchOpen(false);
                          setShowSearchDropdown(false);
                          setSearchQuery("");
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-[12.5px] font-medium text-slate-700 truncate"
                      >
                        {item.title}
                      </button>
                    ))}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      <HelpSupportDialog open={helpOpen} onOpenChange={setHelpOpen} portalName="Trainer Workspace" />
    </>
  );
}
