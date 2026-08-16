import assert from "assert";
import { readFileSync } from "fs";
import { join } from "path";
import { outcomeOf } from "../lib/decision-form";
import { detectOutcomeFromDraft } from "../lib/draft-structure";

type Fixture = {
  correctionConclusions: string[];
  opinionConclusions: string[];
  orders: string[];
};

const fixture: Fixture = JSON.parse(
  readFileSync(join(__dirname, "fixtures/manual-appendix.json"), "utf8")
);

function testAllCorrectionUseArticle1() {
  assert.ok(fixture.correctionConclusions.length >= 5);
  for (const c of fixture.correctionConclusions) {
    assert.match(c, /제46조\s*제1항/, c);
    assert.match(c, /상당한 이유가 있으므로/, c);
    assert.match(c, /시정을 권고하기로/, c);
    assert.doesNotMatch(c, /제2항/);
    assert.equal(detectOutcomeFromDraft(c), "correction");
  }
}

function testAllOpinionUseArticle2() {
  assert.ok(fixture.opinionConclusions.length >= 2);
  for (const c of fixture.opinionConclusions) {
    assert.match(c, /제46조\s*제2항/, c);
    assert.match(c, /상당한 이유가 있다고 인정되므로/, c);
    assert.match(c, /의견을 표명하기로/, c);
    assert.doesNotMatch(c, /제1항/);
    assert.equal(detectOutcomeFromDraft(c), "opinion");
  }
}

function testOrdersMatchOutcome() {
  const corrOrders = fixture.orders.filter((o) => /시정\s*권고한다/.test(o));
  const opinOrders = fixture.orders.filter((o) => /의견표명한다/.test(o));
  assert.ok(corrOrders.length >= 5, `got ${corrOrders.length} correction orders`);
  assert.ok(opinOrders.length >= 2, `got ${opinOrders.length} opinion orders`);
  for (const o of corrOrders) {
    assert.match(o, /피신청인에게/);
  }
}

function testTemplatesAlignWithCorpus() {
  const c = outcomeOf("correction").conclusion;
  const o = outcomeOf("opinion").conclusion;
  assert.match(c, /상당한 이유가 있으므로/);
  assert.match(c, /제46조 제1항/);
  assert.match(c, /시정을 권고하기로/);
  assert.match(o, /상당한 이유가 있다고 인정되므로/);
  assert.match(o, /제46조 제2항/);
  assert.match(o, /의견을 표명하기로/);
}

const tests = [
  testAllCorrectionUseArticle1,
  testAllOpinionUseArticle2,
  testOrdersMatchOutcome,
  testTemplatesAlignWithCorpus,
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
if (failed) process.exit(1);
console.log(
  `passed ${tests.length} (manual appendix ${fixture.correctionConclusions.length}+${fixture.opinionConclusions.length} conclusions)`
);
