import {
  applyApiCors,
  extractTrustedClientIp,
  fetchWithTimeout,
  safeReadJsonBody,
} from "./_cors.js";

async function verifyApprovedCaller(
  req: any,
  supabaseUrl: string,
  anonKey: string,
  serviceRoleKey: string
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const authHeader = String(
    req?.headers?.authorization || req?.headers?.Authorization || ""
  ).trim();
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return {
      ok: false,
      status: 401,
      error: "Phiên đăng nhập hết hạn hoặc thiếu mã xác thực. Vui lòng đăng nhập lại.",
    };
  }
  const accessToken = authHeader.slice(7).trim();
  if (!accessToken) {
    return { ok: false, status: 401, error: "Không tìm thấy mã xác thực phiên làm việc." };
  }
  const userRes = await fetchWithTimeout(
    `${supabaseUrl}/auth/v1/user`,
    {
      method: "GET",
      headers: {
        apikey: anonKey || serviceRoleKey,
        Authorization: `Bearer ${accessToken}`,
      },
    },
    10_000
  );
  if (!userRes.ok) {
    return {
      ok: false,
      status: 401,
      error: "Phiên đăng nhập Cán bộ không hợp lệ hoặc đã hết hạn.",
    };
  }
  const authUser = await userRes.json();
  if (!authUser?.id) {
    return { ok: false, status: 401, error: "Không xác định được danh tính tài khoản." };
  }
  const profRes = await fetchWithTimeout(
    `${supabaseUrl}/rest/v1/user_profiles?id=eq.${encodeURIComponent(authUser.id)}&select=id,role,approval_status`,
    {
      method: "GET",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Accept: "application/json",
      },
    },
    10_000
  );
  if (!profRes.ok) {
    return { ok: false, status: 503, error: "Không thể truy xuất hồ sơ phân quyền." };
  }
  const rows = await profRes.json();
  const profile = rows?.[0];
  if (
    !profile ||
    profile.approval_status !== "approved" ||
    (profile.role !== "admin" && profile.role !== "cadre")
  ) {
    return { ok: false, status: 403, error: "Tài khoản chưa được phê duyệt quyền Cán bộ." };
  }
  return { ok: true };
}

const ALLOWED_BUCKETS = new Set([
  "field-reports",
  "cadastral-docs",
  "task-attachments",
  "admin-forms",
]);

const STAFF_ONLY_BUCKETS = new Set([
  "cadastral-docs",
  "task-attachments",
  "admin-forms",
]);

// Chỉ cho phép định dạng tệp an toàn — tuyệt đối chặn text/html, image/svg+xml, javascript để chống Stored XSS
const SAFE_MEDIA_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

