export function normalizeMobileInput(raw = "") {
  const digits = `${raw}`.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(raw = "") {
  return /^[6-9]\d{9}$/.test(normalizeMobileInput(raw));
}

export function isValidEmailAddress(raw = "") {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(`${raw}`.trim());
}

export function formatAccountDateTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return String(iso);
  }
}

export function getPasswordSetupBadge(status) {
  switch (status) {
    case "COMPLETED":
      return {
        label: "Password Set",
        cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
    case "EXPIRED":
      return {
        label: "Temp Expired",
        cls: "bg-rose-50 text-rose-700 border-rose-200",
      };
    case "NO_LOGIN":
      return {
        label: "No Login Account",
        cls: "bg-rose-50 text-rose-700 border-rose-200",
      };
    default:
      return {
        label: "Pending First Login",
        cls: "bg-amber-50 text-amber-700 border-amber-200",
      };
  }
}

export function hasSameIdSelection(a = [], b = []) {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((id) => setB.has(id));
}
