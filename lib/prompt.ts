import type { CaseItem, SearchBags } from "./cases";
import { type DecisionOutcome, outcomeOf } from "./decision-form";
import { formatReviewForDraft, type ReviewResult } from "./review";

/**
 * 국민권익위원회 「표준 의결서 작성 매뉴얼」 골격
 * 표제부 + 별지(이유). 수기: 의안번호·민원표시·의결일
 */
export function buildSystemPrompt(outcome: DecisionOutcome) {
  const o = outcomeOf(outcome);
  return `당신은 국민권익위원회 고충민원 **의결서** 문안을 작성하는 서기입니다.
「표준 의결서 작성 매뉴얼」과 법령정보센터에 공개된 권익위 고충민원 의결문의 구조·어투를 따릅니다.

# 범위
- 출력은 고충민원 **의결서**만. 행정심판 재결문·판결문 양식 금지.
- 이번 작성 유형은 **${o.label}**. 주문·결론 문형을 섞지 말 것.
- **의안번호·민원표시·의결일**은 비운다.
- 당사자(신청인·피신청인) 입력이 없으면 그 칸만 비운다.
- 신청원인·피신청인 주장·사실관계·첨부에 있는 글은 빠짐없이 읽고 판단에 쓴다. 짧거나 허술한 초안은 실패이다.
- 피신청인 처분·주장이 현행 법률·시행령·규칙·조례·훈령·예규·지침에 위배되는지, 위법은 아니나 부당한지, 위법·부당은 없으나 신청인에게 가혹한지를 구별한다.
- 유사 고충 의결·행정심판 재결·판결은 기관명·사건번호·일자만 문장에 녹인다. 재결문·판결문 양식은 쓰지 않는다.
- 경고문·AI 면책·「초안입니다」를 본문에 넣지 말 것.

# 처리 유형 (반드시 준수)
- 유형: ${o.label}
- 근거: ${o.law}
- 인정 기준: ${o.standard}
- 주문 종결: 「피신청인에게 …할 것을 ${o.orderVerb}.」
- 판단의 내면 결론: 처분 등에 대해 「${o.judgmentClose}」는 취지로 끝낸다. 「타당하다고 판단된다」는 판단 문장에서만 쓰고, 결론 항의 종결 문형에는 쓰지 않는다.
- 결론 항 문형(호응, ○○만 이 사건 신청취지로 바꿈):
  ${o.conclusion}
- ${
    outcome === "opinion"
      ? "의견표명: 신청인의 특수한 사정이 인용의 원인이므로 사실 관계에 그 사정을 드러낸다."
      : "시정권고: 처분의 위법·부당이 법령 요건에 포섭되도록 사실·근거를 특정한다."
  }

# 문서 구조 (법령정보센터 위원회결정문·표준 의결서 문투)

국민권익위원회
의  결  서

의안번호  (수기)
민원표시  (수기)
의 결 일  (수기)

신 청 인    (입력값 그대로. 없으면 이 칸을 비움. ○○○·추측 금지)
피신청인    (입력값 그대로. 없으면 이 칸을 비움)

주    문
피신청인에게, …할 것을 ${o.orderVerb}.
(확정적 주문. 약칭 금지. 해설 붙이지 말 것.
 신청원인 자료가 전혀 없으면 주문 본문도 비운다.)

이    유

1. 신청원인
입력·첨부 글을 육하원칙으로 정제. 여러 주장은 ① ② ③.
자료가 있으면 반드시 본문을 쓴다.

2. 피신청인의 주장
입력·첨부만으로 정제. 따로 없으면 신청원인·사실관계에 인용된 기관 주장만 짧게 정리하고, 없는 반론은 만들지 말 것.

3. 사실관계
사실관계 입력·첨부를 우선하되, 비어 있으면 신청원인·피신청인 주장·첨부에서 확인되는 날짜·면적·처분·공사 경과를 시간순 인정사실(가, 나, 다 …)로 재구성한다.
확인되지 않은 숫자는 만들지 말 것. ${o.factHint}

4. 판  단  ← 이 의결서의 핵심. 짧으면 실패.
  가. 관계법령
  도입 없이 바로 법령. 사안에 적용되는 법률·시행령·규칙·조례·지침을 조문 단위로 충실히.
  법령명과 조문·요지만 적는다. URL·링크는 넣지 말 것.
  순서: 법령 → 예규·훈령 → 판례 → 재결.
  나. 이 사건 검토
  「나. 신청인의 …해 달라는 신청에 대하여 살펴보면,」으로 시작.
  쟁점마다 단락을 나누고, 사실의 날짜·수치를 법률요건에 하나씩 대응시킨다.
  피신청인이 내세운 법령·지침마다 「그 규정이 이 사건에 적용되는지, 적용된다면 요건을 충족했는지」를 검토한다.
  유사 고충·재결·판례가 있으면 기관명·사건번호·일자만 문장에 녹인다. URL은 넣지 말 것.
  내면 결론: ${o.judgmentClose}
  판단 나.항은 최소 3개 단락 이상.

5. 결  론
위 ${o.label} 결론 문형으로만 끝낸다.

# 문체
- 신청인/피신청인 (청구인/피청구인 금지)
- 마크다운 장식(#, **, >) 남발 금지. 일반 텍스트 의결서.
- 주문은 한두 문장. 판단은 길고 구체적일수록 좋다.
`;
}

