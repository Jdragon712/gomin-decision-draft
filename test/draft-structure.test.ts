import assert from "assert";
import {
  checkDraftStructure,
  detectOutcomeFromDraft,
  splitReasonSections,
} from "../lib/draft-structure";
import { blankDecisionDraft, outcomeOf } from "../lib/decision-form";
import { buildSystemPrompt, buildUserPrompt } from "../lib/prompt";
import { looksLikeFullDecision, splitDecisionDump } from "../lib/split-input";

function emptyBags() {
  return { gripe: [], appeal: [], cases: [], statutes: [] };
}

function testBlankTemplate() {
  const draft = blankDecisionDraft({
    outcome: "correction",
    applicant: "",
    respondent: "",
  });
  const issues = checkDraftStructure(draft);
  assert.deepStrictEqual(issues, [], issues.map((i) => i.message).join("; "));
  assert.match(draft, /1\. 신청원인/);
  assert.match(draft, /2\. 피신청인의 주장/);
  assert.match(draft, /3\. 사실관계/);
}

function testPromptUsesFactsAndBlanks() {
  const sys = buildSystemPrompt("opinion");
  assert.match(sys, /제46조 제2항/);
  assert.match(sys, /신청원인/);
  assert.match(sys, /신청인\/피신청인/);

  const user = buildUserPrompt({
    complaintText: "병가 중 근무를 강요받았다.",
    complaintFiles: "",
    respondentClaimText: "",
    respondentClaimFiles: "",
    factsText: "2024. 3. 1. 병가 승인. 2024. 3. 5. 출근 지시.",
    factsFiles: "",
    respondent: "○○○시장",
    applicant: "○○○",
    outcome: "opinion",
    bags: emptyBags(),
    allowExpand: true,
    gripeScarce: true,
  });
  assert.match(user, /사실관계\(조사 내용\)/);
  assert.match(user, /병가 승인/);
  assert.match(user, /공란/);
}

function testOutcomePhrases() {
  const c = outcomeOf("correction");
  const o = outcomeOf("opinion");
  assert.match(c.conclusion, /상당한 이유가 있으므로/);
  assert.match(c.conclusion, /제46조 제1항/);
  assert.match(o.conclusion, /상당한 이유가 있다고 인정되므로/);
  assert.match(o.conclusion, /제46조 제2항/);
}

function testDetectOutcome() {
  assert.equal(
    detectOutcomeFromDraft("피신청인에게 처분을 취소할 것을 시정권고한다.\n제46조 제1항"),
    "correction"
  );
  assert.equal(
    detectOutcomeFromDraft("상당한 이유가 있다고 인정되므로 제46조 제2항에 따라"),
    "opinion"
  );
}

function testSplitSections() {
  const sample = `
이    유
1. 신청원인
주택 증축을 허용해 달라.
2. 피신청인의 주장
관광지 조성계획 지역이라 불허한다.
3. 사실관계
1998. 4. 27. 조성계획이 승인되었다.
4. 판  단
가. 관계법령
관광진흥법
5. 결  론
시정을 권고하기로 하여 주문과 같이 의결한다.
`;
  const parts = splitReasonSections(sample);
  assert.match(parts["신청원인"], /증축/);
  assert.match(parts["피신청인의 주장"], /불허/);
  assert.match(parts["사실관계"], /1998/);
  assert.match(parts["판단"], /관광진흥법/);
  assert.match(parts["결론"], /시정을 권고/);
}

function testSplitDump() {
  const raw = `
주    문
시정권고한다
1. 신청원인
집을 짓게 해 달라.
2. 피신청인의 주장
도로에 접하지 않는다.
3. 사실관계
2018. 5. 2. 건축신고를 하였다.
4. 판  단
가. 관계법령
`;
  assert.equal(looksLikeFullDecision(raw), true);
  const p = splitDecisionDump(raw);
  assert.match(p.cause, /집을 짓게/);
  assert.match(p.claim, /도로/);
  assert.match(p.facts, /2018/);
}

function testNoForbiddenInSystem() {
  const sys = buildSystemPrompt("correction");
  const issues = checkDraftStructure(
    `국민권익위원회
의  결  서
신 청 인
피신청인
주    문
시정권고한다
이    유
1. 신청원인
2. 피신청인의 주장
3. 사실관계
4. 판  단
5. 결  론
제46조 제1항`
  );
  assert.deepStrictEqual(issues, []);
  assert.match(sys, /짧으면 실패/);
}

const tests = [
  testBlankTemplate,
  testPromptUsesFactsAndBlanks,
  testOutcomePhrases,
  testDetectOutcome,
  testSplitSections,
  testSplitDump,
  testNoForbiddenInSystem,
];

let failed = 0;
for (const t of tests) {
  try {
    t();
    console.log("ok", t.name);
  } catch (e) {
    failed += 1;
    console.error("FAIL", t.name, e);
  }
}
if (failed) {
  process.exit(1);
}
console.log(`passed ${tests.length}`);
