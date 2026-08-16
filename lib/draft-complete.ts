import type { ProviderId } from "./constants";

/** 모델별 초안 출력 한도. 그록은 추론이 출력 한도를 같이 먹는다. */
export function draftTokenBudget(
  provider: ProviderId,
  phase: "first" | "continue"
): number {
  const first: Record<ProviderId, number> = {
    xai: 8192,
    gemini: 8192,
    claude: 8192,
    openai: 8192,
    deepseek: 8192,
    mistral: 8192,
    groq: 8192,
    openrouter: 6144,
  };
  const cont: Record<ProviderId, number> = {
    xai: 4096,
    gemini: 4096,
    claude: 4096,
    openai: 4096,
    deepseek: 4096,
    mistral: 4096,
    groq: 4096,
    openrouter: 3072,
  };
  return phase === "continue" ? cont[provider] : first[provider];
}

export function isFinishTruncated(reason: string | undefined | null) {
  return /length|max_tokens|max_output|MAX_TOKENS|stop_reason.*max/i.test(
    String(reason || "")
  );
}

/** 결론 항이 없거나, 문장 중간에서 끊긴 초안 */
export function isDraftIncomplete(raw: string) {
  const t = String(raw || "").replace(/\s+$/, "");
  if (t.length < 40) return true;
  const hasHeading = /5\.\s*결\s*론/.test(t) || /\n결\s*론\b/.test(t);
  const hasClose = /시정을\s*권고한다|의견표명한다/.test(t);
  if (!hasHeading || !hasClose) return true;
  const last = t.replace(/["'」』)\]]+$/g, "");
  const ch = last.slice(-1);
  if (!ch) return true;
  if (!/[다요음임함.]/.test(ch)) return true;
  return false;
}

export function mergeContinuation(prev: string, next: string) {
  const a = String(prev || "").trimEnd();
  const b = String(next || "").trim();
  if (!b) return a;
  if (!a) return b;
  if (
    /국민권익위원회/.test(b) &&
    /5\.\s*결\s*론/.test(b) &&
    b.length > Math.min(400, Math.floor(a.length * 0.45))
  ) {
    return b;
  }
  for (const n of [48, 24, 12, 8, 4, 2]) {
    if (a.length < n) continue;
    const needle = a.slice(-n);
    const at = b.indexOf(needle);
    if (at >= 0) return a + b.slice(at + needle.length);
  }
  const glue = /[\s.다요]$/.test(a) ? (/\n$/.test(a) ? "" : "\n") : "";
  return a + glue + b;
}

export function buildContinueUserPrompt(partial: string) {
  const tail = String(partial || "");
  const kept = tail.length > 14000 ? tail.slice(-14000) : tail;
  return `아래 의결서 초안은 출력 한도로 문장 중간에서 끊겼습니다.
이미 쓴 표제·주문·항은 다시 쓰지 마십시오.
끊긴 마지막 문장을 자연스럽게 잇고, 「5. 결론」을 표준 문형으로 반드시 끝마치십시오.
결론 문형(「…할 것을 시정을 권고한다」 또는 「…할 것을 의견표명한다」) 없이 멈추지 마십시오.

# 지금까지 쓴 글
${kept}`;
}
