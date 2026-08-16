import assert from "assert";
import {
  buildContinueUserPrompt,
  draftTokenBudget,
  isDraftIncomplete,
  isFinishTruncated,
  mergeContinuation,
} from "../lib/draft-complete";

function testBudget() {
  assert.equal(draftTokenBudget("xai", "first"), 8192);
  assert.ok(draftTokenBudget("xai", "continue") < draftTokenBudget("xai", "first"));
  assert.ok(draftTokenBudget("openrouter", "first") <= 6144);
}

function testFinish() {
  assert.equal(isFinishTruncated("length"), true);
  assert.equal(isFinishTruncated("MAX_TOKENS"), true);
  assert.equal(isFinishTruncated("stop"), false);
}

function testIncompleteMidWord() {
  const cut =
    "국민권익위원회\n의  결  서\n\n4. 판  단\n이상을 종합하면 대응은 불합";
  assert.equal(isDraftIncomplete(cut), true);
}

function testCompleteOpinion() {
  const ok = `국민권익위원회
의  결  서
5. 결  론
부패방지권익위법 제46조 제2항에 따라 피신청인에게 개선을 검토할 것을 의견표명한다.`;
  assert.equal(isDraftIncomplete(ok), false);
}

function testMergeOverlap() {
  const prev = "대응은 불합";
  const next = "불합리하다.\n5. 결  론\n의견표명한다.";
  const m = mergeContinuation(prev, next);
  assert.match(m, /불합리하다/);
  assert.ok(!/불합불합/.test(m));
}

function testMergeRewrite() {
  const prev = "중간글";
  const next =
    "국민권익위원회\n5. 결  론\n피신청인에게 개선할 것을 의견표명한다.";
  assert.equal(mergeContinuation(prev, next), next);
}

function testContinuePrompt() {
  const p = buildContinueUserPrompt("끊긴 초안");
  assert.match(p, /다시 쓰지/);
  assert.match(p, /끊긴 초안/);
}

testBudget();
testFinish();
testIncompleteMidWord();
testCompleteOpinion();
testMergeOverlap();
testMergeRewrite();
testContinuePrompt();
console.log("draft-complete.test.ts ok");