const SAFE_OFFICE_MIMES = new Set([
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

const MAX_BASE64_CHARS = 5_600_000; // ~4.1 MB nhị phân gốc, an toàn dưới giới hạn 4.5MB của Vercel Serverless

const ipUploadBuckets = new Map<string, { count: number; resetAt: number }>();

function checkUploadRateLimit(bucketKey: string, maxPerMin: number): boolean {
  const now = Date.now();
  if (ipUploadBuckets.size > 2000) {
    for (const [k, v] of ipUploadBuckets.entries()) {
      if (now > v.resetAt) ipUploadBuckets.delete(k);
    }
  }
  const entry = ipUploadBuckets.get(bucketKey);
  if (!entry || now > entry.resetAt) {
    ipUploadBuckets.set(bucketKey, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= maxPerMin) return false;
  entry.count += 1;
  return true;
}

/**
 * Extracts entry file names from a ZIP buffer's Local File Headers and Central Directory
 * so arbitrary .zip/.jar/.apk archives cannot bypass OOXML (.docx/.xlsx) magic validation.
 */
function extractZipEntryNames(buf: Buffer): string[] {
  const names = new Set<string>();
  const len = buf.length;
  for (let i = 0; i + 30 <= len && names.size < 200; i++) {
    // Local file header: PK\x03\x04
    if (
      buf[i] === 0x50 &&
      buf[i + 1] === 0x4b &&
      buf[i + 2] === 0x03 &&
      buf[i + 3] === 0x04
    ) {
      const nameLen = buf.readUInt16LE(i + 26);
      if (nameLen > 0 && nameLen <= 256 && i + 30 + nameLen <= len) {
        names.add(buf.toString("utf8", i + 30, i + 30 + nameLen));
      }
      continue;
    }
    // Central directory header: PK\x01\x02
    if (
      i + 46 <= len &&
      buf[i] === 0x50 &&
      buf[i + 1] === 0x4b &&
      buf[i + 2] === 0x01 &&
      buf[i + 3] === 0x02
    ) {
      const nameLen = buf.readUInt16LE(i + 28);
      if (nameLen > 0 && nameLen <= 256 && i + 46 + nameLen <= len) {
        names.add(buf.toString("utf8", i + 46, i + 46 + nameLen));
      }
    }
  }
  return Array.from(names);
}

export function isValidOfficeBinary(buf: Buffer, expectedMime: string): boolean {
  if (buf.length < 8) return false;
  // Legacy OLE2 Compound Document (.doc / .xls)
  if (
    buf[0] === 0xd0 &&
    buf[1] === 0xcf &&
    buf[2] === 0x11 &&
    buf[3] === 0xe0 &&
    buf[4] === 0xa1 &&
    buf[5] === 0xb1 &&
    buf[6] === 0x1a &&
    buf[7] === 0xe1
  ) {
    return expectedMime === "application/msword" || expectedMime === "application/vnd.ms-excel";
  }

  // OOXML ZIP-based (.docx / .xlsx)
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    const entries = extractZipEntryNames(buf);
    const lowerEntries = entries.map((e) => e.toLowerCase());
    const hasBlockedArtifact = lowerEntries.some(
      (e) =>
        e === "meta-inf/manifest.mf" ||
        e === "androidmanifest.xml" ||
        e === "classes.dex" ||
        e.includes("..") ||
        /\.(exe|dll|so|apk|jar|class|sh|bat|cmd|ps1|js|mjs|html?|svg|php)$/i.test(e)
    );
    if (hasBlockedArtifact) return false;

    const hasContentTypes = entries.includes("[Content_Types].xml");
    if (!hasContentTypes) return false;

    if (
      expectedMime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      return lowerEntries.some((e) => e === "word/document.xml" || e.startsWith("word/"));
    }
    if (
      expectedMime ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    ) {
      return lowerEntries.some((e) => e === "xl/workbook.xml" || e.startsWith("xl/"));
    }
  }
  return false;
}

function detectMagicMime(buf: Buffer, expectedMime: string): string | null {
  if (buf.length < 4) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return "image/gif";
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  if (buf.length >= 5 && buf.toString("ascii", 0, 5) === "%PDF-") return "application/pdf";
  if (isValidOfficeBinary(buf, expectedMime)) return "office";
  return null;
}

export default async function uploadStorageHandler(req: any, res: any) {
  res?.setHeader?.("Cache-Control", "no-store, no-cache, must-revalidate");
  if (applyApiCors(req, res, { methods: "POST, OPTIONS" })) {
    return;
  }
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const clientIp = extractTrustedClientIp(req);

    const bodyResult = safeReadJsonBody(req);
    if (!bodyResult.ok) {
      return res.status(400).json({ ok: false, error: bodyResult.error });
    }
    const parsedBody = bodyResult.data;

    const {
      bucket,
      folder = "uploads",
      fileName = "file",
      mimeType,
      contentType,
      fileBase64,
    } = parsedBody;

    const bucketStr = String(bucket || "").trim();
    const isPublicFieldReportBucket = bucketStr === "field-reports";

    if (
      !checkUploadRateLimit(
        `${isPublicFieldReportBucket ? "pub" : "staff"}:${clientIp}`,
        isPublicFieldReportBucket ? 25 : 45
      )
    ) {
      return res.status(429).json({
        ok: false,
        error: "Tải tệp quá nhanh, vui lòng thử lại sau ít giây.",
      });
    }

    const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "").replace(/\/+$/, "");
    const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "").trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

    // Xác thực Authorization JWT TRƯỚC KHI kiểm tra payload cho mọi yêu cầu không thuộc bucket phản ánh công khai (fail-closed)
    if (!isPublicFieldReportBucket) {
      const authHeader = String(req?.headers?.authorization || req?.headers?.Authorization || "").trim();
      if (!authHeader.toLowerCase().startsWith("bearer ") || !authHeader.slice(7).trim()) {
        return res.status(401).json({
          ok: false,
          error: "Yêu cầu xác thực tài khoản Cán bộ để tải hồ sơ nội bộ.",
        });
      }
      if (!supabaseUrl || !serviceRoleKey) {
        return res.status(503).json({
          ok: false,
          reason: "auth_service_unavailable",
          error: "Dịch vụ xác thực Cán bộ chưa sẵn sàng trên máy chủ (fail-closed).",
        });
      }
      const callerCheck = await verifyApprovedCaller(req, supabaseUrl, anonKey, serviceRoleKey);
      if (!callerCheck.ok) {
        return res.status(callerCheck.status || 401).json({
          ok: false,
          error: callerCheck.error || "Yêu cầu xác thực tài khoản Cán bộ để tải hồ sơ nội bộ.",
        });
      }
    }

    if (!bucketStr || !ALLOWED_BUCKETS.has(bucketStr)) {
      return res.status(400).json({ ok: false, error: "Bucket lưu trữ không hợp lệ." });
    }

    if (!fileBase64 || typeof fileBase64 !== "string") {
      return res.status(400).json({ ok: false, error: "Thiếu dữ liệu tệp tải lên." });
    }

    const cleanedBase64 = fileBase64.replace(/^data:[^;]+;base64,/, "");
    if (cleanedBase64.length > MAX_BASE64_CHARS) {
      return res.status(413).json({
        ok: false,
        error: "Tệp vượt quá giới hạn 4 MB cho mỗi lần tải trực tuyến.",
      });
    }

    const effectiveMime = mimeType || contentType;
    const rawMime = typeof effectiveMime === "string" ? effectiveMime.trim().toLowerCase() : "";
    const normalizedMime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
    const allowOffice = STAFF_ONLY_BUCKETS.has(bucketStr);
    const isMimeAllowed =
      SAFE_MEDIA_MIMES.has(normalizedMime) ||
      (allowOffice && SAFE_OFFICE_MIMES.has(normalizedMime));

    if (!isMimeAllowed) {
      return res.status(415).json({
        ok: false,
        error: "Định dạng tệp không được phép tải lên (chỉ chấp nhận Ảnh JPG/PNG/WebP/GIF, PDF hoặc biểu mẫu Office cho Cán bộ).",
      });
    }

    const buffer = Buffer.from(cleanedBase64, "base64");
    const magic = detectMagicMime(buffer, normalizedMime);
    if (!magic || (magic === "office" && !allowOffice)) {
      return res.status(415).json({
        ok: false,
        error: "Nội dung nhị phân của tệp không hợp lệ hoặc không khớp định dạng Office/Media an toàn.",
      });
    }

    if (!supabaseUrl || !serviceRoleKey) {
      return res.status(503).json({
        ok: false,
        reason: "storage_not_configured",
        error: "Máy chủ chưa cấu hình dịch vụ lưu trữ đám mây.",
      });
    }

    const resolvedMime = magic === "office" ? normalizedMime : magic;

    // Chặn tuyệt đối path traversal ('..') và các đuôi tệp thực thi/kịch bản (.html, .svg, .js)
    const safeFolder =
      String(folder)
        .replace(/\.\.+/g, "")
        .replace(/[^a-zA-Z0-9/_-]/g, "")
        .replace(/\/+/g, "/")
        .replace(/^\/+|\/+$/g, "")
        .slice(0, 64) || "uploads";

    const rawSafeName = String(fileName)
      .replace(/\.\.+/g, "_")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .replace(/\.(html?|svg|js|mjs|cjs|xhtml|xml|php|exe|bat|cmd|sh|jar|apk|zip)$/i, ".bin")
      .slice(-80) || "file";

    const objectPath = `${safeFolder}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}-${rawSafeName}`;

    const uploadUrl = `${supabaseUrl}/storage/v1/object/${bucketStr}/${objectPath}`;

    const upResp = await fetchWithTimeout(
      uploadUrl,
      {
        method: "POST",
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": resolvedMime,
          "x-upsert": "false",
        },
        body: buffer,
      },
      15_000
    );

    if (!upResp.ok) {
      const upstreamStatus = upResp.status >= 400 && upResp.status < 500 ? upResp.status : 502;
      return res.status(upstreamStatus).json({
        ok: false,
        reason: "upload_failed",
        error: "Không thể tải tệp lên kho lưu trữ đám mây.",
      });
    }

    const publicUrl = `${supabaseUrl}/storage/v1/object/public/${bucketStr}/${objectPath}`;

    return res.status(200).json({
      ok: true,
      publicUrl,
      bucket: bucketStr,
      path: objectPath,
      sizeBytes: buffer.length,
    });
  } catch (err: any) {
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      return res.status(504).json({
        ok: false,
        reason: "upload_timeout",
        error: "Yêu cầu tải tệp lưu trữ vượt quá thời gian chờ.",
      });
    }
    return res.status(500).json({
      ok: false,
      error: "Lỗi máy chủ khi tải tệp lưu trữ.",
    });
  }
}
