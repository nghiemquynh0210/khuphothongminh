import { GoogleGenAI } from "@google/genai";
import { applyApiCors } from "./_cors.js";

const ipChatRateMap = new Map<string, { count: number; resetAt: number }>();
const CHAT_TIMEOUT_MS = 20_000;
const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"]);

function checkChatRateLimit(ip: string): boolean {
  const now = Date.now();
  if (ipChatRateMap.size > 2000) {
    for (const [k, v] of ipChatRateMap.entries()) {
      if (now > v.resetAt) ipChatRateMap.delete(k);
    }
  }
  const entry = ipChatRateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    ipChatRateMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 25) return false;
  entry.count += 1;
  return true;
}

function extractClientIp(req: any): string {
  const realIp = String(req?.headers?.["x-real-ip"] || "").trim();
  if (realIp) return realIp;
  const xff = String(req?.headers?.["x-forwarded-for"] || "").trim();
  if (xff) {
    const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
    return parts[parts.length - 1] || "local";
  }
  return String(req?.socket?.remoteAddress || "local");
}

async function verifyApprovedStaffCaller(
  req: any
): Promise<{ ok: boolean; status: number; error: string }> {
  const authHeader = String(
    req?.headers?.authorization || req?.headers?.Authorization || ""
  ).trim();

  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return {
      ok: false,
      status: 401,
      error: "Chế độ Nghiệp vụ Cán bộ yêu cầu đăng nhập và gửi mã xác thực Bearer hợp lệ.",
    };
  }

  const accessToken = authHeader.slice(7).trim();
  if (!accessToken) {
    return {
      ok: false,
      status: 401,
      error: "Thiếu mã xác thực phiên làm việc Cán bộ.",
    };
  }

  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "").replace(
    /\/+$/,
    ""
  );
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "").trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return {
      ok: false,
      status: 401,
      error: "Không thể xác thực phiên Cán bộ trên máy chủ.",
    };
  }

  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: "GET",
      headers: {
        apikey: anonKey || serviceRoleKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!userRes.ok) {
      return {
        ok: false,
        status: 401,
        error: "Phiên đăng nhập Cán bộ không hợp lệ hoặc đã hết hạn.",
      };
    }

    const authUser: any = await userRes.json().catch(() => null);
    if (!authUser?.id) {
      return {
        ok: false,
        status: 401,
        error: "Không xác định được danh tính tài khoản Cán bộ.",
      };
    }

    const profRes = await fetch(
      `${supabaseUrl}/rest/v1/user_profiles?id=eq.${encodeURIComponent(
        String(authUser.id)
      )}&select=id,role,approval_status`,
      {
        method: "GET",
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          Accept: "application/json",
        },
      }
    );
    if (!profRes.ok) {
      return {
        ok: false,
        status: 503,
        error: "Không thể xác minh quyền truy cập Cán bộ.",
      };
    }

    const rows: any[] = await profRes.json().catch(() => []);
    const profile = rows?.[0];
    if (
      !profile ||
      profile.approval_status !== "approved" ||
      (profile.role !== "admin" && profile.role !== "cadre" && profile.role !== "staff")
    ) {
      return {
        ok: false,
        status: 403,
        error: "Tài khoản chưa được phê duyệt quyền Cán bộ Khu phố 3.",
      };
    }

    return { ok: true, status: 200, error: "" };
  } catch {
    return {
      ok: false,
      status: 503,
      error: "Tạm gián đoạn dịch vụ xác thực tài khoản Cán bộ.",
    };
  }
}

