function originAllowed(origin: string) {
  if (!origin) return false;
  if (
    origin === "https://jdragon712.github.io" ||
    origin.endsWith(".github.io")
  ) {
    return true;
  }
  if (
    origin.startsWith("http://127.0.0.1:") ||
    origin.startsWith("http://localhost:")
  ) {
    return true;
  }
  if (origin.endsWith(".vercel.app")) return true;
  return false;
}

export function allowOrigin(req: Request) {
  const origin = req.headers.get("origin") || "";
  return originAllowed(origin) ? origin : "";
}

export function withCors(req: Request, res: Response) {
  const origin = allowOrigin(req);
  if (!origin) return res;
  const headers = new Headers(res.headers);
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Vary", "Origin");
  headers.set("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Accept, x-api-key"
  );
  headers.set("Access-Control-Max-Age", "86400");
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

export function corsPreflight(req: Request) {
  return withCors(req, new Response(null, { status: 204 }));
}
