import type { DecisionOutcome } from "./decision-form";

export type RespondentLegality = "illegal" | "improper" | "lawful" | "unclear";
export type ReviewConfidence = "high" | "mid" | "low";

export type ReviewIssue = {
  point: string;
  law: string;
  illegal: boolean | null;
  note: string;
};

export type ReviewResult = {
  recommend: DecisionOutcome;
  confidence: ReviewConfidence;
  summary: string;
  respondentLegality: RespondentLegality;
  respondentNote: string;
  whyRecommend: string;
  issues: ReviewIssue[];
  applyLaws: string[];
  missing: string[];
};

const LEGALITY: RespondentLegality[] = [
  "illegal",
  "improper",
  "lawful",
  "unclear",
];

export function legalityLabel(v: RespondentLegality) {
  if (v === "illegal") return "법령·지침 위반 가능성이 큼";
  if (v === "improper") return "위법까지는 아니나 부당할 수 있음";
  if (v === "lawful") return "현행 법령·지침에 어긋난다고 보기 어려움";
  return "자료만으로는 위법 여부를 단정하기 어려움";
}

export function confidenceLabel(v: ReviewConfidence) {
  if (v === "high") return "확신 큼";
  if (v === "mid") return "보통";
  return "자료가 적어 낮음";
}

export function formatReviewForDraft(r: ReviewResult) {
  const issues = r.issues
    .map(
      (it, i) =>
        `${i + 1}. ${it.point} / ${it.law || "법령 특정 불가"} / ${
          it.illegal === true ? "위반 가능" : it.illegal === false ? "위반으로 보기 어려움" : "불명"
        } / ${it.note}`
    )
    .join("\n");
  return `추천 유형: ${r.recommend === "correction" ? "시정권고(제46조 제1항)" : "의견표명(제46조 제2항)"}
확신: ${r.confidence}
피신청인 처분의 적법성: ${legalityLabel(r.respondentLegality)}
${r.respondentNote}
추천 이유: ${r.whyRecommend}
쟁점:
${issues || "(없음)"}
적용 법령 후보: ${r.applyLaws.join("; ") || "(없음)"}
부족한 자료: ${r.missing.join("; ") || "(없음)"}`;
}

export function parseReviewJson(raw: string): ReviewResult {
  const text = String(raw || "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new Error("검토 결과를 읽지 못했습니다. 다시 눌러 주세요.");
  }
  let data: any;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error("검토 결과 형식이 올바르지 않습니다. 다시 눌러 주세요.");
  }
  const rec =
    data.recommend === "opinion" || data.recommend === "correction"
      ? data.recommend
      : data.recommend === "시정권고"
        ? "correction"
        : data.recommend === "의견표명"
          ? "opinion"
          : "";
  if (rec !== "correction" && rec !== "opinion") {
    throw new Error("시정권고·의견표명 추천을 받지 못했습니다. 다시 눌러 주세요.");
  }
  const legality = LEGALITY.includes(data.respondentLegality)
    ? data.respondentLegality
    : "unclear";
  const conf: ReviewConfidence =
    data.confidence === "high" || data.confidence === "mid"
      ? data.confidence
      : "low";
  const issues: ReviewIssue[] = Array.isArray(data.issues)
    ? data.issues.slice(0, 12).map((it: any) => ({
        point: String(it?.point || "").trim(),
        law: String(it?.law || "").trim(),
        illegal:
          it?.illegal === true ? true : it?.illegal === false ? false : null,
        note: String(it?.note || "").trim(),
      }))
    : [];
  return {
    recommend: rec,
    confidence: conf,
    summary: String(data.summary || "").trim(),
    respondentLegality: legality,
    respondentNote: String(data.respondentNote || "").trim(),
    whyRecommend: String(data.whyRecommend || data.why || "").trim(),
    issues: issues.filter((it) => it.point),
    applyLaws: Array.isArray(data.applyLaws)
      ? data.applyLaws.map((s: any) => String(s).trim()).filter(Boolean).slice(0, 16)
      : [],
    missing: Array.isArray(data.missing)
      ? data.missing.map((s: any) => String(s).trim()).filter(Boolean).slice(0, 10)
      : [],
  };
}