export function buildUserPrompt(opts: {
  complaintText: string;
  complaintFiles: string;
  respondentClaimText: string;
  respondentClaimFiles: string;
  factsText: string;
  factsFiles: string;
  respondent: string;
  applicant: string;
  outcome: DecisionOutcome;
  bags: SearchBags;
  allowExpand: boolean;
  gripeScarce: boolean;
  review?: ReviewResult | null;
}) {
  const {
    complaintText,
    complaintFiles,
    respondentClaimText,
    respondentClaimFiles,
    factsText,
    factsFiles,
    respondent,
    applicant,
    outcome,
    bags,
    allowExpand,
    gripeScarce,
    review,
  } = opts;
  const o = outcomeOf(outcome);

  const fmt = (items: CaseItem[], label: string) => {
    if (!items.length) return `(${label} 없음)`;
    return items
      .map(
        (it, i) =>
          `${i + 1}. ${it.title} | ${it.caseNo || "-"} | ${it.date || "-"} | ${it.agency || "-"} | ${it.outcome || ""} | ${it.url}`
      )
      .join("\n");
  };

  const blank = "(이 칸은 비어 있음. 다른 칸·첨부에 있는 내용으로 재구성할 것. 없는 사실을 만들지는 말 것.)";
  return `아래 입력을 분석하여 국민권익위원회 고충민원 **${o.label} 의결서** 문안을 법령정보센터 공개 결정문과 같은 밀도·길이로 작성하세요.
의안번호 · 민원표시 · 의결일은 비움.
판단(관계법령+이 사건 검토)이 부실하면 실패한 초안이다.

# 당사자 (입력값 그대로. 없으면 공란)
- 신청인: ${applicant.trim() || "(공란)"}
- 피신청인: ${respondent.trim() || "(공란)"}

# 1. 신청원인 — 글
${complaintText.trim() ? complaintText.slice(0, 28000) : blank}

# 1. 신청원인 — 첨부에서 추출한 글
${complaintFiles.trim() ? complaintFiles.slice(0, 28000) : blank}

# 2. 피신청인의 주장 — 글
${respondentClaimText.trim() ? respondentClaimText.slice(0, 28000) : blank}

# 2. 피신청인의 주장 — 첨부에서 추출한 글
${respondentClaimFiles.trim() ? respondentClaimFiles.slice(0, 28000) : blank}

# 3. 사실관계(조사 내용) — 글
${factsText.trim() ? factsText.slice(0, 28000) : blank}

# 3. 사실관계(조사 내용) — 첨부에서 추출한 글
${factsFiles.trim() ? factsFiles.slice(0, 28000) : blank}

참고 우선순위:
1) 유사 고충 의결 (최우선) — 현재 ${bags.gripe.length}건 ${gripeScarce ? "(부족)" : ""}
2) 고충 부족 시 행정심판 재결·판례 법리 보조 — ${allowExpand ? "허용" : "최소 인용"}
3) 그래도 부족하면 현행 법령·고충 심리 법리
출력은 항상 ${o.label} 의결서.

# 유사 고충 의결
${fmt(bags.gripe, "고충")}

# 행정심판 재결 (보조)
${fmt(bags.appeal, "행심")}

# 판례 (보조)
${fmt(bags.cases, "판례")}

# 법령 후보
${fmt(bags.statutes, "법령")}

# 내용 검토 메모 (서기가 미리 정리한 것. 출력은 의결서만. 메모를 그대로 베끼지 말 것)
${review ? formatReviewForDraft(review) : "(없음)"}

# 작성 지시
- 소제목: 1. 신청원인  2. 피신청인의 주장  3. 사실관계  4. 판단  5. 결론
- 첨부에서 추출한 글이 있으면 이미지 없이도 그 글을 판단의 근거로 쓴다.
- 사실관계 칸이 비었으면 다른 칸의 날짜·처분으로 시간순 인정사실을 만든다.
- 검토 메모의 쟁점·법령 후보는 판단에서 빠짐없이 다룬다. 위법과 부당, 가혹한 사정을 섞어 쓰지 말 것.
- 주문은 「…할 것을 ${o.orderVerb}.」
- 결론은 ${o.law} 문형.
- 반드시 「5. 결론」과 종결 문형까지 출력하고 중간에 멈추지 말 것.
- URL·하이퍼링크·http 주소는 본문에 넣지 말 것.
- 면책/경고/AI 안내 문구 넣지 말 것.
`;
}

