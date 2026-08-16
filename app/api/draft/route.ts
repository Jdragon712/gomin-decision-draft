import { normalizeModelName, sanitizeApiKey, type ProviderId } from "@/lib/constants";
import {
  isQuotaOrLimit,
  isTransientLoad,
  parseAffordableTokens,
  providerLabel,
  translateApiError,
} from "@/lib/api-errors";
import { assignRoles } from "@/lib/key-plan";
import { corsPreflight, withCors } from "@/lib/cors";
import {
  buildContinueUserPrompt,
  draftTokenBudget,
  isDraftIncomplete,
  isFinishTruncated,
  mergeContinuation,
} from "@/lib/draft-complete";

type LlmOut = { text: string; truncated: boolean };

function asLlmText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((p: any) => p?.text || "").join("");
  }
  return "";
}

export const runtime = "nodejs";
/** Fluid Hobby 상한 300초. 끊기 전에 안내하려면 조금 일찍 끝낸다. */
export const maxDuration = 300;

const HOST_BUDGET_MS = 280_000;

type PanelKey = {
  provider: ProviderId;
  apiKey: string;
  model: string;
};

type Body = {
  provider: ProviderId;
  model: string;
  complaintText: string;
  systemPrompt: string;
  userPrompt: string;
  images?: { name: string; dataUrl: string; role?: string }[];
  panel?: PanelKey[];
  mode?: "draft" | "review";
};



function stripDataUrl(dataUrl: string): { mime: string; b64: string } | null {
  const cleaned = String(dataUrl || "").trim().replace(/\s+/g, "");
  const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(
    cleaned
  );
  if (!m) return null;
  let mime = m[1].toLowerCase();
  if (mime === "image/jpg" || mime === "image/pjpeg") mime = "image/jpeg";
  const allowed = new Set([
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
  ]);
  if (!allowed.has(mime)) mime = "image/jpeg";
  return { mime, b64: m[2] };
}

async function callChatCompletions(
  url: string,
  apiKey: string,
  model: string,
  system: string,
  user: string,
  images: { name: string; dataUrl: string }[],
  extraHeaders: Record<string, string> = {},
  allowImages = true,
  maxTokens = 8192,
  timeoutMs = 40000
) {
  const content: any[] = [{ type: "text", text: user }];
  if (allowImages) {
    for (const img of images.slice(0, 8)) {
      const parsed = stripDataUrl(img.dataUrl);
      if (!parsed) continue;
      content.push({
        type: "image_url",
        image_url: { url: `data:${parsed.mime};base64,${parsed.b64}` },
      });
    }
  }
  async function once(limit: number) {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...extraHeaders,
      },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: limit,
        messages: [
          { role: "system", content: system },
          { role: "user", content },
        ],
      }),
    });
    const data = await res.json().catch(() => ({}));
    const errText =
      data?.error?.message ||
      (typeof data?.error === "string" ? data.error : "") ||
      `오류 ${res.status}`;
    if (!res.ok) throw new Error(errText);
    const text = asLlmText(data.choices?.[0]?.message?.content);
    const truncated = isFinishTruncated(data.choices?.[0]?.finish_reason);
    return { text, truncated };
  }
  try {
    return await once(maxTokens);
  } catch (e: any) {
    const msg = String(e?.message || e || "");
    const afford = parseAffordableTokens(msg);
    if (afford >= 256 && afford < maxTokens) {
      return once(afford);
    }
    throw e;
  }
}

async function callOpenAI(
  apiKey: string,
  model: string,
  system: string,
  user: string,
  images: { name: string; dataUrl: string }[],
  maxTokens = 4096,
  timeoutMs = 40000
) {
  return callChatCompletions(
    "https://api.openai.com/v1/chat/completions",
    apiKey,
    model,
    system,
    user,
    images,
    {},
    true,
    maxTokens,
    timeoutMs
  );
}

async function callXai(
  apiKey: string,
  model: string,
  system: string,
  user: string,
  images: { name: string; dataUrl: string }[],
  maxTokens = 4096,
  timeoutMs = 40000,
  reasoningEffort: "low" | "medium" | "high" = "low"
) {
  const content: any[] = [{ type: "text", text: user }];
  for (const img of images.slice(0, 8)) {
    const parsed = stripDataUrl(img.dataUrl);
    if (!parsed) continue;
    content.push({
      type: "image_url",
      image_url: { url: `data:${parsed.mime};base64,${parsed.b64}` },
    });
  }
  async function once(modelName: string, withEffort: boolean) {
    const payload: Record<string, unknown> = {
      model: modelName,
      temperature: 0.2,
      max_tokens: maxTokens,
      messages: [
        { role: "system", content: system },
        { role: "user", content },
      ],
    };
    if (withEffort && /grok-4/.test(modelName)) {
      payload.reasoning_effort = reasoningEffort;
    }
    const res = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    const errText =
      data?.error?.message ||
      (typeof data?.error === "string" ? data.error : "") ||
      `xAI 오류 ${res.status}`;
    if (!res.ok) throw new Error(errText);
    const text = asLlmText(data.choices?.[0]?.message?.content);
    const truncated = isFinishTruncated(data.choices?.[0]?.finish_reason);
    return { text, truncated };
  }
  const wanted = normalizeModelName("xai", model);
  try {
    return await once(wanted, true);
  } catch (e: any) {
    const msg = String(e?.message || e || "");
    if (/reasoning_effort|unknown parameter|unrecognized/i.test(msg)) {
      return once(wanted, false);
    }
    if (/model not found/i.test(msg) && wanted !== "grok-4.6") {
      return once("grok-4.6", true);
    }
    throw e;
  }
}

