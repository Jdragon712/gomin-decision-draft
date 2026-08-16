export type ProviderId =
  | "openai"
  | "gemini"
  | "xai"
  | "claude"
  | "deepseek"
  | "openrouter"
  | "mistral"
  | "groq";

export const MAX_KEYS = 8;

export type ProviderConfig = {
  id: ProviderId;
  label: string;
  simpleName: string;
  blurb: string;
  modelDefault: string;
  keyPlaceholder: string;
  docsUrl: string;
  linkLabel: string;
  steps: string[];
  keyHints: string[];
};

export const PROVIDERS: ProviderConfig[] = [
  {
    id: "openai",
    label: "챗GPT (OpenAI)",
    simpleName: "챗GPT",
    blurb: "가장 많이 쓰는 글쓰기 인공지능입니다.",
    modelDefault: "gpt-4o",
    keyPlaceholder: "sk- 로 시작하는 긴 열쇠",
    docsUrl: "https://platform.openai.com/api-keys",
    linkLabel: "챗GPT 키 받으러 가기",
    keyHints: ["sk-"],
    steps: [
      "로그인합니다. 처음이면 회원가입을 합니다.",
      "API keys 에서 Create new secret key(새 열쇠 만들기)를 누릅니다.",
      "나온 긴 열쇠를 복사해, 아래 칸에 붙인 뒤 「다음」을 누릅니다.",
    ],
  },
  {
    id: "claude",
    label: "클로드 (Claude)",
    simpleName: "클로드",
    blurb: "긴 글·서류를 잘 다루는 인공지능입니다.",
    modelDefault: "claude-sonnet-4-20250514",
    keyPlaceholder: "sk-ant- 로 시작하는 긴 열쇠",
    docsUrl: "https://console.anthropic.com/settings/keys",
    linkLabel: "클로드 키 받으러 가기",
    keyHints: ["sk-ant-"],
    steps: [
      "로그인합니다. 처음이면 회원가입을 합니다.",
      "API keys 에서 Create Key(열쇠 만들기)를 누릅니다.",
      "sk-ant- 로 시작하는 긴 열쇠를 복사해 아래 칸에 붙입니다.",
    ],
  },
  {
    id: "gemini",
    label: "제미나이 (구글)",
    simpleName: "제미나이",
    blurb: "구글 계정으로 바로 쓸 수 있는 인공지능입니다.",
    modelDefault: "gemini-2.5-flash",
    keyPlaceholder: "AIza 또는 AQ. 로 시작하는 긴 열쇠",
    docsUrl: "https://aistudio.google.com/apikey",
    linkLabel: "제미나이 키 받으러 가기",
    keyHints: ["AIza", "AQ."],
    steps: [
      "평소 쓰는 구글(지메일) 계정으로 로그인합니다.",
      "Create API key(열쇠 만들기)를 누릅니다.",
      "나온 긴 열쇠를 복사해 아래 칸에 붙입니다.",
    ],
  },
  {
    id: "xai",
    label: "그록 (Grok)",
    simpleName: "그록",
    blurb: "엑스(트위터)에서 쓰는 인공지능입니다.",
    modelDefault: "grok-4.6",
    keyPlaceholder: "xai- 로 시작하는 긴 열쇠",
    docsUrl: "https://console.x.ai/team/default/api-keys",
    linkLabel: "그록 키 받으러 가기",
    keyHints: ["xai-"],
    steps: [
      "console.x.ai 에 로그인합니다. 처음이면 회원가입을 합니다.",
      "API Keys 에서 새 열쇠를 만듭니다.",
      "사용량(크레딧)이 있는지 확인합니다. 그록 앱 구독과는 다릅니다.",
      "xai- 로 시작하는 긴 열쇠를 복사해 아래 칸에 붙입니다.",
    ],
  },
  {
    id: "deepseek",
    label: "딥시크 (DeepSeek)",
    simpleName: "딥시크",
    blurb: "값이 싸고 긴 글을 잘 씁니다.",
    modelDefault: "deepseek-chat",
    keyPlaceholder: "sk- 로 시작하는 긴 열쇠",
    docsUrl: "https://platform.deepseek.com/api_keys",
    linkLabel: "딥시크 키 받으러 가기",
    keyHints: ["sk-"],
    steps: [
      "platform.deepseek.com 에 로그인합니다.",
      "API Keys 에서 새 열쇠를 만듭니다.",
      "sk- 로 시작하는 열쇠를 붙인 뒤, 왼쪽에서 딥시크를 고르거나 열쇠 확인을 누릅니다.",
    ],
  },
  {
    id: "openrouter",
    label: "오픈라우터 (OpenRouter)",
    simpleName: "오픈라우터",
    blurb: "열쇠 하나로 여러 회사 모델을 고릅니다.",
    modelDefault: "anthropic/claude-sonnet-4",
    keyPlaceholder: "sk-or- 로 시작하는 긴 열쇠",
    docsUrl: "https://openrouter.ai/keys",
    linkLabel: "오픈라우터 키 받으러 가기",
    keyHints: ["sk-or-"],
    steps: [
      "openrouter.ai 에 로그인합니다.",
      "Keys 에서 새 열쇠를 만듭니다.",
      "sk-or- 로 시작하는 긴 열쇠를 붙입니다.",
    ],
  },
  {
    id: "mistral",
    label: "미스트랄 (Mistral)",
    simpleName: "미스트랄",
    blurb: "문서 초안에 쓸 만한 유럽 모델입니다.",
    modelDefault: "mistral-large-latest",
    keyPlaceholder: "콘솔에서 받은 긴 열쇠",
    docsUrl: "https://console.mistral.ai/api-keys",
    linkLabel: "미스트랄 키 받으러 가기",
    keyHints: [],
    steps: [
      "console.mistral.ai 에 로그인합니다.",
      "API Keys 에서 새 열쇠를 만듭니다.",
      "붙여넣은 뒤 왼쪽에서 미스트랄을 지정합니다.",
    ],
  },
  {
    id: "groq",
    label: "Groq",
    simpleName: "Groq",
    blurb: "아주 빠르게 글을 만듭니다.",
    modelDefault: "llama-3.3-70b-versatile",
    keyPlaceholder: "gsk_ 로 시작하는 긴 열쇠",
    docsUrl: "https://console.groq.com/keys",
    linkLabel: "Groq 키 받으러 가기",
    keyHints: ["gsk_"],
    steps: [
      "console.groq.com 에 로그인합니다.",
      "API Keys 에서 새 열쇠를 만듭니다.",
      "gsk_ 로 시작하는 긴 열쇠를 붙입니다.",
    ],
  },
];

