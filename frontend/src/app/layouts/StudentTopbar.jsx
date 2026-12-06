import React, { useState, useEffect, useCallback, useRef } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import {
  Bell,
  Search,
  User,
  Settings,
  BookOpen,
  HelpCircle,
  LogOut,
  ClipboardList,
  Megaphone,
  MessageSquare,
  ExternalLink,
  Menu,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import { Avatar, AvatarImage, AvatarFallback } from "@/shared/components/ui/avatar";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import api from "@/shared/services/api";
import { useAuth } from "@/features/auth/context/AuthContext";
import { publishDataSync } from "@/shared/utils/dataSync";
import { resolveNotificationRoute } from "@/shared/utils/notificationRouting";
import { useNotificationsFeed } from "@/shared/hooks/usePortalQueries";
import { queryClient } from "@/shared/lib/queryClient";
import HelpSupportDialog from "./HelpSupportDialog";

const PATH_METADATA = {
  "/student": { title: "Dashboard", breadcrumb: "Dashboard" },
  "/student/courses": { title: "My Courses", breadcrumb: "Courses" },
  "/student/calendar": { title: "Calendar", breadcrumb: "Calendar" },
  "/student/events": { title: "Events", breadcrumb: "Events" },
  "/student/assessments": { title: "Assessments Dashboard", breadcrumb: "Assessments" },
  "/student/assignments": { title: "Assessments Dashboard", breadcrumb: "Assessments" },
  "/student/quizzes": { title: "Assessments Dashboard", breadcrumb: "Assessments" },
  "/student/grades": { title: "Academic Record", breadcrumb: "Grades" },
  "/student/analytics": { title: "Analytics", breadcrumb: "Analytics" },
  "/student/downloads": { title: "Downloads", breadcrumb: "Downloads" },
  "/student/assistant": { title: "AI Assistant", breadcrumb: "AI Assistant" },
  "/student/notifications": { title: "Notifications", breadcrumb: "Notifications" },
  "/student/profile": { title: "Profile", breadcrumb: "Profile" },
  "/student/settings": { title: "Settings", breadcrumb: "Settings" },
};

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

export default function StudentTopbar({ onOpenMobileMenu }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const activeStudentId = user?.userId || user?.id || "";
  const studentDisplayName = user?.name || "Learner";
  const studentEmail = user?.email || "";
  const studentInitials = studentDisplayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "LR";
  const searchRef = useRef(null);
  const searchWrapperRef = useRef(null);

  const [searchFocused, setSearchFocused] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const { listQuery, unreadQuery } = useNotificationsFeed({ size: 5, refetchInterval: 30_000 });
  const notifications = listQuery.data || [];
  const unreadCount = unreadQuery.data ?? 0;
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const handleDropdownNotificationClick = useCallback(async (n) => {
    try {
      if (!n.read) {
        await api.put(`/notifications/${n.id}/read`);
        queryClient.invalidateQueries({ queryKey: ["lms"] });
        publishDataSync(["notifications"]);
      }
    } catch {
      // ignore error and still navigate
    }
    const route = resolveNotificationRoute(n, user?.role || "student");
    navigate(route || "/student/notifications");
  }, [navigate, user?.role]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(event.target)) {
        setShowSearchDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [activeStudentId, user?.role]);

  useEffect(() => {
    if (searchValue.trim().length < 2) {
      setSearchResults([]);
      setShowSearchDropdown(false);
      return;
    }

    setLoading(true);
    setShowSearchDropdown(true);

    const delayDebounceFn = setTimeout(async () => {
      try {
        const lowercaseQuery = searchValue.toLowerCase();
        const studentId = activeStudentId;
        const getArray = (val) => {
          if (!val) return [];
          if (Array.isArray(val)) return val;
          if (val.content && Array.isArray(val.content)) return val.content;
          if (val.data && Array.isArray(val.data)) return val.data;
          return [];
        };

        const endpoints = [
          api.get("/courses").then((r) => ({ category: "Courses", data: getArray(r.data.data), type: "course" })),
          api.get("/assignments/paginated", { params: { studentId, q: searchValue, page: 0, size: 5 } }).then((r) => ({ category: "Assignments", data: getArray(r.data.data), type: "assignment" })),
          api.get("/quizzes/paginated", { params: { studentId, q: searchValue, page: 0, size: 5 } }).then((r) => ({ category: "Quizzes", data: getArray(r.data.data), type: "quiz" })),
          api.get("/resources", { params: { studentId, q: searchValue, page: 0, size: 5 } }).then((r) => ({ category: "Resources", data: getArray(r.data.data), type: "resource" })),
          api.get("/grades", { params: { studentId, q: searchValue, page: 0, size: 5 } }).then((r) => ({ category: "Grades", data: getArray(r.data.data), type: "grade" })),
          api.get("/events").then((r) => ({ category: "Events", data: getArray(r.data.data), type: "event" })),
        ];

        const responses = await Promise.allSettled(endpoints);
        const resultsGrouped = [];

        responses.forEach((res) => {
          if (res.status === "fulfilled") {
            const { category, data, type } = res.value;
            const filtered = data.filter((item) => {
              if (!item) return false;
              const name = (item.name || item.title || item.courseName || item.subject || "").toLowerCase();
              const desc = (item.description || item.code || item.fileType || "").toLowerCase();
              return name.includes(lowercaseQuery) || desc.includes(lowercaseQuery);
            });

            if (filtered.length > 0) {
              resultsGrouped.push({
                category,
                items: filtered.slice(0, 5).map((item) => {
                  const title = item.name || item.title || item.courseName || item.subject || "Unnamed";
                  const description = item.description || item.code || item.fileType || "";
                  let path = "/student";
                  if (type === "course") path = item.id ? `/student/courses/${item.id}` : "/student/courses";
                  else if (type === "assignment") path = item.id ? `/student/assignments/${item.id}` : "/student/assignments";
                  else if (type === "quiz") path = "/student/quizzes";
                  else if (type === "resource") path = "/student/downloads";
                  else if (type === "grade") path = `/student/grades?q=${encodeURIComponent(item.course || title)}`;
                  else if (type === "event") path = item.id ? `/student/events/${item.id}` : "/student/events";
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
  }, [searchValue]);

  const currentPath =
    location.pathname.endsWith("/") && location.pathname !== "/student/"
      ? location.pathname.slice(0, -1)
      : location.pathname;

  const resolveMeta = (path) => {
    if (PATH_METADATA[path]) return PATH_METADATA[path];
    if (/^\/student\/courses\/[^/]+\/learn$/.test(path)) {
      return { title: "Lesson Viewer", breadcrumb: "Courses / Lesson Viewer" };
    }
    if (/^\/student\/courses\/[^/]+\/modules\/[^/]+\/lessons\/[^/]+$/.test(path)) {
      return { title: "Lesson Viewer", breadcrumb: "Courses / Lesson Viewer" };
    }
    if (/^\/student\/courses\/[^/]+\/modules\/[^/]+$/.test(path)) {
      return { title: "Module", breadcrumb: "Courses / Module" };
    }
    if (/^\/student\/courses\/[^/]+\/completed$/.test(path)) {
      return { title: "Course Completed", breadcrumb: "Courses / Completed" };
    }
    if (/^\/student\/courses\/[^/]+$/.test(path)) {
      return { title: "Course Overview", breadcrumb: "Courses / Overview" };
    }
    if (/^\/student\/events\/[^/]+$/.test(path)) {
      return { title: "Event Details", breadcrumb: "Events / Details" };
    }
    if (/^\/student\/assignments\/[^/]+/.test(path)) {
      return { title: "Assignment", breadcrumb: "Assessments / Assignment" };
    }
    return { title: "Student Portal", breadcrumb: "Home" };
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

  const handleKeyDown = useCallback((e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "k") {
      e.preventDefault();
      searchRef.current?.focus();
    } else if (e.key === "Escape") {
      setShowSearchDropdown(false);
      setMobileSearchOpen(false);
    }
  }, [activeStudentId, user?.role]);

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const isMac =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/.test(navigator.userAgent);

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
              Student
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
              aria-label="Search courses, assignments, resources"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              onFocus={() => {
                setSearchFocused(true);
                if (searchValue.trim().length >= 2) setShowSearchDropdown(true);
              }}
              onBlur={() => setSearchFocused(false)}
              placeholder="Search courses, assignments, resources..."
              className="flex-1 bg-transparent border-none outline-none text-[13px] text-slate-700 placeholder:text-slate-400 p-0"
            />
            {searchValue ? (
              <button
                type="button"
                onClick={() => {
                  setSearchValue("");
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
                  No results found for "{searchValue}".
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
                            setSearchValue("");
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

          {/* Notifications dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-slate-500 hover:text-slate-700 relative"
                aria-label="Notifications"
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#6C1D5F]/60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#6C1D5F]" />
                  </span>
                )}
              </Button>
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
                  to="/student/notifications"
                  className="flex items-center justify-center gap-1.5 text-[12px] font-semibold text-[#6C1D5F] hover:text-[#84117C] transition-colors w-full"
                >
                  View All Notifications
                  <ExternalLink size={11} />
                </Link>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Profile dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Student account menu"
                className="flex items-center justify-center rounded-full w-8 h-8 hover:bg-slate-100 transition-colors cursor-pointer select-none"
              >
                <Avatar className="h-7 w-7">
                  <AvatarFallback className="text-xs bg-[#6C1D5F] text-white">
                    {studentInitials}
                  </AvatarFallback>
                </Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-52 rounded-xl shadow-lg border border-slate-200 p-1 bg-white"
            >
              <div className="px-3 py-2.5">
                <p className="text-[13px] font-semibold text-slate-800">{studentDisplayName}</p>
                {studentEmail && (
                  <p className="text-[11px] text-slate-500 mt-0.5">{studentEmail}</p>
                )}
              </div>
              <DropdownMenuSeparator className="bg-slate-100" />

              <DropdownMenuItem asChild className="focus:bg-[#6C1D5F]/5 focus:text-[#6C1D5F] rounded-lg cursor-pointer">
                <Link to="/student/profile" className="flex items-center gap-2.5 px-3 py-2 text-[12.5px] font-medium w-full text-slate-700">
                  <User size={14} />
                  My Profile
                </Link>
              </DropdownMenuItem>

              <DropdownMenuItem asChild className="focus:bg-[#6C1D5F]/5 focus:text-[#6C1D5F] rounded-lg cursor-pointer">
                <Link to="/student/courses" className="flex items-center gap-2.5 px-3 py-2 text-[12.5px] font-medium w-full text-slate-700">
                  <BookOpen size={14} />
                  My Courses
                </Link>
              </DropdownMenuItem>

              <DropdownMenuItem asChild className="focus:bg-[#6C1D5F]/5 focus:text-[#6C1D5F] rounded-lg cursor-pointer">
                <Link to="/student/settings" className="flex items-center gap-2.5 px-3 py-2 text-[12.5px] font-medium w-full text-slate-700">
                  <Settings size={14} />
                  Settings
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
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Search courses, assignments, resources..."
              className="flex-1 bg-transparent border-none outline-none text-[13px] text-slate-700 placeholder:text-slate-400"
            />
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen(false);
                setSearchValue("");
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
                          setSearchValue("");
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

      <HelpSupportDialog open={helpOpen} onOpenChange={setHelpOpen} portalName="Student Portal" />
    </>
  );
}