async function callGeminiOnce(
  apiKey: string,
  model: string,
  system: string,
  user: string,
  images: { name: string; dataUrl: string }[],
  maxTokens = 4096,
  timeoutMs = 40000
) {
  const parts: any[] = [{ text: `${system}\n\n---\n\n${user}` }];
  for (const img of images.slice(0, 8)) {
    const parsed = stripDataUrl(img.dataUrl);
    if (!parsed) continue;
    parts.push({
      inline_data: { mime_type: parsed.mime, data: parsed.b64 },
    });
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: maxTokens,
      },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.error?.message || `Gemini 오류 ${res.status}`
    );
  }
  const cand = data?.candidates?.[0];
  const text =
    cand?.content?.parts?.map((p: any) => p.text || "").join("") || "";
  if (!text.trim()) {
    const reason = cand?.finishReason || data?.error?.message || "empty";
    throw new Error(
      `Gemini 빈 응답 (finishReason=${reason}). 모델명을 gemini-2.5-flash 로 바꿔 보세요.`
    );
  }
  return { text, truncated: isFinishTruncated(cand?.finishReason) };
}

async function callGemini(
  apiKey: string,
  model: string,
  system: string,
  user: string,
  images: { name: string; dataUrl: string }[],
  maxTokens = 4096,
  timeoutMs = 40000
) {
  const first = normalizeModelName("gemini", model);
  const queue = [first];
  for (const alt of ["gemini-2.5-flash", "gemini-flash-latest"]) {
    if (!queue.includes(alt)) queue.push(alt);
  }
  let last = "";
  for (const name of queue) {
    try {
      return await callGeminiOnce(
        apiKey,
        name,
        system,
        user,
        images,
        maxTokens,
        timeoutMs
      );
    } catch (e: any) {
      last = String(e?.message || e || "");
      if (isQuotaOrLimit(last) || /limit:\s*0|free_tier/i.test(last)) {
        continue;
      }
      throw e;
    }
  }
  throw new Error(last || "제미나이 한도에 걸렸습니다.");
}

async function callClaude(
  apiKey: string,
  model: string,
  system: string,
  user: string,
  images: { name: string; dataUrl: string }[],
  maxTokens = 4096,
  timeoutMs = 40000
) {
  const content: any[] = [];
  for (const img of images.slice(0, 8)) {
    const parsed = stripDataUrl(img.dataUrl);
    if (!parsed) continue;
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: parsed.mime,
        data: parsed.b64,
      },
    });
  }
  content.push({ type: "text", text: user });

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      temperature: 0.3,
      system,
      messages: [{ role: "user", content }],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.error?.message || data?.message || `Claude 오류 ${res.status}`
    );
  }
  const text =
    data?.content
      ?.filter((p: any) => p.type === "text")
      ?.map((p: any) => p.text || "")
      .join("") || "";
  return {
    text,
    truncated: isFinishTruncated(data?.stop_reason),
  };
}

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function POST(req: Request) {
  return withCors(req, await handleDraft(req));
}

