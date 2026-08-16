import assert from "assert";
import { parseReviewJson, legalityLabel, formatReviewForDraft } from "../lib/review";
import { buildReviewSystemPrompt, buildUserPrompt } from "../lib/prompt";

function testParseJsonAndRecommend() {
  const parsed = parseReviewJson(`
설명은 무시
{
  "recommend": "correction",
  "confidence": "high",
  "summary": "무단 출근 지시는 위법 소지가 있다.",
  "respondentLegality": "illegal",
  "respondentNote": "병가 중 근무지시는 복무규정에 어긋날 수 있다.",
  "whyRecommend": "처분이 위법하다고 볼 상당한 이유가 있다.",
  "issues": [
    { "point": "병가 중 출근 지시", "law": "국가공무원 복무규정 제18조", "illegal": true, "note": "승인된 병가 기간" }
  ],
  "applyLaws": ["부패방지권익위법 제46조 제1항"],
  "missing": ["병가 승인 문서"]
}
`);
  assert.equal(parsed.recommend, "correction");
  assert.equal(parsed.respondentLegality, "illegal");
  assert.match(legalityLabel(parsed.respondentLegality), /위반/);
  assert.match(formatReviewForDraft(parsed), /시정권고/);
}

function testOpinionKoreanLabel() {
  const parsed = parseReviewJson(
    JSON.stringify({
      recommend: "의견표명",
      confidence: "mid",
      summary: "위법은 아니나 가혹하다.",
      respondentLegality: "lawful",
      respondentNote: "재량 범위 안",
      whyRecommend: "가혹한 사정",
      issues: [],
      applyLaws: [],
      missing: [],
    })
  );
  assert.equal(parsed.recommend, "opinion");
}

function testReviewPromptMentionsArticle46() {
  const sys = buildReviewSystemPrompt();
  assert.match(sys, /제46조/);
  assert.match(sys, /시정권고/);
  assert.match(sys, /의견표명/);
  const user = buildUserPrompt({
    complaintText: "병가",
    complaintFiles: "",
    respondentClaimText: "정당한 지시",
    respondentClaimFiles: "",
    factsText: "2024. 3. 1. 병가",
    factsFiles: "",
    respondent: "시장",
    applicant: "신청인",
    outcome: "correction",
    bags: { gripe: [], appeal: [], cases: [], statutes: [] },
    allowExpand: true,
    gripeScarce: true,
    review: parseReviewJson(
      '{"recommend":"correction","confidence":"high","summary":"x","respondentLegality":"illegal","respondentNote":"n","whyRecommend":"w","issues":[],"applyLaws":[],"missing":[]}'
    ),
  });
  assert.match(user, /내용 검토 메모/);
  assert.match(user, /시정권고/);
}

testParseJsonAndRecommend();
testOpinionKoreanLabel();
testReviewPromptMentionsArticle46();
console.log("review.test.ts ok");
