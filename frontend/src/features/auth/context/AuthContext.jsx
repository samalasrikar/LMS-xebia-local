import { createContext, useContext, useState, useCallback, useEffect, useMemo } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ShieldAlert, ArrowLeft, LogIn } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import api from "@/shared/services/api";
import { queryClient } from "@/shared/lib/queryClient";

const AUTH_STORAGE_KEY = "lms_auth_user";
let inflightRefreshPromise = null;

export const ROLE_CONFIG = {
  admin: {
    role: "admin",
    name: "Super Admin",
    email: "admin@xebia.com",
    label: "Admin Console",
    homeRoute: "/admin",
    userId: "a1",
  },
  trainer: {
    role: "trainer",
    name: "Lead Instructor",
    email: "trainer@xebia.com",
    label: "Trainer Workspace",
    homeRoute: "/trainer",
    userId: "t1",
  },
  student: {
    role: "student",
    name: "Learner",
    email: "",
    label: "Student Portal",
    homeRoute: "/student",
    userId: "",
  },
};

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.token && parsed.role && ROLE_CONFIG[parsed.role]) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);

  const persistUser = useCallback((sessionUser) => {
    setUser(sessionUser);
    try {
      if (sessionUser) {
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionUser));
      } else {
        localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const clearCachedAuthQueries = useCallback(() => {
    queryClient.cancelQueries();
    queryClient.clear();
  }, []);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === AUTH_STORAGE_KEY) {
        clearCachedAuthQueries();
        setUser(readStoredUser());
      }
    };
    const onAuthExpired = () => {
      clearCachedAuthQueries();
      setUser(null);
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("lms-auth-expired", onAuthExpired);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("lms-auth-expired", onAuthExpired);
    };
  }, [clearCachedAuthQueries]);

  const refreshUser = useCallback(async () => {
    const stored = readStoredUser();
    if (!stored?.token) return null;
    if (!inflightRefreshPromise) {
      inflightRefreshPromise = api
        .get("/auth/me")
        .then((res) => {
          const me = res.data?.data;
          if (me && me.role && ROLE_CONFIG[me.role]) {
            const nextUser = {
              ...ROLE_CONFIG[me.role],
              ...me,
              userId: me.id,
              mustChangePassword: Boolean(me.mustChangePassword),
              token: stored.token,
            };
            const identityChanged =
              String(stored.userId || stored.id || "") !== String(nextUser.userId || "") ||
              String(stored.role || "") !== String(nextUser.role || "") ||
              Boolean(stored.canEditCourseContent) !== Boolean(nextUser.canEditCourseContent);
            if (identityChanged) {
              clearCachedAuthQueries();
            }
            persistUser(nextUser);
            return nextUser;
          }
          return null;
        })
        .catch(() => null)
        .finally(() => {
          inflightRefreshPromise = null;
        });
    }
    return inflightRefreshPromise;
  }, [persistUser, clearCachedAuthQueries]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const applyAuthSession = useCallback((payload) => {
    if (!payload?.token || !payload?.user) {
      throw new Error("Invalid authentication response from server");
    }
    clearCachedAuthQueries();
    const roleKey = (payload.user.role || "student").toLowerCase();
    const base = ROLE_CONFIG[roleKey] || ROLE_CONFIG.student;
    const sessionUser = {
      ...base,
      ...payload.user,
      role: base.role,
      userId: payload.user.id || base.userId,
      mustChangePassword: Boolean(payload.user.mustChangePassword),
      token: payload.token,
    };
    persistUser(sessionUser);
    return sessionUser;
  }, [persistUser, clearCachedAuthQueries]);

  const loginWithCredentials = useCallback(async (email, password) => {
    const response = await api.post("/auth/login", { email, password });
    return applyAuthSession(response.data?.data);
  }, [applyAuthSession]);

  const changePassword = useCallback(async ({ currentPassword, newPassword, confirmPassword }) => {
    const response = await api.post("/auth/change-password", {
      currentPassword: currentPassword || null,
      newPassword,
      confirmPassword,
    });
    return applyAuthSession(response.data?.data);
  }, [applyAuthSession]);

  const login = useCallback((roleKey, overrides = {}) => {
    const base = ROLE_CONFIG[roleKey] || ROLE_CONFIG.student;
    const sessionUser = { ...base, ...overrides, role: base.role };
    persistUser(sessionUser);
    return sessionUser;
  }, [persistUser]);

  const logout = useCallback(() => {
    const token = user?.token;
    clearCachedAuthQueries();
    persistUser(null);
    if (token) {
      api.post("/auth/logout", null, {
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  }, [user, persistUser, clearCachedAuthQueries]);

  const authValue = useMemo(() => ({
    user,
    login,
    loginWithCredentials,
    changePassword,
    refreshUser,
    logout,
    isAuthenticated: !!(user && user.token),
  }), [user, login, loginWithCredentials, changePassword, refreshUser, logout]);

  return (
    <AuthContext.Provider value={authValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return ctx;
}

export function isPathAllowedForRole(pathname, role) {
  if (!role || !ROLE_CONFIG[role]) return false;
  if (pathname === "/" || pathname === "/login" || pathname === "/change-password") return true;

  if (role === "student") {
    return pathname.startsWith("/student");
  }
  if (role === "trainer") {
    return pathname.startsWith("/trainer");
  }
  if (role === "admin") {
    return (
      pathname.startsWith("/admin") ||
      pathname.startsWith("/learners") ||
      pathname.startsWith("/trainers") ||
      pathname.startsWith("/batches") ||
      pathname.startsWith("/settings") ||
      pathname.startsWith("/categories") ||
      pathname.startsWith("/courses") ||
      pathname.startsWith("/module-management") ||
      pathname.startsWith("/modules") ||
      pathname.startsWith("/curriculum") ||
      pathname.startsWith("/content-library") ||
      pathname.startsWith("/content-builder") ||
      pathname.startsWith("/analytics") ||
      pathname.startsWith("/executive-summary") ||
      pathname.startsWith("/training-effectiveness") ||
      pathname.startsWith("/project-learning-investment") ||
      pathname.startsWith("/fresher-journey") ||
      pathname.startsWith("/skill-gap") ||
      pathname.startsWith("/predictive-analytics") ||
      pathname.startsWith("/learning/") ||
      pathname.startsWith("/ai-transformation") ||
      pathname.startsWith("/certifications") ||
      pathname.startsWith("/flagship-programs") ||
      pathname.startsWith("/learning-champions")
    );
  }
  return false;
}

export function ProtectedRoute({ allowedRoles }) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (!user || !user.token) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  }

  if (user.mustChangePassword && location.pathname !== "/change-password") {
    return <Navigate to="/change-password" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const roleMeta = ROLE_CONFIG[user.role] || ROLE_CONFIG.student;
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert size={26} />
          </div>
          <div className="space-y-2">
            <span className="inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-100">
              403 • Access Restricted
            </span>
            <h1 className="text-xl font-bold text-slate-900">Unauthorized Page</h1>
            <p className="text-[13px] text-slate-500 leading-relaxed">
              Your active session (<span className="font-semibold text-slate-700">{roleMeta.label}</span>) does not have permission to access{" "}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[12px]">{location.pathname}</code>.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <Button
              type="button"
              onClick={() => navigate(roleMeta.homeRoute, { replace: true })}
              className="flex-1 bg-[#6C1D5F] hover:bg-[#4A1E47] text-white font-semibold h-10"
            >
              <ArrowLeft size={15} />
              Go to {roleMeta.label}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate("/login")}
              className="flex-1 border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold h-10"
            >
              <LogIn size={15} />
              Switch Role
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
