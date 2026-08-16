/** 법령정보센터 의결서 전문을 한 칸에 붙여 넣은 경우 항목별로 나눈다. */

export type SplitParts = {
  cause: string;
  claim: string;
  facts: string;
};

const MARKS: { key: keyof SplitParts; re: RegExp }[] = [
  { key: "cause", re: /(?:^|\n)\s*(?:\d+\.\s*)?신청\s*원인/ },
  { key: "claim", re: /(?:^|\n)\s*(?:\d+\.\s*)?피신청인[의]?\s*(?:의\s*)?(?:주장|의견)/ },
  { key: "facts", re: /(?:^|\n)\s*(?:\d+\.\s*)?사실\s*관계/ },
];

export function looksLikeFullDecision(text: string) {
  const t = text || "";
  const hits = MARKS.filter((m) => m.re.test(t)).length;
  return hits >= 2 || (/주\s*문/.test(t) && /판\s*단/.test(t));
}

export function splitDecisionDump(raw: string): SplitParts {
  const text = (raw || "").replace(/\r\n/g, "\n");
  const found: { key: keyof SplitParts; index: number }[] = [];
  for (const m of MARKS) {
    const match = text.match(m.re);
    if (match && match.index != null) found.push({ key: m.key, index: match.index });
  }
  found.sort((a, b) => a.index - b.index);
  const out: SplitParts = { cause: "", claim: "", facts: "" };
  if (!found.length) {
    out.cause = text.trim();
    return out;
  }
  const first = found[0].index;
  const preface = text.slice(0, first).trim();
  for (let i = 0; i < found.length; i++) {
    const start = found[i].index;
    const end = i + 1 < found.length ? found[i + 1].index : text.length;
    let chunk = text.slice(start, end).replace(/^(?:\d+\.\s*)?[^\n]{0,40}\n?/, "").trim();
    out[found[i].key] = chunk;
  }
  if (!out.cause && preface) out.cause = preface;
  return out;
}

export function mergeIfEmpty(current: string, incoming: string) {
  if (current.trim()) return current;
  return (incoming || "").trim();
}

export function lawSearchUrl(name: string) {
  const q = name.replace(/\s+/g, " ").trim();
  if (!q) return "";
  return `https://www.law.go.kr/lsSc.do?menuId=1&query=${encodeURIComponent(q)}`;
}

export function decisionPortalUrl() {
  return "https://www.law.go.kr/decsnDocSc.do?menuId=11&subMenuId=713&tabMenuId=715";
}
