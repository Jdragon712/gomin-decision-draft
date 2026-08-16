/** GitHub Pages에서는 Vercel API를 부른다. 로컬·Vercel은 같은 주소. */
export const API_BASE = String(
  process.env.NEXT_PUBLIC_API_BASE || ""
).replace(/\/$/, "");

export function apiUrl(path: string) {
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}${p}`;
}
