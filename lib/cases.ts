export type CaseItem = {
  id: string;
  title: string;
  caseNo?: string;
  date?: string;
  agency?: string;
  outcome?: string;
  summary?: string;
  detailPath?: string;
  url?: string;
  kind: "gripe" | "appeal" | "case" | "statute";
};

export type SearchBags = {
  gripe: CaseItem[];
  appeal: CaseItem[];
  cases: CaseItem[];
  statutes: CaseItem[];
};

function portalHtml(path?: string) {
  if (!path) return "https://www.law.go.kr/";
  if (path.startsWith("http")) return path;
  return `https://www.law.go.kr${path}`;
}

function mapItem(raw: any, kind: CaseItem["kind"]): CaseItem {
  return {
    id: String(raw.id || raw.apiId || raw.title || Math.random()),
    title: raw.title || "(제목 없음)",
    caseNo: raw.caseNo || "",
    date: raw.date || "",
    agency: raw.agency || "",
    outcome: raw.outcome || "",
    summary: raw.summary || "",
    detailPath: raw.detailPath || raw.url || "",
    url: portalHtml(raw.detailPath || raw.url || ""),
    kind,
  };
}

function blob(doc: any) {
  return [doc.title, doc.caseNo, doc.agency, doc.outcome, doc.summary]
    .map((s) => String(s || ""))
    .join(" ");
}

/** 중앙행심·시도 행심 재결. 권익위가 행심을 맡더라도 고충 의결이 아님. */
export function isAdminAppeal(doc: any) {
  const agency = doc.agency || "";
  const caseNo = doc.caseNo || "";
  const title = doc.title || "";
  if (/행정심판/.test(agency)) return true;
  if (/행심/.test(caseNo)) return true;
  if (/중앙행심/.test(caseNo)) return true;
  if (/도행정|시행정|광역|특별자치/.test(agency) && /심판|위원회/.test(agency))
    return true;
  if (
    /이행청구|확인청구|취소청구|무효확인|의무이행|거부처분|집행정지|재결|심판청구/.test(
      title
    )
  ) {
    return true;
  }
  if (/청구$/.test(title.trim()) && !/고충|시정권고|의견표명/.test(title)) {
    return true;
  }
  return false;
}

/** 고충민원 의결(시정권고·의견표명)만 */
export function isGripeStyle(doc: any) {
  if (isAdminAppeal(doc)) return false;
  const t = blob(doc);
  if (/고충민원|고충 의결|시정권고|의견표명/.test(t)) return true;
  return false;
}

export function classifyResolution(doc: any): "gripe" | "appeal" | "skip" {
  if (isAdminAppeal(doc)) return "appeal";
  if (isGripeStyle(doc)) return "gripe";
  return "skip";
}

function itemKey(it: CaseItem) {
  return `${it.caseNo || ""}|${it.title}`.replace(/\s+/g, "");
}

function mergeItems(a: CaseItem[], b: CaseItem[], limit = 8) {
  const seen = new Set<string>();
  const out: CaseItem[] = [];
  for (const it of [...a, ...b]) {
    const k = itemKey(it);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(it);
    if (out.length >= limit) break;
  }
  return out;
}

async function fetchBucket(baseUrl: string, q: string): Promise<SearchBags> {
  const empty: SearchBags = { gripe: [], appeal: [], cases: [], statutes: [] };
  const url = `${baseUrl.replace(/\/$/, "")}/api/search?q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return empty;
  const data = await res.json().catch(() => ({}));
  const resolutions = data?.results?.resolutions?.items || [];
  const cases = data?.results?.cases?.items || data?.results?.prec?.items || [];
  const statutes =
    data?.results?.statutes?.items || data?.results?.law?.items || [];
  const gripe: CaseItem[] = [];
  const appeal: CaseItem[] = [];
  for (const r of resolutions) {
    const kind = classifyResolution(r);
    if (kind === "gripe") gripe.push(mapItem(r, "gripe"));
    else if (kind === "appeal") appeal.push(mapItem(r, "appeal"));
  }
  return {
    gripe,
    appeal,
    cases: (cases as any[]).map((c) => mapItem(c, "case")),
    statutes: (statutes as any[]).map((s) => mapItem(s, "statute")),
  };
}

export async function searchCases(
  baseUrl: string,
  query: string
): Promise<SearchBags> {
  const q = query.trim();
  const empty: SearchBags = { gripe: [], appeal: [], cases: [], statutes: [] };
  if (!q) return empty;

  const extras = [`고충민원 ${q}`, `행정심판 ${q}`, `${q} 판결`];
  const parts = await Promise.all([
    fetchBucket(baseUrl, q),
    ...extras.map((eq) => fetchBucket(baseUrl, eq)),
  ]);
  return parts.reduce(
    (acc, cur) => ({
      gripe: mergeItems(acc.gripe, cur.gripe),
      appeal: mergeItems(acc.appeal, cur.appeal),
      cases: mergeItems(acc.cases, cur.cases),
      statutes: mergeItems(acc.statutes, cur.statutes),
    }),
    empty
  );
}
