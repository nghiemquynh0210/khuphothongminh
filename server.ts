import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import healthHandler from "./api/health";
import keepAliveHandler from "./api/keepalive";
import staffAdminHandler from "./api/staff-admin";
import ocrDocumentHandler from "./api/ocr-document";
import chatHandler from "./api/chat";
import uploadStorageHandler from "./api/upload-storage";
import notificationsHandler from "./api/notifications";

dotenv.config({ path: [".env.local", ".env"] });

const PROD_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline' https://maps.googleapis.com https://unpkg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https://*.supabase.co https://images.unsplash.com https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com https://server.arcgisonline.com https://mt0.google.com https://mt1.google.com https://mt2.google.com https://mt3.google.com https://maps.gstatic.com https://maps.googleapis.com https://unpkg.com https://danguy.phuonganphu.gov.vn https://*.phuonganphu.gov.vn https://zalo-article-photo.zadn.vn https://*.zadn.vn https://*.zdn.vn https://img.vietqr.io https://api.qrserver.com; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://maps.googleapis.com https://nominatim.openstreetmap.org https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com https://generativelanguage.googleapis.com; frame-src 'self' https://www.google.com https://maps.google.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; upgrade-insecure-requests";

// Chống sập tiến trình khi gặp lỗi mạng bất khả kháng (ECONNRESET, ConnectTimeoutError)
process.on("unhandledRejection", (reason) => {
  console.warn("⚠️ [Server] Unhandled Rejection được bắt và xử lý an toàn:", reason);
});

process.on("uncaughtException", (error) => {
  console.error("⚠️ [Server] Uncaught Exception được bắt và xử lý an toàn:", error);
});

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === "production";

  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=(self)");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    if (isProd) {
      res.setHeader("Content-Security-Policy", PROD_CSP);
    }
    next();
  });

  const smallJson = express.json({ limit: "1mb" });
  const mediaJson = express.json({ limit: "12mb" });

  const asyncRoute =
    (handler: (req: any, res: any) => any) => async (req: any, res: any, next: any) => {
      try {
        await handler(req, res);
      } catch (err) {
        next(err);
      }
    };

  // Health Check Endpoint chuẩn nhẹ
  app.all("/api/health", asyncRoute((req, res) => healthHandler(req, res)));

  // Keep-Alive / Cron Endpoint (ngăn Supabase tự dừng sau 7 ngày)
  app.all("/api/keepalive", smallJson, asyncRoute((req, res) => keepAliveHandler(req, res)));

  // Quản trị Đăng ký & Phê duyệt Tài khoản Cán bộ (xác thực JWT + Service Role)
  app.all("/api/staff-admin", smallJson, asyncRoute((req, res) => staffAdminHandler(req, res)));

  // AI Multimodal OCR Giấy phép kinh doanh, Sổ đỏ & Lịch làm việc Phường
  app.all("/api/ocr-document", mediaJson, asyncRoute((req, res) => ocrDocumentHandler(req, res)));

  // Tải tệp an toàn lên Supabase Storage Buckets
  app.all("/api/upload-storage", mediaJson, asyncRoute((req, res) => uploadStorageHandler(req, res)));

  // Trợ lý AI Khu phố 3 Đa phương thức
  app.all("/api/chat", mediaJson, asyncRoute((req, res) => chatHandler(req, res)));

  // Kết nối Zalo OA & Email tự động nhắc gia hạn tạm trú 15 ngày + AI soạn & phát thông báo cộng đồng
  app.all("/api/notifications", mediaJson, asyncRoute((req, res) => notificationsHandler(req, res)));

  // Serve static files or Vite in development
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(
      "/assets",
      express.static(path.join(distPath, "assets"), {
        immutable: true,
        maxAge: "1y",
        fallthrough: false,
      })
    );
    app.get("/privacy", (_req, res) => {
      res.sendFile(path.join(distPath, "privacy-policy.html"));
    });
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Xử lý lỗi JSON malformed & lỗi nội bộ an toàn (không rò rỉ stack trace)
  app.use((err: any, _req: any, res: any, next: any) => {
    if (res.headersSent) return next(err);
    if (err instanceof SyntaxError && "body" in err) {
      return res.status(400).json({ ok: false, error: "Dữ liệu JSON gửi lên không hợp lệ." });
    }
    if (err?.type === "entity.too.large") {
      return res.status(413).json({ ok: false, error: "Kích thước dữ liệu vượt quá giới hạn cho phép." });
    }
    console.error("[Server] Unhandled route error:", err?.name || "UnknownError");
    return res.status(500).json({ ok: false, error: "Lỗi máy chủ nội bộ." });
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.info(`Server is running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
