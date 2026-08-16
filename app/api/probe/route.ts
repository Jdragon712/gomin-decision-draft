import {
  detectProviderFromKey,
  sanitizeApiKey,
  type ProviderId,
} from "@/lib/constants";
import { pickUsableModel, stripModelId } from "@/lib/model-pick";
import { translateApiError } from "@/lib/api-errors";
import { corsPreflight, withCors } from "@/lib/cors";

export const runtime = "nodejs";
export const maxDuration = 30;

async function listOpenAI(apiKey: string) {
  const res = await fetch("https://api.openai.com/v1/models", {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `OpenAI ${res.status}`);
  return (data.data || [])
    .map((m: any) => stripModelId(m.id))
    .filter((id: string) => /gpt|o1|o3|o4/i.test(id));
}

async function listXai(apiKey: string) {
  const res = await fetch("https://api.x.ai/v1/models", {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.error?.message ||
        (typeof data?.error === "string" ? data.error : "") ||
        `xAI ${res.status}`
    );
  }
  return (data.data || data.models || []).map((m: any) =>
    stripModelId(m.id || m.name)
  );
}

async function listGemini(apiKey: string) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Gemini ${res.status}`);
  return (data.models || [])
    .map((m: any) => stripModelId(m.name))
    .filter((id: string) => /gemini/i.test(id) && !/embed|tts|image/i.test(id));
}

async function listClaude(apiKey: string) {
  const res = await fetch("https://api.anthropic.com/v1/models", {
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || data?.message || `Claude ${res.status}`);
  }
  return (data.data || []).map((m: any) => stripModelId(m.id));
}

function compatError(data: any, status: number, label: string) {
  return (
    data?.error?.message ||
    (typeof data?.error === "string" ? data.error : "") ||
    `${label} ${status}`
  );
}

async function listCompat(
  url: string,
  apiKey: string,
  label: string,
  extra: Record<string, string> = {}
) {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...extra,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(compatError(data, res.status, label));
  return (data.data || data.models || []).map((m: any) =>
    stripModelId(m.id || m.name)
  );
}

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function POST(req: Request) {
  return withCors(req, await handleProbe(req));
}

async function handleProbe(req: Request) {
  try {
    const apiKey = sanitizeApiKey(req.headers.get("x-api-key") || "");
    if (apiKey.length < 8) {
      return Response.json({ ok: false, error: "열쇠가 없습니다." }, { status: 401 });
    }
    const body = await req.json().catch(() => ({}));
    let provider = (body.provider || detectProviderFromKey(apiKey)) as ProviderId | null;
    if (!provider) {
      return Response.json(
        { ok: false, error: "어느 회사 열쇠인지 알 수 없습니다. 왼쪽에서 회사를 골라 주세요." },
        { status: 400 }
      );
    }
    let models: string[] = [];
    async function listFor(p: ProviderId) {
      if (p === "openai") return listOpenAI(apiKey);
      if (p === "xai") return listXai(apiKey);
      if (p === "gemini") return listGemini(apiKey);
      if (p === "claude") return listClaude(apiKey);
      if (p === "deepseek") {
        return listCompat("https://api.deepseek.com/models", apiKey, "딥시크");
      }
      if (p === "openrouter") {
        return listCompat("https://openrouter.ai/api/v1/models", apiKey, "오픈라우터", {
          "HTTP-Referer": "http://127.0.0.1:3000",
          "X-Title": "gomin-decision-draft",
        });
      }
      if (p === "mistral") {
        return listCompat("https://api.mistral.ai/v1/models", apiKey, "미스트랄");
      }
      if (p === "groq") {
        return listCompat(
          "https://api.groq.com/openai/v1/models",
          apiKey,
          "Groq"
        );
      }
      throw new Error("지원하지 않는 회사입니다.");
    }

    try {
      models = await listFor(provider);
    } catch (first: any) {
      if (provider === "openai" && apiKey.startsWith("sk-")) {
        try {
          models = await listFor("deepseek");
          provider = "deepseek";
        } catch {
          throw first;
        }
      } else {
        throw first;
      }
    }
    const chosen = pickUsableModel(provider, models);
    return Response.json({
      ok: true,
      provider,
      models: models.slice(0, 40),
      chosen,
    });
  } catch (e: any) {
    return Response.json(
      { ok: false, error: translateApiError(e?.message || "모델 목록을 가져오지 못했습니다.") },
      { status: 400 }
    );
  }
}
