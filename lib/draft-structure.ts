/** 법령정보센터·표준 의결서 골격 검사 */

export const REQUIRED_HEADINGS = [
  "의  결  서",
  "신 청 인",
  "피신청인",
  "주    문",
  "이    유",
  "1. 신청원인",
  "2. 피신청인의 주장",
  "3. 사실관계",
  "4. 판",
  "5. 결  론",
] as const;

const FORBIDDEN = [
  /청구인/,
  /피청구인/,
  /공식 의결이 아닙니다/,
  /AI 초안/,
  /확인되지 아니한다/,
];

export type StructureIssue = { code: string; message: string };

export function checkDraftStructure(draft: string): StructureIssue[] {
  const issues: StructureIssue[] = [];
  const text = draft.replace(/\r\n/g, "\n");
  if (!text.includes("국민권익위원회")) {
    issues.push({ code: "agency", message: "표제 「국민권익위원회」가 없습니다." });
  }
  for (const h of REQUIRED_HEADINGS) {
    if (!text.includes(h) && !(h === "4. 판" && /4\.\s*판/.test(text))) {
      issues.push({ code: "heading", message: `필수 표제 없음: ${h}` });
    }
  }
  for (const re of FORBIDDEN) {
    if (re.test(text)) {
      issues.push({ code: "forbidden", message: `금지 표현: ${re}` });
    }
  }
  return issues;
}

export function detectOutcomeFromDraft(draft: string): "correction" | "opinion" | "unknown" {
  if (/제46조\s*제1항/.test(draft) || /시정권고한다/.test(draft)) return "correction";
  if (/제46조\s*제2항/.test(draft) || /의견표명한다/.test(draft)) return "opinion";
  return "unknown";
}

export function splitReasonSections(draft: string): Record<string, string> {
  const text = draft.replace(/\r\n/g, "\n");
  const keys = ["신청원인", "피신청인의 주장", "사실관계", "판단", "결론"] as const;
  const found: { key: string; index: number }[] = [];
  for (const key of keys) {
    const flex = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\ /g, "\\s*").replace(/사실관계/, "사실\\s*관계").replace(/판단/, "판\\s*단").replace(/결론/, "결\\s*론");
    const m = text.match(new RegExp(`\\d+\\.\\s*${flex}`));
    if (m && m.index != null) found.push({ key, index: m.index });
  }
  found.sort((a, b) => a.index - b.index);
  const out: Record<string, string> = {};
  for (let i = 0; i < found.length; i++) {
    const start = found[i].index;
    const end = i + 1 < found.length ? found[i + 1].index : text.length;
    out[found[i].key] = text.slice(start, end).trim();
  }
  return out;
}