import assert from "assert";
import {
  assignRoles,
  describeKeyPlan,
  describeProbeNote,
  gradeKey,
  sortForReview,
  sortForWrite,
} from "../lib/key-plan";

function testReviewPrefersGeminiOverOpenRouter() {
  const sorted = sortForReview([
    { provider: "openrouter" as const },
    { provider: "gemini" as const },
    { provider: "claude" as const },
  ]);
  assert.equal(sorted[0].provider, "gemini");
}

function testWritePrefersClaude() {
  const sorted = sortForWrite([
    { provider: "groq" as const },
    { provider: "claude" as const },
    { provider: "gemini" as const },
  ]);
  assert.equal(sorted[0].provider, "claude");
}

function testAssignSplitsReviewAndWrite() {
  const roles = assignRoles([
    { provider: "openrouter" as const, apiKey: "sk-or-aaaaaaaa" },
    { provider: "gemini" as const, apiKey: "AIzaaaaaaaaa" },
  ]);
  assert.equal(roles.reviewer?.provider, "gemini");
  assert.equal(roles.writer?.provider, "openrouter");
}

function testPlanCopy() {
  const one = describeKeyPlan([{ provider: "gemini" }]);
  assert.match(one, /제미나이/);
  const many = describeKeyPlan([
    { provider: "openrouter" },
    { provider: "gemini" },
  ]);
  assert.match(many, /검토 제미나이/);
  assert.match(many, /작성 오픈라우터/);
}

testReviewPrefersGeminiOverOpenRouter();
testWritePrefersClaude();
function testGradeAndProbeNote() {
  const g = gradeKey("gemini", "gemini-2.5-flash");
  assert.equal(g.goodFor, "review");
  assert.match(g.short, /검토/);
  const n = describeProbeNote("openai", "gpt-4o", 12);
  assert.match(n, /챗GPT/);
  assert.match(n, /상/);
}

testAssignSplitsReviewAndWrite();
testPlanCopy();
testGradeAndProbeNote();
console.log("key-plan.test.ts ok");
