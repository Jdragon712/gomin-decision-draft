import assert from "assert";
import { classifyResolution, isAdminAppeal, isGripeStyle } from "../lib/cases";

function testAppealTitlesNotGripe() {
  const docs = [
    { title: "민원 이행청구", caseNo: "2025-17688", agency: "국민권익위원회" },
    { title: "도서구매 관련 민원이행청구", caseNo: "2025-05872", agency: "국민권익위원회" },
    { title: "민원 불이행 확인청구", caseNo: "2025-06831", agency: "국민권익위원회" },
    {
      title: "민원거부 처분취소 및 의무이행 심판",
      caseNo: "2011행심제22호",
      agency: "국민권익위원회",
    },
    {
      title: "민원신고 불문처분 취소청구",
      caseNo: "2023-00693",
      agency: "서울특별시행정심판위원회",
    },
  ];
  for (const d of docs) {
    assert.equal(classifyResolution(d), "appeal", d.title);
    assert.equal(isAdminAppeal(d), true, d.title);
    assert.equal(isGripeStyle(d), false, d.title);
  }
}

function testGripeTitlesStayGripe() {
  const docs = [
    { title: "건축허가 관련 고충민원", agency: "국민권익위원회", outcome: "시정권고" },
    { title: "보훈급여 지급 고충", agency: "국민권익위원회", outcome: "의견표명" },
  ];
  for (const d of docs) {
    assert.equal(classifyResolution(d), "gripe", d.title);
  }
}

function testAppealCaseNo() {
  assert.equal(
    classifyResolution({
      title: "민원응대 개선이행청구",
      caseNo: "중앙행심2013-00958",
      agency: "국민권익위원회",
    }),
    "appeal"
  );
}

testAppealTitlesNotGripe();
testGripeTitlesStayGripe();
testAppealCaseNo();
console.log("cases-classify.test.ts ok");
