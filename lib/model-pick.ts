import { defaultModelFor, type ProviderId } from "./constants";

export function stripModelId(id: string) {
  return String(id || "").replace(/^models\//, "").trim();
}

function skipId(id: string) {
  return /embed|tts|image|vision|imagine|voice|video|audio|realtime|transcribe|moderation|instruct|search/i.test(
    id
  );
}

/** 목록에 있는 것 중 글쓰기 품질이 높은 모델을 고른다. */
export function scoreChatModel(provider: ProviderId, rawId: string): number {
  const id = stripModelId(rawId).toLowerCase();
  if (!id || skipId(id)) return -1000;
  let n = 0;
  if (/lite|mini|nano|haiku/.test(id)) n -= 40;
  if (/preview|exp/.test(id)) n -= 2;
  if (provider === "gemini") {
    // 무료 열쇠는 Pro가 막히는 경우가 많아 Flash를 우선한다.
    if (/3\.7/.test(id) && /flash/.test(id)) n += 120;
    else if (/3\.6/.test(id) && /flash/.test(id)) n += 112;
    else if (/3\.5/.test(id) && /flash/.test(id)) n += 108;
    else if (/2\.5/.test(id) && /flash/.test(id)) n += 100;
    else if (/flash/.test(id)) n += 80;
    else if (/2\.5/.test(id) && /pro/.test(id)) n += 60;
    else if (/pro/.test(id)) n += 50;
  } else if (provider === "openai") {
    if (/gpt-4\.1(?!-mini|-nano)/.test(id)) n += 100;
    else if (/gpt-4o(?!-mini)/.test(id)) n += 92;
    else if (/\bo3\b/.test(id)) n += 88;
    else if (/\bo1\b/.test(id)) n += 80;
    else if (/gpt-4\.1-mini/.test(id)) n += 60;
    else if (/gpt-4o-mini/.test(id)) n += 50;
    else if (/gpt-4/.test(id)) n += 70;
  } else if (provider === "claude") {
    if (/opus/.test(id)) n += 100;
    else if (/sonnet/.test(id)) n += 85;
    else if (/haiku/.test(id)) n += 45;
    if (/4-/.test(id) || /sonnet-4/.test(id)) n += 8;
  } else if (provider === "xai") {
    if (/grok-4\.6/.test(id)) n += 120;
    else if (/grok-4\.5/.test(id)) n += 110;
    else if (/grok-4\.20/.test(id)) n += 106;
    else if (/grok-4/.test(id)) n += 100;
    else if (/grok-3(?!-mini)/.test(id)) n += 88;
    else if (/grok-2/.test(id)) n += 50;
    else if (/mini/.test(id)) n += 40;
  } else if (provider === "deepseek") {
    if (/reasoner/.test(id)) n += 100;
    else if (/v4/.test(id) && /pro/.test(id)) n += 92;
    else if (/v4/.test(id)) n += 86;
    else if (/chat/.test(id)) n += 80;
    else n += 40;
  } else if (provider === "openrouter") {
    if (/opus/.test(id)) n += 110;
    else if (/claude.*sonnet|sonnet.*claude/.test(id)) n += 100;
    else if (/grok-4\.6|grok-4/.test(id)) n += 96;
    else if (/gpt-4o(?!-mini)|gpt-4\.1(?!-mini|-nano)/.test(id)) n += 92;
    else if (/gemini.*pro/.test(id)) n += 88;
    else if (/gemini.*flash/.test(id)) n += 70;
    else if (/free/.test(id)) n += 30;
    else n += 40;
  } else if (provider === "mistral") {
    if (/large/.test(id)) n += 100;
    else if (/medium/.test(id)) n += 80;
    else if (/small/.test(id)) n += 55;
    else n += 40;
  } else if (provider === "groq") {
    if (/70b|llama-4|maverick/.test(id)) n += 90;
    else if (/qwen/.test(id)) n += 70;
    else if (/8b|instant/.test(id)) n += 40;
    else n += 50;
  }
  return n;
}

export function pickUsableModel(provider: ProviderId, listed: string[]): string {
  const ids = listed.map(stripModelId).filter((id) => scoreChatModel(provider, id) > -500);
  if (!ids.length) return defaultModelFor(provider);
  ids.sort((a, b) => scoreChatModel(provider, b) - scoreChatModel(provider, a));
  return ids[0];
}
