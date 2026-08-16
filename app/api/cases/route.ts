import { CASE_API_DEFAULT } from "@/lib/constants";
import { searchCases } from "@/lib/cases";
import { corsPreflight, withCors } from "@/lib/cors";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function GET(req: Request) {
  return withCors(req, await handleGet(req));
}

async function handleGet(req: Request) {
  try {
    const q = new URL(req.url).searchParams.get("q") || "";
    if (q.trim().length < 2) {
      return Response.json({
        ok: true,
        bags: { gripe: [], appeal: [], cases: [], statutes: [] },
      });
    }
    const base = process.env.NEXT_PUBLIC_CASE_API || CASE_API_DEFAULT;
    const bags = await searchCases(base, q);
    return Response.json({ ok: true, bags });
  } catch (e: any) {
    return Response.json(
      { ok: false, error: e?.message || "검색 실패" },
      { status: 502 }
    );
  }
}
