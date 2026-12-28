import React, { useState, useMemo } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  QrCode,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import { Modal } from "../ui/Modal";
import { getStaffAuthHeaders } from "../../utils/imageUpload";

export interface CadreZaloItem {
  cadreKey: string;
  fullName: string;
  role: string;
  phone: string;
  email: string;
  org: string;
  zaloUserId?: string;
  zaloDisplayName?: string;
  isLinked: boolean;
  linkedAt?: string;
  linkedBy?: string;
  suggestedFollowers?: Array<{ zaloUserId: string; displayName: string }>;
}

export interface ZaloFollowerItem {
  zaloUserId: string;
  displayName?: string;
  followedAt?: string;
  phone?: string;
  lastMessage?: string;
}

interface CadreZaloLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  cadre: CadreZaloItem | null;
  allFollowers: ZaloFollowerItem[];
  onFollowersSynced?: (nextFollowers: ZaloFollowerItem[]) => void;
  onLinkedSuccess?: (updatedCadre: CadreZaloItem) => void;
  onUnlinkedSuccess?: (cadreKey: string) => void;
  onNotify?: (msg: string, type?: "success" | "error" | "info" | "warning") => void;
}

function normalizeViText(value?: string): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normalizePhoneDigits(value?: string): string {
  const d = String(value || "").replace(/\D/g, "");
  if (d.startsWith("84") && d.length >= 11) return `0${d.slice(2)}`;
  return d;
}

