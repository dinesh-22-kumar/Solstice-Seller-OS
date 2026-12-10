const LICENSE_STORAGE_KEY = "solstice_pro_license_v1";

// Format for manual/early-access keys like SOL-PRO-2026-XXXX
const KEY_REGEX = /^SOL-PRO-[A-Z0-9]{4,8}-[A-Z0-9]{4,8}$/i;

export function getSavedLicense() {
  try {
    const raw = localStorage.getItem(LICENSE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.key && KEY_REGEX.test(parsed.key)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function isProUnlocked() {
  return Boolean(getSavedLicense());
}

export function activateProLicense(rawKey, email = "") {
  const normalized = String(rawKey || "").trim().toUpperCase();
  if (!KEY_REGEX.test(normalized)) {
    return {
      ok: false,
      error: "Invalid key format. Use SOL-PRO-XXXX-XXXX (e.g. SOL-PRO-LAUNCH-2026).",
    };
  }

  const record = {
    key: normalized,
    email: String(email || "").trim(),
    plan: "PRO_MONTHLY_299",
    activatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(record));
  } catch {}

  return { ok: true, license: record };
}

export function clearProLicense() {
  try {
    localStorage.removeItem(LICENSE_STORAGE_KEY);
  } catch {}
}