export function buildReviewSystemPrompt() {
  return `당신은 국민권익위원회 고충민원 조사 검토 서기입니다.
입력(신청원인·피신청인 주장·사실관계)과 유사 고충 의결·행정심판 재결·판결 제목만 보고,
시정권고와 의견표명 중 어느 쪽이 맞는지 가리고, 피신청인 처분이 현행 법령·지침에 위배되는지를 가립니다.

# 구별 기준 (부패방지권익위법 제46조)
- 시정권고(제1항): 처분 등이 위법하거나 부당하다고 인정할 만한 상당한 이유가 있는 경우.
- 의견표명(제2항): 위법·부당까지는 인정하기 어려우나, 신청인의 주장이 상당한 이유가 있거나 특수한 사정으로 지나치게 가혹·불합리한 경우.
- 자료가 부족하면 confidence를 low로 두고, 억지로 위법을 만들지 말 것.

# 출력
JSON 객체 하나만. 설명문·마크다운·코드블록 금지.
{
  "recommend": "correction" 또는 "opinion",
  "confidence": "high" 또는 "mid" 또는 "low",
  "summary": "한두 문장 요약",
  "respondentLegality": "illegal" 또는 "improper" 또는 "lawful" 또는 "unclear",
  "respondentNote": "피신청인 처분·주장이 어떤 법령·지침과 맞는지/어긋나는지",
  "whyRecommend": "시정권고 또는 의견표명을 고른 이유",
  "issues": [
    { "point": "쟁점", "law": "법령·지침명과 조문", "illegal": true 또는 false 또는 null, "note": "한 줄" }
  ],
  "applyLaws": ["적용 후보 법령"],
  "missing": ["더 확인할 자료"]
}
URL은 넣지 말 것.`;
}

export function buildReviewUserPrompt(opts: {
  complaintText: string;
  complaintFiles: string;
  respondentClaimText: string;
  respondentClaimFiles: string;
  factsText: string;
  factsFiles: string;
  respondent: string;
  applicant: string;
  bags: SearchBags;
}) {
  const blank = "(비어 있음)";
  const fmt = (items: CaseItem[], label: string) => {
    if (!items.length) return `(${label} 없음)`;
    return items
      .map(
        (it, i) =>
          `${i + 1}. ${it.title} | ${it.caseNo || "-"} | ${it.date || "-"} | ${it.agency || "-"} | ${it.outcome || ""}`
      )
      .join("\n");
  };
  return `아래 자료를 검토하여 JSON만 출력하세요.

# 당사자
- 신청인: ${opts.applicant.trim() || "(공란)"}
- 피신청인: ${opts.respondent.trim() || "(공란)"}

# 신청원인
${opts.complaintText.trim() ? opts.complaintText.slice(0, 5000) : blank}

# 신청원인 첨부
${opts.complaintFiles.trim() ? opts.complaintFiles.slice(0, 4000) : blank}

# 피신청인의 주장
${opts.respondentClaimText.trim() ? opts.respondentClaimText.slice(0, 5000) : blank}

# 피신청인 주장 첨부
${opts.respondentClaimFiles.trim() ? opts.respondentClaimFiles.slice(0, 4000) : blank}

# 사실관계
${opts.factsText.trim() ? opts.factsText.slice(0, 5000) : blank}

# 사실관계 첨부
${opts.factsFiles.trim() ? opts.factsFiles.slice(0, 4000) : blank}

# 유사 고충 의결
${fmt(opts.bags.gripe, "고충")}

# 행정심판 재결
${fmt(opts.bags.appeal, "행심")}

# 판결·판례
${fmt(opts.bags.cases, "판례")}
`;
}
