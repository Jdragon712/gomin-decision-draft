export function translateApiError(raw: string) {
  const m = String(raw || "");
  if (/requires more credits|can only afford|fewer max_tokens/i.test(m)) {
    return "오픈라우터 잔액이 부족합니다. 짧은 출력으로 다시 시도하거나, openrouter.ai 에서 크레딧을 넣어 주세요.";
  }
  if (
    /credits or licenses|doesn't have any credits|no credits|purchase those on/i.test(
      m
    )
  ) {
    return "그록 열쇠는 맞습니다. 다만 콘솔 팀에 사용량(크레딧)이 없습니다. console.x.ai 에서 크레딧을 넣은 뒤 다시 눌러 주세요. 그록 앱 구독과는 다릅니다.";
  }
  if (/limit:\s*0|free_tier_requests|GenerateRequestsPerDay/i.test(m)) {
    return "제미나이 무료 한도입니다. 1~2분 뒤, 또는 내일 다시 눌러 주세요. 제미나이 앱 구독으로는 이 한도가 늘어나지 않습니다.";
  }
  if (
    /exceeded your current quota|insufficient_quota|billing|resource[_\s-]?exhausted|has been exhausted|check your plan and billing|check quota/i.test(
      m
    )
  ) {
    return "이 열쇠의 사용량(요금·횟수)이 끝났습니다. 잠시 후 다시 누르거나, 다른 열쇠를 써 주세요. 제미나이 앱 구독과는 다릅니다.";
  }
  if (/model not found/i.test(m)) {
    return "이 열쇠로 쓸 수 있는 그록 모델 이름이 바뀌었습니다. 열쇠 확인을 다시 눌러 주세요.";
  }
  if (/rate limit|too many requests|429/i.test(m)) {
    return "요청이 너무 잦습니다. 잠시 후 다시 눌러 주세요.";
  }
  if (
    /high demand|experiencing high demand|try again later|overloaded|503/i.test(
      m
    )
  ) {
    return "그록 서버가 지금은 붐빕니다. 다른 열쇠로 이어서 쓰거나, 잠시 후 다시 눌러 주세요.";
  }
  if (
    /invalid api key|incorrect api key|api key not valid|unauthorized|401/i.test(
      m
    )
  ) {
    return "열쇠가 올바르지 않습니다. 다시 붙여넣어 주세요.";
  }
  if (/permission|403|not available|does not have access/i.test(m)) {
    return "이 열쇠로는 선택한 모델을 쓸 수 없습니다. 열쇠 확인을 다시 눌러 주세요.";
  }
  if (
    /timeout|timed out|ETIMEDOUT|AbortError|TimeoutError|The operation was aborted|FUNCTION_INVOCATION_TIMEOUT|중간에 끊겼|너무 오래 걸려/i.test(
      m
    )
  ) {
    return "응답이 너무 오래 걸려 끊겼습니다. 토큰이 바닥나서가 아닙니다. 잠시 후 다시 누르거나, 검토는 제미나이처럼 빠른 열쇠를 함께 넣어 주세요.";
  }
  if (/ByteString|greater than 255/i.test(m)) {
    return "요청 헤더에 한글이 들어가 호출이 막혔습니다. 다시 눌러 주세요.";
  }
  return m || "생성 중 오류가 났습니다.";
}

export function isQuotaOrLimit(raw: string) {
  return /quota|billing|rate limit|429|insufficient|resource[_\s-]?exhausted|has been exhausted|credits or licenses|no credits|requires more credits|can only afford|high demand|overloaded|try again later|503/i.test(
    String(raw || "")
  );
}

export function isTransientLoad(raw: string) {
  return /high demand|experiencing high demand|try again later|overloaded|503/i.test(
    String(raw || "")
  );
}

/** 오픈라우터가 허용하는 max_tokens. 없으면 0 */
export function parseAffordableTokens(raw: string) {
  const m = /can only afford (\d+)/i.exec(String(raw || ""));
  if (!m) return 0;
  const n = Number(m[1]);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

export function providerLabel(id: string) {
  if (id === "openai") return "챗GPT";
  if (id === "gemini") return "제미나이";
  if (id === "claude") return "클로드";
  if (id === "xai") return "그록";
  if (id === "deepseek") return "딥시크";
  if (id === "openrouter") return "오픈라우터";
  if (id === "mistral") return "미스트랄";
  if (id === "groq") return "Groq";
  return id || "인공지능";
}
