import { applyApiCors } from "./_cors.js";

export default async function healthHandler(req: any, res: any) {
  res?.setHeader?.("Cache-Control", "no-store, no-cache, must-revalidate");
  if (applyApiCors(req, res, { methods: "GET, HEAD, OPTIONS" })) {
    return;
  }

  const method = String(req?.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  if (method === "HEAD") {
    return typeof res.end === "function" ? res.status(200).end() : res.status(200).json({});
  }

  return res.status(200).json({
    ok: true,
    status: "ok",
    service: "kp3-an-phu-api",
    timestamp: new Date().toISOString(),
  });
}
