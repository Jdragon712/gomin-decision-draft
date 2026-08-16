import { PROVIDERS, type ProviderId } from "./constants";
import { providerLabel } from "./api-errors";

export type PlannedKey = {
  provider: ProviderId;
  apiKey: string;
  model: string;
};

/** 검토: 부담·한도에 잘 버티는 쪽부터 */
const REVIEW_RANK: Record<ProviderId, number> = {
  gemini: 100,
  groq: 92,
  deepseek: 88,
  mistral: 80,
  claude: 70,
  openai: 64,
  xai: 58,
  openrouter: 40,
};

/** 작성: 공문서 품질이 높은 쪽부터 */
const WRITE_RANK: Record<ProviderId, number> = {
  claude: 100,
  openai: 94,
  xai: 90,
  openrouter: 82,
  gemini: 76,
  deepseek: 70,
  mistral: 58,
  groq: 50,
};

function nameOf(id: ProviderId) {
  return PROVIDERS.find((p) => p.id === id)?.simpleName || providerLabel(id);
}

export type KeyGrade = {
  level: "high" | "mid" | "work";
  levelLabel: string;
  goodFor: "review" | "write" | "both";
  risk: "stable" | "credit";
  short: string;
};

/** 모델 목록만 보고 수준을 가른다. 유료 호출은 하지 않는다. */
export function gradeKey(provider: ProviderId, model = ""): KeyGrade {
  const id = String(model || "").toLowerCase();
  let level: KeyGrade["level"] = "mid";
  if (
    /opus|gpt-4o(?!-mini)|gpt-4\.1(?!-mini|-nano)|grok-4|2\.5-pro|sonnet-4|deepseek-reasoner/.test(
      id
    )
  ) {
    level = "high";
  } else if (/lite|mini|nano|haiku|8b|instant|flash-lite/.test(id)) {
    level = "work";
  } else if (/flash|groq|llama|mistral-small/.test(id)) {
    level = "work";
  }
  const levelLabel =
    level === "high" ? "상(공문서)" : level === "mid" ? "중" : "실무(빠르고 가벼움)";
  const reviewBias = REVIEW_RANK[provider] || 0;
  const writeBias = WRITE_RANK[provider] || 0;
  const goodFor: KeyGrade["goodFor"] =
    reviewBias - writeBias >= 20
      ? "review"
      : writeBias - reviewBias >= 20
        ? "write"
        : "both";
  const risk: KeyGrade["risk"] =
    provider === "openrouter" || provider === "openai" || provider === "xai"
      ? "credit"
      : "stable";
  const job =
    goodFor === "review"
      ? "검토에 유리"
      : goodFor === "write"
        ? "작성에 유리"
        : "검토·작성 모두 가능";
  const warn = risk === "credit" ? " · 잔액에 주의" : "";
  return {
    level,
    levelLabel,
    goodFor,
    risk,
    short: `${levelLabel} · ${job}${warn}`,
  };
}

export function sortForReview<T extends { provider: ProviderId }>(keys: T[]): T[] {
  return [...keys].sort(
    (a, b) => (REVIEW_RANK[b.provider] || 0) - (REVIEW_RANK[a.provider] || 0)
  );
}

export function sortForWrite<T extends { provider: ProviderId }>(keys: T[]): T[] {
  return [...keys].sort(
    (a, b) => (WRITE_RANK[b.provider] || 0) - (WRITE_RANK[a.provider] || 0)
  );
}

function sameKey(
  a: { provider: ProviderId; apiKey?: string },
  b: { provider: ProviderId; apiKey?: string }
) {
  return (
    a.provider === b.provider &&
    String(a.apiKey || "").slice(0, 12) === String(b.apiKey || "").slice(0, 12)
  );
}

/** 검토 1개 + 작성 1개만 맡긴다. 서로 다른 열쇠를 우선한다. */
export function assignRoles<T extends { provider: ProviderId; apiKey?: string }>(
  keys: T[]
): { reviewer: T | null; writer: T | null } {
  if (!keys.length) return { reviewer: null, writer: null };
  const reviewer = sortForReview(keys)[0];
  const writers = sortForWrite(keys);
  const writer =
    keys.length > 1
      ? writers.find((w) => !sameKey(w, reviewer)) || writers[0]
      : writers[0];
  return { reviewer, writer };
}

export function describeKeyPlan(
  keys: { provider: ProviderId; apiKey?: string; model?: string }[]
) {
  if (!keys.length) return "열쇠를 한 개 이상 붙여넣으세요.";
  const { reviewer, writer } = assignRoles(keys);
  if (!reviewer || !writer) return "열쇠를 한 개 이상 붙여넣으세요.";
  const rName = nameOf(reviewer.provider);
  const wName = nameOf(writer.provider);
  const rModel = reviewer.model ? ` · ${reviewer.model}` : "";
  const wModel = writer.model ? ` · ${writer.model}` : "";
  if (sameKey(reviewer, writer)) {
    return `${rName}${rModel} 하나로 검토와 작성을 합니다.`;
  }
  return `3페이지에서는 조합을 늘리지 않습니다. 검토 ${rName}${rModel}, 작성 ${wName}${wModel}. 맡은 쪽이 막히면 예비 열쇠가 대신합니다.`;
}

export function describeProbeNote(
  provider: ProviderId,
  model: string,
  modelCount: number
) {
  const name = nameOf(provider);
  const g = gradeKey(provider, model);
  const count = modelCount > 0 ? `사용 가능 ${modelCount}개 중 ` : "";
  return `${name} · ${g.short} · ${count}${model}`;
}
