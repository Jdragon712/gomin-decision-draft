import type { ProviderId } from "./constants";

const SESSION_KEY = "gomin_byok_v1";
const LOCAL_KEY = "gomin_byok_remember_v1";

export type SavedKey = {
  provider: ProviderId;
  apiKey: string;
  model: string;
};

export type ByokState = {
  provider: ProviderId;
  apiKey: string;
  model: string;
  remember: boolean;
  keys?: SavedKey[];
};

export function loadByok(): ByokState | null {
  if (typeof window === "undefined") return null;
  try {
    sessionStorage.removeItem(SESSION_KEY);
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as ByokState;
    const keys = Array.isArray(p.keys) ? p.keys : [];
    if (p?.apiKey && p.apiKey.trim().length >= 8 && p.provider) {
      keys.unshift({
        provider: p.provider,
        apiKey: String(p.apiKey).trim(),
        model: p.model,
      });
    }
    const uniq = keys.filter((k) => k.apiKey && k.apiKey.trim().length >= 8);
    if (!p?.remember || !uniq.length) {
      localStorage.removeItem(LOCAL_KEY);
      return null;
    }
    const first = uniq[0];
    return {
      provider: first.provider,
      apiKey: first.apiKey,
      model: first.model,
      remember: true,
      keys: uniq,
    };
  } catch {
    return null;
  }
}

export function saveByok(state: ByokState) {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(SESSION_KEY);
  const keys = (state.keys || []).filter((k) => k.apiKey.trim().length >= 8);
  if (!state.remember || !keys.length) {
    localStorage.removeItem(LOCAL_KEY);
    return;
  }
  const first = keys[0];
  localStorage.setItem(
    LOCAL_KEY,
    JSON.stringify({
      provider: first.provider,
      apiKey: first.apiKey,
      model: first.model,
      remember: true,
      keys,
    })
  );
}

export function clearByok() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(LOCAL_KEY);
}