async function handleDraft(req: Request) {
  try {
    const apiKey = sanitizeApiKey(req.headers.get("x-api-key") || "");
    if (!apiKey || apiKey.length < 8) {
      return Response.json(
        { ok: false, error: "API 키가 없습니다. BYOK 설정을 확인하세요." },
        { status: 401 }
      );
    }

    const body = (await req.json()) as Body;
    const provider = body.provider;
    const model = (body.model || "").trim();
    const systemPrompt = body.systemPrompt || "";
    const userPrompt = body.userPrompt || "";
    const images = Array.isArray(body.images) ? body.images : [];
    const mode = body.mode === "review" ? "review" : "draft";
    const started = Date.now();
    const timeLeft = () => HOST_BUDGET_MS - (Date.now() - started);
    const callTimeoutMs = () =>
      Math.max(
        8000,
        Math.min(mode === "review" ? 120000 : 200000, timeLeft() - 8000)
      );

    if (!provider || !model || !userPrompt) {
      return Response.json(
        { ok: false, error: "provider, model, userPrompt 가 필요합니다." },
        { status: 400 }
      );
    }

    const panel = (Array.isArray(body.panel) ? body.panel : [])
      .map((p) => ({
        provider: p.provider,
        apiKey: sanitizeApiKey(p.apiKey || ""),
        model: (p.model || "").trim(),
      }))
      .filter((p) => p.apiKey.length >= 8 && p.provider && p.model);

    async function runOne(
      p: ProviderId,
      key: string,
      m: string,
      system: string,
      user: string,
      imgs: { name: string; dataUrl: string }[],
      maxTokens = 4096
    ) {
      if (timeLeft() < 6000) {
        throw new Error("FUNCTION_INVOCATION_TIMEOUT");
      }
      const timeoutMs = callTimeoutMs();
      if (p === "openai") {
        return callOpenAI(key, m, system, user, imgs, maxTokens, timeoutMs);
      }
      if (p === "claude") {
        return callClaude(key, m, system, user, imgs, maxTokens, timeoutMs);
      }
      if (p === "xai") {
        return callXai(
          key,
          m,
          system,
          user,
          imgs,
          maxTokens,
          timeoutMs,
          "low"
        );
      }
      if (p === "gemini") {
        return callGemini(
          key,
          normalizeModelName("gemini", m),
          system,
          user,
          imgs,
          maxTokens,
          timeoutMs
        );
      }
      if (p === "deepseek") {
        return callChatCompletions(
          "https://api.deepseek.com/chat/completions",
          key,
          m,
          system,
          user,
          imgs,
          {},
          false,
          maxTokens,
          timeoutMs
        );
      }
      if (p === "openrouter") {
        return callChatCompletions(
          "https://openrouter.ai/api/v1/chat/completions",
          key,
          m,
          system,
          user,
          imgs,
          {
            "HTTP-Referer": "http://127.0.0.1:3000",
            "X-Title": "gomin-decision-draft",
          },
          true,
          maxTokens,
          timeoutMs
        );
      }
      if (p === "mistral") {
        return callChatCompletions(
          "https://api.mistral.ai/v1/chat/completions",
          key,
          m,
          system,
          user,
          imgs,
          {},
          false,
          maxTokens,
          timeoutMs
        );
      }
      if (p === "groq") {
        return callChatCompletions(
          "https://api.groq.com/openai/v1/chat/completions",
          key,
          m,
          system,
          user,
          imgs,
          {},
          false,
          maxTokens,
          timeoutMs
        );
      }
      throw new Error("지원하지 않는 provider");
    }

    const pool: PanelKey[] =
      panel.length > 0
        ? panel
        : [{ provider, apiKey, model }];
    const dead = new Set<string>();
    const notes: string[] = [];
    const keyId = (p: PanelKey) => `${p.provider}:${p.apiKey.slice(0, 12)}`;

    async function runOneWithFallback(
      preferred: PanelKey | undefined,
      system: string,
      user: string,
      imgs: { name: string; dataUrl: string }[],
      maxTokens = 8192
    ) {
      const order: PanelKey[] = [];
      if (preferred) order.push(preferred);
      for (const p of pool) {
        if (preferred && keyId(p) === keyId(preferred)) continue;
        order.push(p);
      }
      let last = "";
      const retried = new Set<string>();
      for (const p of order) {
        if (dead.has(keyId(p))) continue;
        if (timeLeft() < 8000) {
          throw new Error("FUNCTION_INVOCATION_TIMEOUT");
        }
        try {
          const out = await runOne(
            p.provider,
            p.apiKey,
            p.model,
            system,
            user,
            imgs,
            maxTokens
          );
          return { text: out.text, used: p, truncated: out.truncated };
        } catch (e: any) {
          last = String(e?.message || e || "");
          const isTimeout = /timeout|aborted|FUNCTION_INVOCATION/i.test(last);
          if (
            isTransientLoad(last) &&
            !isTimeout &&
            timeLeft() > 90000 &&
            !retried.has(keyId(p))
          ) {
            retried.add(keyId(p));
            await new Promise((r) => setTimeout(r, 1600));
            try {
              const out = await runOne(
                p.provider,
                p.apiKey,
                p.model,
                system,
                user,
                imgs,
                maxTokens
              );
              notes.push(
                `${providerLabel(p.provider)}가 잠시 붐벼 한 번 더 시도해 성공했습니다.`
              );
              return {
                text: out.text,
                used: p,
                truncated: out.truncated,
              };
            } catch (e2: any) {
              last = String(e2?.message || e2 || last);
            }
          }
          dead.add(keyId(p));
          notes.push(
            `${providerLabel(p.provider)}를 건너뛰고 다른 열쇠로 이어서 시도합니다.`
          );
          continue;
        }
      }
      throw new Error(
        translateApiError(last) ||
          "쓸 수 있는 열쇠가 없습니다. 다른 열쇠를 붙여넣거나 한도를 확인해 주세요."
      );
    }

    type ProgressEv = { type: "progress"; pct: number; label: string };
    type DoneEv = { type: "done"; draft: string; note?: string };
    type ErrEv = { type: "error"; error: string };
    type StreamEv = ProgressEv | DoneEv | ErrEv;

    const wantsStream = (req.headers.get("accept") || "").includes(
      "text/event-stream"
    );

    async function writeDraft(emit: (ev: StreamEv) => void) {
      if (mode === "review") {
        const one = assignRoles(pool).reviewer || pool[0];
        emit({
          type: "progress",
          pct: 36,
          label: `${providerLabel(one.provider)}로 위법 여부와 유형을 살피는 중입니다…`,
        });
        const written = await runOneWithFallback(
          one,
          systemPrompt,
          userPrompt,
          [],
          2000
        );
        if (!written.text.trim()) {
          throw new Error("모델이 빈 응답을 반환했습니다.");
        }
        emit({
          type: "done",
          draft: written.text,
          note: notes.filter(Boolean).join(" "),
        });
        return;
      }

      emit({
        type: "progress",
        pct: 22,
        label: "자료를 넘기고 작성을 시작합니다…",
      });

      const writerPref = assignRoles(pool).writer || pool[0];
      emit({
        type: "progress",
        pct: 48,
        label: `${providerLabel(writerPref.provider)}로 의결서를 쓰는 중입니다…`,
      });
      const firstBudget = draftTokenBudget(writerPref.provider, "first");
      const written = await runOneWithFallback(
        writerPref,
        systemPrompt,
        userPrompt,
        images,
        firstBudget
      );
      let draft = written.text;
      let used = written.used;
      let hops = 0;
      emit({
        type: "progress",
        pct: 70,
        label: `${providerLabel(used.provider)}가 본문을 쓰고 있습니다…`,
      });

      if (!draft.trim()) {
        throw new Error("모델이 빈 응답을 반환했습니다.");
      }

      while (isDraftIncomplete(draft) && hops < 2 && timeLeft() > 28000) {
        hops += 1;
        emit({
          type: "progress",
          pct: hops === 1 ? 78 : 86,
          label: `${providerLabel(used.provider)}가 끊긴 글을 이어서 결론까지 씁니다…`,
        });
        const more = await runOneWithFallback(
          used,
          systemPrompt,
          buildContinueUserPrompt(draft),
          [],
          draftTokenBudget(used.provider, "continue")
        );
        draft = mergeContinuation(draft, more.text);
        used = more.used;
      }

      if (isDraftIncomplete(draft)) {
        notes.push(
          "글이 한도로 짧을 수 있습니다. 다시 누르면 결론까지 이어서 채웁니다."
        );
      } else if (hops > 0) {
        notes.push("출력이 중간에 끊겨 결론까지 이어서 썼습니다.");
      }

      emit({
        type: "progress",
        pct: 92,
        label: `${providerLabel(used.provider)}가 본문을 썼습니다.`,
      });
      emit({
        type: "done",
        draft,
        note: notes.filter(Boolean).join(" "),
      });
    }

    if (wantsStream) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          let lastProgress: ProgressEv | null = null;
          const emit = (ev: StreamEv) => {
            if (ev.type === "progress") lastProgress = ev;
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(ev)}\n\n`)
            );
          };
          const ping = setInterval(() => {
            try {
              controller.enqueue(encoder.encode(`: ping\n\n`));
              if (lastProgress) {
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify(lastProgress)}\n\n`)
                );
              }
            } catch {
              /* stream already closed */
            }
          }, 8000);
          const killer = setTimeout(() => {
            try {
              emit({
                type: "error",
                error: translateApiError("FUNCTION_INVOCATION_TIMEOUT"),
              });
              controller.close();
            } catch {
              /* already closed */
            }
          }, HOST_BUDGET_MS);
          try {
            await writeDraft(emit);
          } catch (e: any) {
            emit({
              type: "error",
              error: translateApiError(e?.message || "생성 실패"),
            });
          } finally {
            clearInterval(ping);
            clearTimeout(killer);
            try {
              controller.close();
            } catch {
              /* already closed by killer */
            }
          }
        },
      });
      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    let draft = "";
    let note = "";
    await writeDraft((ev) => {
      if (ev.type === "done") {
        draft = ev.draft;
        note = ev.note || "";
      }
    });
    return Response.json({ ok: true, draft, note });
  } catch (e: any) {
    return Response.json(
      { ok: false, error: translateApiError(e?.message || "생성 실패") },
      { status: 500 }
    );
  }
}