/** 붙여넣기 실수(환경변수 이름, 따옴표, Bearer)를 걷어낸다. */
export function sanitizeApiKey(rawKey: string) {
  let k = String(rawKey || "").trim();
  k = k.replace(/^["']+|["']+$/g, "");
  k = k.replace(
    /^(XAI_API_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY|GEMINI_API_KEY|GOOGLE_API_KEY|DEEPSEEK_API_KEY|OPENROUTER_API_KEY|MISTRAL_API_KEY|GROQ_API_KEY|API_KEY)\s*=\s*/i,
    ""
  );
  k = k.replace(/^Bearer\s+/i, "");
  return k.replace(/^["']+|["']+$/g, "").trim();
}

/** API 키 문자열로 provider 추정 */
export function detectProviderFromKey(rawKey: string): ProviderId | null {
  const k = sanitizeApiKey(rawKey);
  if (!k) return null;
  if (k.startsWith("sk-ant-")) return "claude";
  if (k.startsWith("sk-or-")) return "openrouter";
  if (k.startsWith("gsk_")) return "groq";
  if (
    k.startsWith("AIza") ||
    k.startsWith("AQ.") ||
    k.startsWith("AI")
  ) {
    return "gemini";
  }
  if (/^xai[-_]/i.test(k)) return "xai";
  // 챗GPT·딥시크가 둘 다 sk- . 기본은 챗GPT, 확인 때 딥시크로 넘어갈 수 있음.
  if (k.startsWith("sk-")) return "openai";
  return null;
}

/** 여러 열쇠를 한 번에 붙인 경우 줄/쉼표로 나눈다. */
export function splitPastedKeys(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of String(raw || "").split(/[\r\n;]+/)) {
    const k = sanitizeApiKey(part);
    if (k.length < 8 || seen.has(k)) continue;
    seen.add(k);
    out.push(k);
  }
  return out;
}

export function defaultModelFor(provider: ProviderId): string {
  return (
    PROVIDERS.find((p) => p.id === provider)?.modelDefault || "gpt-4o-mini"
  );
}

/** 종료/신규차단된 모델명 교정 */
export function normalizeModelName(provider: ProviderId, model: string): string {
  const m = (model || "").trim();
  if (provider === "gemini") {
    const blocked = new Set([
      "gemini-2.0-flash",
      "gemini-2.0-flash-001",
      "gemini-1.5-flash",
      "gemini-1.5-flash-latest",
      "gemini-pro",
    ]);
    if (!m || blocked.has(m)) return defaultModelFor("gemini");
  }
  if (provider === "xai") {
    if (!m || /grok-2|grok-beta|grok-1(?!\d)/i.test(m)) {
      return defaultModelFor("xai");
    }
  }
  return m || defaultModelFor(provider);
}

export const CASE_API_DEFAULT = "https://haegyeol-sarye.vercel.app";

export const APP_TITLE = "고충민원 의결서 초안 생성기";

export const DISCLAIMER =
  "본 서비스 산출물은 인공지능이 만든 초안이며, 국민권익위원회 공식 의결이 아닙니다. 사용 전 반드시 검토·수정하시기 바랍니다. 입력 내용과 열쇠는 서버에 저장하지 않습니다.";