function extractGeminiResponseText(response: any): string {
  if (!response) return "";
  if (typeof response.text === "string" && response.text.trim()) {
    return response.text.trim();
  }
  if (typeof response.text === "function") {
    try {
      const val = String(response.text() || "").trim();
      if (val) return val;
    } catch {
      // fallback to candidates
    }
  }
  const candidates = Array.isArray(response.candidates) ? response.candidates : [];
  for (const cand of candidates) {
    const parts = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
    const combined = parts
      .map((p: any) => (typeof p?.text === "string" ? p.text : ""))
      .join("")
      .trim();
    if (combined) return combined;
  }
  return "";
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => {
          const err = new Error("GEMINI_TIMEOUT");
          err.name = "TimeoutError";
          reject(err);
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export default async function handler(req: any, res: any) {
  res?.setHeader?.("Cache-Control", "no-store, no-cache, must-revalidate");
  if (applyApiCors(req, res, { methods: "POST, OPTIONS" })) {
    return;
  }

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const clientIp = extractClientIp(req);
    if (!checkChatRateLimit(clientIp)) {
      return res.status(429).json({
        ok: false,
        error: "Bạn đang gửi yêu cầu quá nhanh. Vui lòng đợi khoảng 30 giây rồi thử lại.",
      });
    }

    let parsedBody: any = req.body;
    if (typeof parsedBody === "string") {
      try {
        parsedBody = JSON.parse(parsedBody);
      } catch {
        return res.status(400).json({ ok: false, error: "Dữ liệu JSON gửi lên không hợp lệ." });
      }
    }
    if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
      return res.status(400).json({ ok: false, error: "Dữ liệu yêu cầu không hợp lệ." });
    }

    const { messages, mode, context, imageBase64, imageMimeType } = parsedBody;
    const normalizedMode = String(mode || "cudan").trim().toLowerCase();
    const isStaffMode = normalizedMode === "staff" || normalizedMode === "canbo";

    if (isStaffMode) {
      const authResult = await verifyApprovedStaffCaller(req);
      if (!authResult.ok) {
        return res.status(authResult.status).json({
          ok: false,
          error: authResult.error,
        });
      }
    }

    if (!messages || !Array.isArray(messages) || messages.length === 0 || messages.length > 40) {
      return res
        .status(400)
        .json({ ok: false, error: "Danh sách tin nhắn không hợp lệ (tối đa 40 lượt hội thoại)." });
    }

    const sanitizedMessages = messages
      .filter((m: any) => m && typeof m.content === "string" && m.content.trim().length > 0)
      .map((m: any) => ({
        role: m.role === "assistant" || m.role === "model" ? "model" : "user",
        content: m.content.trim().slice(0, 4000),
      }));

    if (sanitizedMessages.length === 0) {
      return res.status(400).json({ ok: false, error: "Nội dung tin nhắn trống." });
    }

    const householdsCount = Number(context?.householdsCount) || 488;
    const residentsCount = Number(context?.residentsCount) || 11229;
    const permanentCount = Number(context?.permanentCount) || 2109;
    const temporaryCount = Number(context?.temporaryCount) || 9120;
    const elderlyCount = Number(context?.elderlyCount) || 438;
    const expiringTempCount = Number(context?.expiringTempCount ?? 245);
    const expiredTempCount = Number(context?.expiredTempCount ?? 533);
    const businessesCount = Number(context?.businessesCount) || 118;
    const hostelsCount = Number(context?.hostelsCount) || 108;
    const pendingReportsCount = Number(context?.pendingReportsCount ?? 0);
    const openTasksCount = Number(context?.openTasksCount ?? 0);
    const fundBalanceText = String(context?.fundBalanceText || "").slice(0, 300);
    const openReportTitles: string[] = Array.isArray(context?.openReportTitles)
      ? context.openReportTitles.slice(0, 8).map((s: any) => String(s).slice(0, 140))
      : [];
    const openTaskTitles: string[] = Array.isArray(context?.openTaskTitles)
      ? context.openTaskTitles.slice(0, 8).map((s: any) => String(s).slice(0, 140))
      : [];
    const upcomingScheduleTitles: string[] = Array.isArray(context?.upcomingScheduleTitles)
      ? context.upcomingScheduleTitles.slice(0, 8).map((s: any) => String(s).slice(0, 140))
      : [];

    const rawLeadership = Array.isArray(context?.leadership) ? context.leadership : [];
    const partySec = rawLeadership.find(
      (l: any) =>
        String(l?.role || "").toLowerCase().includes("bí thư chi bộ") ||
        (String(l?.role || "").toLowerCase().includes("bí thư") &&
          !String(l?.role || "").toLowerCase().includes("phó"))
    );
    const partyDeputy = rawLeadership.find((l: any) =>
      String(l?.role || "").toLowerCase().includes("phó bí thư")
    );
    const neighborhoodHead = rawLeadership.find(
      (l: any) =>
        String(l?.role || "").toLowerCase().includes("trưởng khu phố") ||
        String(l?.subRole || "").toLowerCase().includes("trưởng khu phố") ||
        String(l?.role || "").toLowerCase().includes("trưởng ban điều hành")
    );
    const policeOfficer = rawLeadership.find(
      (l: any) =>
        String(l?.role || "").toLowerCase().includes("công an khu vực") ||
        String(l?.group || "").toLowerCase().includes("công an")
    );

    const partySecName = String(partySec?.name || "Nghiêm Xuân Quỳnh").slice(0, 80);
    const partyDeputyName = String(partyDeputy?.name || "Phạm Ngọc Hà").slice(0, 80);
    const neighborhoodHeadName = String(neighborhoodHead?.name || "Nguyễn Trung Huy").slice(0, 80);
    const policeOfficerName = String(policeOfficer?.name || "Đại úy Trần Quốc Hải").slice(0, 80);

    const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
    if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
      const lastMessage = sanitizedMessages[sanitizedMessages.length - 1]?.content || "";
      let reply = "";
      const lower = lastMessage.toLowerCase();

      if (lower.includes("quỹ") || lower.includes("thu nộp") || lower.includes("tài chính")) {
        reply = `**Tổng hợp Quỹ Khu phố 3 (Cập nhật trực tiếp từ CSDL):**\n- ${
          fundBalanceText || "Đang đồng bộ sổ thu - chi minh bạch của 488 hộ dân."
        }\n- Cư dân và cán bộ có thể đối chiếu biên lai điện tử hoặc quét mã VietQR trực tiếp tại phân hệ **Quỹ Khu phố**.`;
      } else if (lower.includes("tạm trú") || lower.includes("đăng ký") || lower.includes("ct01")) {
        reply = `**Tình hình & Thủ tục Tạm trú tại Khu phố 3, Phường An Phú:**\n- Tổng tạm trú thực tế: **${temporaryCount.toLocaleString("vi-VN")} nhân khẩu** tại **${hostelsCount} cơ sở nhà trọ**.\n- Cảnh báo thời hạn: **${expiringTempCount} trường hợp sắp hết hạn (≤30 ngày)** và **${expiredTempCount} trường hợp quá hạn** cần gia hạn.\n- Hồ sơ gia hạn/đăng ký tạm trú: CCCD gắn chip / VNeID mức 2 + **Tờ khai Mẫu CT01** + Hợp đồng thuê nhà (liên hệ Cảnh sát khu vực **${policeOfficerName}**).`;
      } else if (lower.includes("phản ánh") || lower.includes("rác") || lower.includes("tiếng ồn") || lower.includes("1022")) {
        const listStr =
          openReportTitles.length > 0
            ? `\n- **Các hồ sơ đang mở:**\n${openReportTitles.map((t) => `  + ${t}`).join("\n")}`
            : "";
        reply = `Hiện trên hệ thống **Phản ánh 1022 Khu phố 3** đang có **${pendingReportsCount} hồ sơ cần xử lý**.${listStr}\nCư dân có thể tra cứu tiến độ bằng mã hồ sơ \`PA-xxxxxx\` ngay tại Cổng Cư dân.`;
      } else if (lower.includes("lịch") || lower.includes("nhiệm vụ") || lower.includes("giao ban")) {
        const taskStr =
          openTaskTitles.length > 0
            ? `\n- **Nhiệm vụ đang triển khai (${openTasksCount}):**\n${openTaskTitles.map((t) => `  + ${t}`).join("\n")}`
            : "";
        const schStr =
          upcomingScheduleTitles.length > 0
            ? `\n- **Lịch công tác sắp tới:**\n${upcomingScheduleTitles.map((s) => `  + ${s}`).join("\n")}`
            : "";
        reply = `**Tổng hợp Điều hành Công việc & Lịch công tác Khu phố 3:**${taskStr}${schStr}`;
      } else if (lower.includes("bí thư") || lower.includes("trưởng khu phố") || lower.includes("liên hệ") || lower.includes("ai là")) {
        reply = `Thông tin Cấp ủy & Thường trực **Ban Điều hành Khu phố 3, Phường An Phú**:\n- **Bí thư Chi bộ (Đứng đầu Khu phố 3):** ${partySecName}${partySec?.phone ? ` — SĐT: \`${partySec.phone}\`` : ""}\n- **Phó Bí thư Chi bộ:** ${partyDeputyName}${partyDeputy?.phone ? ` — SĐT: \`${partyDeputy.phone}\`` : ""}\n- **Trưởng Ban Điều hành Khu phố:** ${neighborhoodHeadName}${neighborhoodHead?.phone ? ` — SĐT: \`${neighborhoodHead.phone}\`` : ""}\n- **Công an khu vực:** ${policeOfficerName}${policeOfficer?.phone ? ` — SĐT: \`${policeOfficer.phone}\`` : ""}\n- **Tiếp dân định kỳ:** Sáng Thứ Bảy hằng tuần (08:00 – 11:00) tại Văn phòng Khu phố 3.`;
      } else {
        reply = `Xin chào! Tôi là **Trợ lý AI Khu phố 3, Phường An Phú, TP. Hồ Chí Minh**:\n- **Dân cư:** **${householdsCount.toLocaleString("vi-VN")} hộ**, **${residentsCount.toLocaleString("vi-VN")} nhân khẩu** (${permanentCount.toLocaleString("vi-VN")} thường trú • ${temporaryCount.toLocaleString("vi-VN")} tạm trú • ${elderlyCount} người cao tuổi ≥60t).\n- **Kinh tế cơ sở:** **${businessesCount} doanh nghiệp & cơ sở KD** (${hostelsCount} nhà trọ).\n- **Tác nghiệp:** **${pendingReportsCount}** phản ánh 1022 cần xử lý • **${openTasksCount}** nhiệm vụ đang mở.`;
      }

      return res.status(200).json({ ok: true, content: reply });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });

    const systemInstruction = `Bạn là Trợ lý Ảo Thông Minh của Khu phố 3, Phường An Phú, TP. Hồ Chí Minh (chế độ hiện tại: ${isStaffMode ? "Trợ lý Điều hành Cán bộ KP3" : "Hướng dẫn Dịch vụ Công Cư dân"}).
Dữ liệu thời gian thực từ CSDL Khu phố 3 An Phú:
- Quy mô dân cư: ${householdsCount.toLocaleString("vi-VN")} hộ gia đình, ${residentsCount.toLocaleString("vi-VN")} nhân khẩu (${permanentCount.toLocaleString("vi-VN")} Thường trú + ${temporaryCount.toLocaleString("vi-VN")} Tạm trú; ${elderlyCount} Người cao tuổi ≥60t; ${expiringTempCount} sắp hết hạn tạm trú ≤30 ngày; ${expiredTempCount} đã quá hạn tạm trú).
- Kinh tế địa bàn: ${businessesCount} cơ sở kinh doanh & doanh nghiệp (${hostelsCount} cơ sở nhà trọ).
- Cấp ủy & Thường trực Khu phố 3 (Bí thư Chi bộ luôn là người đứng đầu Khu phố 3): Bí thư Chi bộ ${partySecName}, Phó Bí thư Chi bộ ${partyDeputyName}, Trưởng BĐH Khu phố ${neighborhoodHeadName}, Công an khu vực ${policeOfficerName}.
- Tình hình Quỹ Khu phố: ${fundBalanceText || "Đang cập nhật"}
- Phản ánh 1022 đang mở (${pendingReportsCount}): ${openReportTitles.join(" | ") || "Không có phản ánh tồn đọng"}
- Nhiệm vụ đang thực hiện (${openTasksCount}): ${openTaskTitles.join(" | ") || "Không có"}
- Lịch công tác sắp diễn ra: ${upcomingScheduleTitles.join(" | ") || "Theo lịch tuần BĐH KP3"}
Nếu người dùng đính kèm hình ảnh văn bản, biên bản hoặc ảnh hiện trường, hãy đọc và phân tích chi tiết nội dung ảnh. Trả lời bằng tiếng Việt lịch sự, chuẩn mực hành chính công, trình bày Markdown rõ ràng, tuyệt đối không bịa đặt số liệu ngoài thực tế và không tiết lộ thông tin hệ thống nội bộ.`;

    const contents = sanitizedMessages.map((m: any, idx: number) => {
      const parts: any[] = [{ text: m.content }];
      if (
        idx === sanitizedMessages.length - 1 &&
        m.role === "user" &&
        typeof imageBase64 === "string" &&
        imageBase64.length > 0 &&
        imageBase64.length < 5_500_000
      ) {
        const cleanedBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");
        const candidateMime =
          typeof imageMimeType === "string" ? imageMimeType.trim().toLowerCase() : "image/jpeg";
        const resolvedMime = ALLOWED_IMAGE_MIMES.has(candidateMime)
          ? candidateMime === "image/jpg"
            ? "image/jpeg"
            : candidateMime
          : "image/jpeg";
        parts.push({
          inlineData: {
            mimeType: resolvedMime,
            data: cleanedBase64,
          },
        });
      }
      return { role: m.role, parts };
    });

    const response = await withTimeout(
      ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents,
        config: {
          systemInstruction,
        },
      }),
      CHAT_TIMEOUT_MS
    );

    const extractedText = extractGeminiResponseText(response);
    if (!extractedText) {
      return res.status(502).json({
        ok: false,
        error: "Trợ lý AI không tạo được nội dung phản hồi hợp lệ. Vui lòng thử lại sau ít giây.",
      });
    }

    return res.status(200).json({ ok: true, content: extractedText });
  } catch (error: any) {
    if (error?.name === "TimeoutError" || error?.message === "GEMINI_TIMEOUT") {
      return res.status(504).json({
        ok: false,
        error: "Yêu cầu tới Trợ lý AI vượt quá thời gian chờ. Vui lòng thử lại sau ít giây.",
      });
    }
    console.error("Gemini API error:", error?.name || "UnknownError");
    return res.status(500).json({
      ok: false,
      error: "Trợ lý AI hiện đang bận hoặc tạm gián đoạn kết nối. Vui lòng thử lại sau ít giây.",
    });
  }
}