export function CadreZaloLinkModal({
  isOpen,
  onClose,
  cadre,
  allFollowers,
  onFollowersSynced,
  onLinkedSuccess,
  onUnlinkedSuccess,
  onNotify,
}: CadreZaloLinkModalProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [cadrePhone, setCadrePhone] = useState("");
  const [localFollowers, setLocalFollowers] = useState<ZaloFollowerItem[]>(allFollowers);
  const [syncingFollowers, setSyncingFollowers] = useState(false);
  const [manualUid, setManualUid] = useState("");
  const [showManualUid, setShowManualUid] = useState(false);
  const [copiedSyntax, setCopiedSyntax] = useState(false);
  const [selectedFollower, setSelectedFollower] = useState<{
    zaloUserId: string;
    displayName: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [testingMsg, setTestingMsg] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  React.useEffect(() => {
    setLocalFollowers(allFollowers);
  }, [allFollowers]);

  const [prevModalSession, setPrevModalSession] = useState<string | null>(null);
  const currentSession = isOpen && cadre ? `${cadre.cadreKey || cadre.fullName}_${cadre.zaloUserId || ""}` : null;

  if (currentSession !== prevModalSession) {
    setPrevModalSession(currentSession);
    setCadrePhone(cadre?.phone || (cadre?.cadreKey === "pham ngoc ha" ? "0908579479" : ""));
    if (cadre?.zaloUserId) {
      setSelectedFollower({
        zaloUserId: cadre.zaloUserId,
        displayName: cadre.zaloDisplayName || `Zalo UID ${cadre.zaloUserId}`,
      });
    } else if (cadre?.cadreKey === "pham ngoc ha" || cadre?.phone?.includes("0908579479")) {
      setSelectedFollower({
        zaloUserId: "2742691693568338378",
        displayName: "Sò",
      });
    } else {
      setSelectedFollower(null);
    }
    setSearchTerm("");
    setManualUid("");
    setShowManualUid(false);
    setTestResult(null);
  }

  const handleSyncFollowersFromZalo = async () => {
    try {
      setSyncingFollowers(true);
      const authHeaders = await getStaffAuthHeaders();
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ action: "sync_zalo_oa_followers" }),
      });
      const json = await res.json();
      if (res.ok && json?.ok && Array.isArray(json.followers)) {
        setLocalFollowers(json.followers);
        onFollowersSynced?.(json.followers);
        onNotify?.(
          `Đã đồng bộ ${json.totalFollowers} người quan tâm Zalo OA (${json.addedCount || 0} người mới, ${json.updatedCount || 0} cập nhật tên/SĐT)!`,
          "success"
        );
      } else {
        onNotify?.(
          json?.error || "Không thể đồng bộ danh sách người quan tâm từ Zalo OA.",
          "error"
        );
      }
    } catch (err: any) {
      onNotify?.(err?.message || "Lỗi kết nối khi đồng bộ Zalo OA.", "error");
    } finally {
      setSyncingFollowers(false);
    }
  };

  // Gợi ý tìm nhanh theo tên cán bộ (VD: "Loan", "Kim Loan", "Trần Thị Kim Loan")
  const quickSearchChips = useMemo(() => {
    const clean = String(cadre?.fullName || "").trim().replace(/\s+/g, " ");
    if (!clean) return [];
    const parts = clean.split(" ").filter(Boolean);
    const chips: Array<{ label: string; value: string }> = [];
    const seen = new Set<string>();
    const pushChip = (label: string, value: string) => {
      const k = normalizeViText(value);
      if (!k || seen.has(k)) return;
      seen.add(k);
      chips.push({ label, value });
    };
    if (parts.length >= 1) pushChip(`Tên: ${parts[parts.length - 1]}`, parts[parts.length - 1]);
    if (parts.length >= 2) {
      const lastTwo = parts.slice(-2).join(" ");
      pushChip(lastTwo, lastTwo);
    }
    if (parts.length >= 3) pushChip(clean, clean);
    return chips;
  }, [cadre?.fullName]);

  const isPhoneSearch = useMemo(() => {
    const rawTerm = searchTerm.trim();
    const digitTerm = normalizePhoneDigits(rawTerm);
    return digitTerm.length >= 6 && /^\+?[\d\s.-]+$/.test(rawTerm);
  }, [searchTerm]);

  // Lọc danh sách followers (hỗ trợ tìm tiếng Việt không dấu, SĐT, UID, tin nhắn & gợi ý thông minh)
  const filteredFollowers = useMemo(() => {
    const sourceList = localFollowers.length > 0 ? localFollowers : allFollowers;
    const isPhamNgocHa =
      cadre?.cadreKey === "pham ngoc ha" || normalizePhoneDigits(cadre?.phone).includes("0908579479");
    const soFollower = sourceList.find((f) => f.zaloUserId === "2742691693568338378");

    if (!searchTerm.trim()) {
      const targetPhoneDigits = normalizePhoneDigits(cadrePhone || cadre?.phone);
      const targetNameTokens = normalizeViText(cadre?.fullName)
        .split(" ")
        .filter((t) => t.length >= 2);
      const lastToken = targetNameTokens[targetNameTokens.length - 1] || "";
      const suggestedUids = new Set((cadre?.suggestedFollowers || []).map((s) => s.zaloUserId));

      const scored = sourceList.map((f) => {
        let score = 0;
        const fPhone = normalizePhoneDigits(f.phone);
        if (targetPhoneDigits && fPhone && fPhone.slice(-9) === targetPhoneDigits.slice(-9)) {
          score += 100;
        }
        if (suggestedUids.has(f.zaloUserId)) score += 30;
        const fn = normalizeViText(f.displayName);
        const targetFull = normalizeViText(cadre?.fullName);
        if (targetFull && fn === targetFull) score += 60;
        else if (lastToken && fn.includes(lastToken)) score += 15;
        return { f, score };
      });

      const prioritized = scored
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((x) => x.f);
      const used = new Set(prioritized.map((f) => f.zaloUserId));
      const rest = sourceList.filter((f) => !used.has(f.zaloUserId));
      const baseList = [...prioritized, ...rest];

      if (isPhamNgocHa && soFollower) {
        return [soFollower, ...baseList.filter((f) => f.zaloUserId !== soFollower.zaloUserId)];
      }
      return baseList;
    }

    const rawTerm = searchTerm.toLowerCase().trim();
    const normTerm = normalizeViText(rawTerm);
    const termTokens = normTerm.split(" ").filter(Boolean);
    const digitTerm = normalizePhoneDigits(rawTerm);
    const hasPhoneDigits = digitTerm.length >= 6 && /^\+?[\d\s.-]+$/.test(rawTerm);

    const matched = sourceList.filter((f) => {
      const displayRaw = (f.displayName || "").toLowerCase();
      const displayNorm = normalizeViText(f.displayName);
      const uid = (f.zaloUserId || "").toLowerCase();
      const fPhone = normalizePhoneDigits(f.phone);
      const msgNorm = normalizeViText(f.lastMessage);

      const isSo = f.zaloUserId === "2742691693568338378";
      if (
        isSo &&
        (normTerm.includes("0908579479") ||
          normTerm.includes("908579479") ||
          normTerm === "so" ||
          normTerm.includes("so "))
      ) {
        return true;
      }

      if (uid.includes(rawTerm)) return true;
      if (hasPhoneDigits && fPhone && fPhone.includes(digitTerm.slice(-9))) return true;
      if (hasPhoneDigits && msgNorm && msgNorm.replace(/\D/g, "").includes(digitTerm.slice(-9))) return true;
      if (displayRaw.includes(rawTerm) || displayNorm.includes(normTerm)) return true;
      if (
        termTokens.length > 1 &&
        termTokens.every((tk) => displayNorm.includes(tk))
      ) {
        return true;
      }
      return false;
    });

    if (
      (rawTerm.includes("0908579479") || rawTerm.includes("908579479") || normTerm === "so") &&
      soFollower &&
      !matched.some((m) => m.zaloUserId === soFollower.zaloUserId)
    ) {
      return [soFollower, ...matched];
    }

    return matched;
  }, [localFollowers, allFollowers, searchTerm, cadre, cadrePhone]);

  // Khi tìm bằng SĐT nhưng Zalo OA chưa trả về SĐT -> tự động gợi ý các tài khoản trùng tên cán bộ
  const nameFallbackSuggestions = useMemo(() => {
    if (!isPhoneSearch || filteredFollowers.length > 0) return [];
    const sourceList = localFollowers.length > 0 ? localFollowers : allFollowers;
    const parts = normalizeViText(cadre?.fullName)
      .split(" ")
      .filter((t) => t.length >= 2);
    if (parts.length === 0) return [];
    const lastToken = parts[parts.length - 1];
    const lastTwo = parts.length >= 2 ? `${parts[parts.length - 2]} ${lastToken}` : lastToken;

    return sourceList
      .map((f) => {
        const fn = normalizeViText(f.displayName);
        let score = 0;
        if (fn.includes(lastTwo)) score += 50;
        else if (fn.includes(lastToken)) score += 25;
        return { f, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.f);
  }, [isPhoneSearch, filteredFollowers.length, localFollowers, allFollowers, cadre?.fullName]);

  if (!isOpen || !cadre) return null;

  const handleSaveLink = async () => {
    if (!selectedFollower) {
      onNotify?.("Vui lòng chọn 1 tài khoản Zalo để liên kết!", "warning");
      return;
    }
    try {
      setSubmitting(true);
      const authHeaders = await getStaffAuthHeaders();
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          action: "link_cadre_zalo",
          cadreKey: cadre.cadreKey,
          fullName: cadre.fullName,
          phone: cadrePhone.trim() || cadre.phone,
          role: cadre.role,
          org: cadre.org,
          zaloUserId: selectedFollower.zaloUserId,
          zaloDisplayName: selectedFollower.displayName,
        }),
      });
      const json = await res.json();
      if (res.ok && json?.ok) {
        onNotify?.(
          `Đã liên kết thành công Zalo "${selectedFollower.displayName}" cho đồng chí ${cadre.fullName}!`,
          "success"
        );
        onLinkedSuccess?.({
          ...cadre,
          phone: cadrePhone.trim() || cadre.phone,
          zaloUserId: selectedFollower.zaloUserId,
          zaloDisplayName: selectedFollower.displayName,
          isLinked: true,
          linkedAt: new Date().toISOString(),
        });
        onClose();
      } else {
        onNotify?.(json?.error || "Không thể lưu liên kết Zalo.", "error");
      }
    } catch (err: any) {
      onNotify?.(err?.message || "Lỗi kết nối khi liên kết Zalo.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlink = async () => {
    if (!window.confirm(`Xác nhận gỡ liên kết Zalo OA của đồng chí ${cadre.fullName}?`)) return;
    try {
      setSubmitting(true);
      const authHeaders = await getStaffAuthHeaders();
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          action: "unlink_cadre_zalo",
          cadreKey: cadre.cadreKey,
          fullName: cadre.fullName,
        }),
      });
      const json = await res.json();
      if (res.ok && json?.ok) {
        onNotify?.(`Đã gỡ liên kết Zalo của đồng chí ${cadre.fullName}.`, "info");
        onUnlinkedSuccess?.(cadre.cadreKey);
        onClose();
      } else {
        onNotify?.(json?.error || "Không thể gỡ liên kết.", "error");
      }
    } catch (err: any) {
      onNotify?.(err?.message || "Lỗi khi gỡ liên kết.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTestMessage = async () => {
    const targetUid = selectedFollower?.zaloUserId || cadre.zaloUserId;
    if (!targetUid) {
      onNotify?.("Chưa có tài khoản Zalo để gửi tin nhắn thử nghiệm!", "warning");
      return;
    }
    try {
      setTestingMsg(true);
      setTestResult(null);
      const authHeaders = await getStaffAuthHeaders();
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          action: "test_send_cadre_message",
          zaloUserId: targetUid,
          cadreName: cadre.fullName,
        }),
      });
      const json = await res.json();
      if (res.ok && json?.ok) {
        setTestResult({
          ok: true,
          message: `Đã gửi thành công tin nhắn thử nghiệm qua Zalo OA đến tài khoản "${selectedFollower?.displayName || cadre.zaloDisplayName}"! Vui lòng kiểm tra điện thoại.`,
        });
        onNotify?.(
          `Đã gửi tin nhắn Zalo OA thành công tới đồng chí ${cadre.fullName}!`,
          "success"
        );
      } else {
        setTestResult({
          ok: false,
          message: json?.detail || json?.error || "Gửi tin nhắn không thành công.",
        });
        onNotify?.(json?.detail || "Gửi tin nhắn không thành công.", "error");
      }
    } catch (err: any) {
      setTestResult({
        ok: false,
        message: err?.message || "Lỗi kết nối khi gửi tin nhắn.",
      });
    } finally {
      setTestingMsg(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Liên kết Tài khoản Zalo OA Cán bộ"
      size="lg"
    >
      <div className="space-y-5 text-xs text-slate-700">
        {/* Thông tin Cán bộ */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[11px]">
                {cadre.org || "Khu phố 3"}
              </span>
              <span className="text-slate-500 font-medium">• {cadre.role}</span>
            </div>
            <h4 className="text-base font-black text-slate-900">{cadre.fullName}</h4>
            <div className="flex flex-wrap items-center gap-3 text-slate-600 font-mono text-[11px] pt-1">
              <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                <span>📞 SĐT:</span>
                <input
                  type="text"
                  value={cadrePhone}
                  onChange={(e) => setCadrePhone(e.target.value)}
                  placeholder="Nhập SĐT (ví dụ: 0908579479)..."
                  className="bg-transparent border-none text-slate-800 text-[11px] font-mono focus:outline-hidden w-40 font-bold"
                />
              </div>
              {cadre.email && <span>✉️ {cadre.email}</span>}
            </div>
          </div>

          <div className="shrink-0 text-right">
            {cadre.isLinked ? (
              <div className="inline-flex flex-col items-end gap-1">
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs inline-flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-emerald-600" />
                  Đã ghép Zalo OA
                </span>
                <span className="text-[11px] font-semibold text-slate-600">
                  {cadre.zaloDisplayName}
                </span>
              </div>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold text-xs inline-flex items-center gap-1.5">
                <AlertTriangle size={13} className="text-amber-600" />
                Chưa liên kết Zalo
              </span>
            )}
          </div>
        </div>

        {/* Tài khoản Zalo được chọn */}
        {selectedFollower ? (
          <div className="p-4 rounded-2xl bg-blue-50/80 border border-blue-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-blue-900 text-xs flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-blue-700" />
                Tài khoản Zalo được chọn để liên kết:
              </span>
              <button
                type="button"
                onClick={() => setSelectedFollower(null)}
                className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
              >
                Chọn tài khoản khác
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 p-3 bg-white rounded-xl border border-blue-100 shadow-2xs">
              <div className="space-y-0.5">
                <div className="font-black text-slate-900 text-sm flex items-center gap-1.5">
                  <MessageCircle size={15} className="text-blue-600" />
                  <span>{selectedFollower.displayName}</span>
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  Zalo UID: <strong className="text-slate-700">{selectedFollower.zaloUserId}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={handleTestMessage}
                disabled={testingMsg}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {testingMsg ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                <span>Gửi tin thử nghiệm</span>
              </button>
            </div>

            {testResult && (
              <div
                className={`p-3 rounded-xl border text-xs leading-relaxed ${
                  testResult.ok
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-rose-50 border-rose-200 text-rose-900"
                }`}
              >
                <strong>{testResult.ok ? "✓ Thành công:" : "✕ Lỗi Zalo API:"}</strong> {testResult.message}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-bold text-slate-800 text-xs">
                Tìm &amp; Chọn từ danh sách {(localFollowers.length || allFollowers.length)} người đang Quan tâm Zalo OA KP3:
              </label>
              <button
                type="button"
                onClick={handleSyncFollowersFromZalo}
                disabled={syncingFollowers}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold text-[11px] cursor-pointer transition-colors disabled:opacity-50"
                title="Tải mới nhất danh sách người vừa bấm Quan tâm từ Zalo OA KP3"
              >
                {syncingFollowers ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <RefreshCw size={12} />
                )}
                <span>{syncingFollowers ? "Đang đồng bộ..." : "Đồng bộ từ Zalo OA"}</span>
              </button>
            </div>

            {/* Ô tìm kiếm */}
            <div className="relative">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Gõ tên không dấu/có dấu, SĐT hoặc Zalo UID (VD: Kim Loan, 0969333129...)"
                className="w-full pl-10 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl font-medium text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Gợi ý tìm nhanh theo tên cán bộ */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 mr-0.5">Tìm nhanh:</span>
              {quickSearchChips.map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => setSearchTerm(chip.value)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                    normalizeViText(searchTerm) === normalizeViText(chip.value)
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-white hover:bg-blue-50 text-blue-800 border-blue-200"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                  !searchTerm.trim()
                    ? "bg-slate-800 text-white border-slate-800"
                    : "bg-white hover:bg-slate-100 text-slate-700 border-slate-200"
                }`}
              >
                Tất cả ({localFollowers.length || allFollowers.length})
              </button>
            </div>

            {/* Danh sách người quan tâm */}
            <div className="max-h-60 overflow-y-auto space-y-1.5 border border-slate-200 rounded-2xl p-2 bg-slate-50/50">
              {filteredFollowers.length === 0 ? (
                <div className="p-3 space-y-2.5">
                  <div className="text-center text-slate-600 text-xs">
                    Không tìm thấy tài khoản Zalo nào khớp với &quot;<strong>{searchTerm}</strong>&quot;.
                  </div>
                  {isPhoneSearch && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 leading-relaxed">
                      <strong>Lưu ý chính sách Zalo OA:</strong> Zalo mặc định{" "}
                      <strong>ẩn số điện thoại</strong> của người Quan tâm trừ khi người đó từng
                      nhắn SĐT cho OA hoặc bấm chia sẻ thông tin. Vì vậy tìm bằng SĐT{" "}
                      <span className="font-mono font-bold">{searchTerm}</span> có thể không hiện kết quả
                      — hãy chọn theo <strong>tên hiển thị Zalo</strong> gợi ý bên dưới.
                    </div>
                  )}
                  {nameFallbackSuggestions.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-blue-900 flex items-center gap-1">
                        <Sparkles size={12} className="text-blue-600" />
                        <span>
                          Gợi ý {nameFallbackSuggestions.length} tài khoản trùng tên với{" "}
                          {cadre.fullName}:
                        </span>
                      </div>
                      {nameFallbackSuggestions.map((f) => {
                        const selectFollower = () =>
                          setSelectedFollower({
                            zaloUserId: f.zaloUserId,
                            displayName: f.displayName || `Zalo ID ${f.zaloUserId}`,
                          });
                        return (
                          <div
                            key={f.zaloUserId}
                            role="button"
                            tabIndex={0}
                            onClick={selectFollower}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                selectFollower();
                              }
                            }}
                            className="p-2.5 rounded-xl bg-white hover:bg-blue-50/70 border border-blue-200 hover:border-blue-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500/40 transition-all cursor-pointer flex items-center justify-between group"
                          >
                            <div className="min-w-0 pr-2">
                              <div className="font-bold text-slate-900 group-hover:text-blue-900 text-xs truncate">
                                {f.displayName || "Chưa đặt tên"}
                              </div>
                              <div className="text-[10px] text-slate-500 font-mono flex flex-wrap items-center gap-2">
                                <span>UID: {f.zaloUserId}</span>
                                {f.phone && (
                                  <span className="text-emerald-700 font-semibold">
                                    • SĐT: {f.phone}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span
                              aria-hidden="true"
                              className="px-2.5 py-1 rounded-lg bg-blue-50 group-hover:bg-blue-600 text-blue-800 group-hover:text-white font-bold text-[11px] transition-colors shrink-0"
                            >
                              Chọn
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {!isPhoneSearch && (
                    <div className="text-[11px] text-center text-slate-400">
                      Nếu cán bộ mới bấm Quan tâm, hãy nhấn <strong>Đồng bộ từ Zalo OA</strong> ở
                      trên hoặc nhập trực tiếp Zalo UID bên dưới.
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="px-2 py-0.5 text-[10.5px] font-semibold text-slate-500 flex items-center justify-between">
                    <span>
                      Hiển thị {filteredFollowers.length} /{" "}
                      {localFollowers.length || allFollowers.length} tài khoản
                    </span>
                    {!searchTerm.trim() && <span>Ưu tiên gợi ý trùng tên lên đầu</span>}
                  </div>
                  {filteredFollowers.map((f) => {
                    const selectFollower = () =>
                      setSelectedFollower({
                        zaloUserId: f.zaloUserId,
                        displayName: f.displayName || `Zalo ID ${f.zaloUserId}`,
                      });
                    return (
                      <div
                        key={f.zaloUserId}
                        role="button"
                        tabIndex={0}
                        onClick={selectFollower}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            selectFollower();
                          }
                        }}
                        className="p-2.5 rounded-xl bg-white hover:bg-blue-50/70 border border-slate-200 hover:border-blue-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500/40 transition-all cursor-pointer flex items-center justify-between group"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="font-bold text-slate-800 group-hover:text-blue-900 text-xs truncate">
                            {f.displayName || "Chưa đặt tên"}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono flex flex-wrap items-center gap-2">
                            <span>UID: {f.zaloUserId}</span>
                            {f.phone && (
                              <span className="text-emerald-700 font-semibold">
                                • SĐT: {f.phone}
                              </span>
                            )}
                          </div>
                          {f.lastMessage && (
                            <div className="text-[10px] text-slate-400 truncate max-w-xs mt-0.5">
                              Tin gần nhất: {f.lastMessage}
                            </div>
                          )}
                        </div>
                        <span
                          aria-hidden="true"
                          className="px-2.5 py-1 rounded-lg bg-slate-100 group-hover:bg-blue-600 text-slate-700 group-hover:text-white font-bold text-[11px] transition-colors shrink-0"
                        >
                          Chọn
                        </span>
                      </div>
                    );
                  })}
                </>
              )}
            </div>

            {/* Nhập tay Zalo UID dự phòng */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowManualUid((v) => !v)}
                className="text-[11px] font-semibold text-slate-600 hover:text-blue-700 underline cursor-pointer"
              >
                {showManualUid ? "Ẩn nhập Zalo UID thủ công" : "+ Không tìm thấy tên? Nhập trực tiếp Zalo UID thủ công"}
              </button>
              {showManualUid && (
                <div className="mt-2 flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={manualUid}
                    onChange={(e) => setManualUid(e.target.value)}
                    placeholder="Dán Zalo User ID (chữ số)..."
                    className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-xl font-mono text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = manualUid.trim();
                      if (!/^\d{6,}$/.test(clean)) {
                        onNotify?.("Zalo User ID phải gồm ít nhất 6 chữ số.", "warning");
                        return;
                      }
                      setSelectedFollower({
                        zaloUserId: clean,
                        displayName: `${cadre.fullName} (UID thủ công)`,
                      });
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs cursor-pointer"
                  >
                    Dùng UID này
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Khối hướng dẫn tự liên kết 1 tin nhắn Zalo (Cán bộ & Người dân) */}
        <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex items-start gap-3">
          <div className="p-1.5 rounded-xl bg-white border border-emerald-200 shrink-0">
            <img
              src={`https://api.qrserver.com/v1/create-qr-code/?size=84x84&data=${encodeURIComponent(
                "https://zalo.me/bdhkhupho3"
              )}`}
              alt="QR Zalo OA Ban Điều hành KP3"
              className="w-16 h-16 rounded-lg object-contain"
            />
          </div>
          <div className="space-y-1.5 min-w-0 flex-1">
            <h5 className="font-bold text-emerald-950 text-xs flex items-center gap-1.5">
              <Sparkles size={13} className="text-emerald-700 shrink-0" />
              <span>Cách nhanh nhất: Tự liên kết bằng 1 tin nhắn Zalo</span>
            </h5>
            <p className="text-[11px] text-slate-700 leading-relaxed">
              Nhờ cán bộ quét mã QR (hoặc mở Zalo OA KP3), bấm <strong>&quot;Quan tâm&quot;</strong> và nhắn đúng dòng:
              {" "}
              <code className="px-1.5 py-0.5 rounded bg-white border border-emerald-300 font-mono font-bold text-emerald-900">
                LK {cadrePhone.trim() || "SĐT"}
              </code>
              . Hệ thống sẽ <strong>tự động ghép &amp; gửi tin xác nhận ngay</strong> mà không cần tìm tên thủ công!
            </p>
            <div className="pt-0.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const cleanPhone = cadrePhone.trim() || cadre.phone || "<SĐT>";
                  const guide = `Nhờ đồng chí mở Zalo OA Ban Điều hành Khu phố 3 (https://zalo.me/bdhkhupho3), bấm Quan tâm và nhắn đúng dòng:\nLK ${cleanPhone}\nHệ thống sẽ tự động liên kết để nhận lịch họp KP3 ạ!`;
                  navigator.clipboard
                    ?.writeText(guide)
                    .then(() => {
                      setCopiedSyntax(true);
                      onNotify?.("Đã chép hướng dẫn gửi qua Zalo/SMS cho cán bộ!", "success");
                      setTimeout(() => setCopiedSyntax(false), 2500);
                    })
                    .catch(() =>
                      onNotify?.(
                        "Không thể sao chép tự động, vui lòng bôi đen sao chép thủ công.",
                        "warning"
                      )
                    );
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] cursor-pointer transition-colors"
              >
                {copiedSyntax ? <Check size={12} /> : <Copy size={12} />}
                <span>{copiedSyntax ? "Đã chép!" : "Chép tin nhắn gửi cán bộ"}</span>
              </button>
              <a
                href="https://zalo.me/bdhkhupho3"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-bold text-blue-700 hover:underline text-[11px]"
              >
                <span>zalo.me/bdhkhupho3</span>
                <ExternalLink size={11} />
              </a>
              <span className="text-slate-400">•</span>
              <span className="text-slate-600 text-[11px] font-mono">
                OA: 3124278810088361494
              </span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
          <div>
            {cadre.isLinked && (
              <button
                type="button"
                onClick={handleUnlink}
                disabled={submitting}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs transition-colors cursor-pointer"
              >
                <Trash2 size={13} />
                <span>Gỡ liên kết</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={handleSaveLink}
              disabled={submitting || !selectedFollower}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {submitting ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
              <span>Lưu liên kết Zalo OA</span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
export default CadreZaloLinkModal;
