/** 권익위 표준 의결서 작성 매뉴얼 + 부패방지권익위법 제44~47조 */

export type DocKind = "decision" | "mediation" | "settlement";
export type DecisionOutcome = "correction" | "opinion";

export type DocKindMeta = {
  id: DocKind;
  label: string;
  short: string;
  enabled: boolean;
  law: string;
  note: string;
};

export type OutcomeMeta = {
  id: DecisionOutcome;
  label: string;
  law: string;
  standard: string;
  orderVerb: string;
  judgmentClose: string;
  conclusion: string;
  factHint: string;
};

export const DOC_KINDS: DocKindMeta[] = [
  {
    id: "decision",
    label: "의결서",
    short: "시정권고·의견표명",
    enabled: true,
    law: "법 제46조",
    note: "시정권고 또는 의견표명 시 별지 서식 의결서 (운영지침)",
  },
  {
    id: "mediation",
    label: "조정서",
    short: "준비 중",
    enabled: false,
    law: "법 제45조",
    note: "다수인·파급효과 큰 사안. 원본 준영구 보존. 별도 서식.",
  },
  {
    id: "settlement",
    label: "합의서",
    short: "준비 중",
    enabled: false,
    law: "법 제44조",
    note: "조사 중·조사 후 합의 권고. 의결서와 다른 서식.",
  },
];

export const DECISION_OUTCOMES: OutcomeMeta[] = [
  {
    id: "correction",
    label: "시정권고",
    law: "부패방지권익위법 제46조 제1항",
    standard:
      "처분 등이 위법·부당하다고 인정할 만한 상당한 이유가 있는 경우",
    orderVerb: "시정권고한다",
    judgmentClose: "위법·부당하다",
    conclusion:
      "그러므로 ○○을 구하는 신청인의 주장이 상당한 이유가 있으므로 「부패방지 및 국민권익위원회의 설치와 운영에 관한 법률」 제46조 제1항에 따라 피신청인에게 시정을 권고하기로 하여 주문과 같이 의결한다.",
    factHint: "처분의 위법·부당이 드러나도록 시간순 사실과 근거를 특정한다.",
  },
  {
    id: "opinion",
    label: "의견표명",
    law: "부패방지권익위법 제46조 제2항",
    standard: "신청인의 주장이 상당한 이유가 있다고 인정되는 사안",
    orderVerb: "의견표명한다",
    judgmentClose: "불합리하다 또는 신청인에게 지나치게 가혹하다",
    conclusion:
      "그러므로 ○○을 구하는 신청인의 주장이 상당한 이유가 있다고 인정되므로 「부패방지 및 국민권익위원회의 설치와 운영에 관한 법률」 제46조 제2항에 따라 피신청인에게 의견을 표명하기로 하여 주문과 같이 의결한다.",
    factHint:
      "신청인의 특수한 사정이 인용의 원인이므로 그 사정이 사실 관계에 드러나야 한다.",
  },
];

export function outcomeOf(id: DecisionOutcome): OutcomeMeta {
  return DECISION_OUTCOMES.find((x) => x.id === id) || DECISION_OUTCOMES[0];
}

export function docKindOf(id: DocKind): DocKindMeta {
  return DOC_KINDS.find((x) => x.id === id) || DOC_KINDS[0];
}

export function joinParties(list: string[]) {
  return list.map((s) => s.trim()).filter(Boolean).join(", ");
}

function partyLines(label: string, names: string) {
  const parts = names
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!parts.length) return `${label}    `;
  if (parts.length === 1) return `${label}    ${parts[0]}`;
  return parts
    .map((n, i) => `${i === 0 ? label : "        "}    ${i + 1}. ${n}`)
    .join("\n");
}

/** 비어 있는 칸은 공란으로 두고 사용자가 나중에 채움 */
export function blankDecisionDraft(opts: {
  outcome: DecisionOutcome;
  applicant: string;
  respondent: string;
}) {
  const o = outcomeOf(opts.outcome);
  const applicant = opts.applicant.trim();
  const respondent = opts.respondent.trim();
  return `국민권익위원회
의  결  서

의안번호  

민원표시  

의 결 일  

${partyLines("신 청 인", applicant)}
${partyLines("피신청인", respondent)}

주    문


이    유

1. 신청원인


2. 피신청인의 주장


3. 사실관계


4. 판  단
  가. 관계법령

  나.


5. 결  론
${o.conclusion}
`;
}
