import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  FileCheck,
  FileText,
  ImageIcon,
  Loader2,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  UploadCloud,
  User,
  UserPlus,
  Users,
} from "lucide-react";
import { Association, AssociationMember, Resident } from "../types";
import { PageHeader } from "../components/common/PageHeader";
import { LoadingFade } from "../components/common/LoadingFade";
import { InlineNotice } from "../components/ui/ConfirmModal";
import { ReportSelect } from "../components/ui";
import {
  assignMemberRoleInAssociation,
  getAssociationRolePresets,
  syncMemberContactAcrossAssociations,
} from "../utils/leadershipSync";
import {
  DecisionAppointeeOcr,
  DecisionDocumentOcrResult,
  extractDecisionDocumentViaOcr,
} from "../utils/decisionDocumentOcr";
import { uploadFileToStorageBucket } from "../utils/imageUpload";
import {
  ROUTES,
  getPartyMemberDetailPath,
  navigate,
} from "../routes";

export const COMMON_MEMBER_ROLES = [
  "Chi hội trưởng",
  "Chi hội phó",
  "Ủy viên Ban Chấp Hành",
  "Tổ trưởng",
  "Tổ phó",
  "Hội viên nòng cốt",
  "Hội viên",
  "Thư ký",
  "Cán bộ kiêm nhiệm",
  "Cố vấn phong trào",
];

export interface BatchMemberDraft {
  draftId: string;
  fullName: string;
  cccd: string;
  role: string;
  customRole: string;
  phone: string;
  birthDate: string;
  joinDate: string;
  email?: string;
  workplace?: string;
  address?: string;
  zaloUserId?: string;
  notes?: string;
  avatar?: string;
}

/**
 * Áp dụng nguyên tử (atomic) danh sách nhiều hội viên mới vào một Chi hội,
 * đồng bộ chức danh & thông tin liên hệ một lần duy nhất để tránh ghi đè dữ liệu (stale closure).
 */
export function applyMembersBatchToAssociations(
  associations: Association[],
  assocId: string,
  newMembers: AssociationMember[]
): Association[] {
  if (!assocId || newMembers.length === 0) return associations;

  let next = associations.map((assoc) => {
    if (assoc.id !== assocId) return assoc;
    const updatedMembers = [...(assoc.members || [])];
    for (const member of newMembers) {
      const idx = updatedMembers.findIndex((m) => m.cccd === member.cccd);
      if (idx >= 0) {
        updatedMembers[idx] = { ...updatedMembers[idx], ...member };
      } else {
        updatedMembers.push(member);
      }
    }
    return {
      ...assoc,
      members: updatedMembers,
    };
  });

  for (const member of newMembers) {
    next = assignMemberRoleInAssociation(next, assocId, member.cccd, member.role, {
      decisionNumber: member.decisionNumber,
      decisionDate: member.decisionDate,
    });
    next = syncMemberContactAcrossAssociations(next, member, {
      allowEmptyPhone: false,
    });
  }

  return next;
}

function createDraftId(prefix = "draft"): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface PartyMemberFormPageProps {
  mode: "create" | "edit";
  cccd?: string;
  assocId?: string;
  associations: Association[];
  residents?: Resident[];
  isDataLoading?: boolean;
  basePath?: string;
  onAddMember?: (assocId: string, newMember: AssociationMember) => void;
  onAddMembersBatch?: (assocId: string, newMembers: AssociationMember[]) => void;
  onUpdateMember?: (assocId: string, updatedMember: AssociationMember) => void;
  onUpdateAssociations?: (next: Association[]) => void;
  onCancel?: () => void;
  onSaved?: (savedMember: AssociationMember, assoc: Association, mode: "create" | "edit") => void;
  onSavedBatch?: (savedMembers: AssociationMember[], assoc: Association) => void;
}

export default function PartyMemberFormPage({
  mode,
  cccd,
  assocId,
  associations,
  residents = [],
  isDataLoading = false,
  basePath = ROUTES.DASHBOARD_PARTY,
  onAddMember,
  onAddMembersBatch,
  onUpdateMember,
  onUpdateAssociations,
  onCancel,
  onSaved,
  onSavedBatch,
}: PartyMemberFormPageProps) {
  const normalizedCccd = useMemo(() => {
    return cccd ? decodeURIComponent(cccd).trim() : "";
  }, [cccd]);

  const normalizedAssocId = useMemo(() => {
    return assocId ? decodeURIComponent(assocId).trim() : "";
  }, [assocId]);

  const initialAssoc = useMemo(() => {
    if (normalizedAssocId) {
      const match = associations.find(
        (a) =>
          a.id === normalizedAssocId ||
          a.id.toLowerCase() === normalizedAssocId.toLowerCase()
      );
      if (match) return match;
    }
    if (normalizedCccd) {
      const match = associations.find((a) =>
        a.members?.some((m) => m.cccd === normalizedCccd)
      );
      if (match) return match;
    }
    return associations[0] || null;
  }, [associations, normalizedAssocId, normalizedCccd]);

  const [selectedAssocId, setSelectedAssocId] = useState<string>(
    initialAssoc?.id || associations[0]?.id || ""
  );

  // Create sub-mode: "single" (Thêm lẻ) | "batch" (Thêm nhiều hội viên cùng lúc)
  const [createMode, setCreateMode] = useState<"single" | "batch">("single");

  const currentAssociation = useMemo(() => {
    return (
      associations.find((a) => a.id === selectedAssocId) ||
      associations[0] ||
      null
    );
  }, [associations, selectedAssocId]);

  const existingCccdSet = useMemo(() => {
    return new Set(
      (currentAssociation?.members || [])
        .map((m) => String(m.cccd || "").trim())
        .filter(Boolean)
    );
  }, [currentAssociation]);

  // Locate existing member when in edit mode
  const existingMember = useMemo(() => {
    if (mode !== "edit" || !normalizedCccd) return null;
    if (currentAssociation) {
      const m = currentAssociation.members?.find((x) => x.cccd === normalizedCccd);
      if (m) return m;
    }
    for (const a of associations) {
      const m = a.members?.find((x) => x.cccd === normalizedCccd);
      if (m) return m;
    }
    return null;
  }, [mode, normalizedCccd, currentAssociation, associations]);

  // Single-member form states
  const [memberFullName, setMemberFullName] = useState("");
  const [memberCccd, setMemberCccd] = useState("");
  const [memberRole, setMemberRole] = useState("Hội viên");
  const [customRoleInput, setCustomRoleInput] = useState("");
  const [memberPhone, setMemberPhone] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberPosition, setMemberPosition] = useState("");
  const [memberWorkplace, setMemberWorkplace] = useState("");
  const [memberAddress, setMemberAddress] = useState("");
  const [memberZaloUserId, setMemberZaloUserId] = useState("");
  const [memberNotes, setMemberNotes] = useState("");
  const [memberBirthDate, setMemberBirthDate] = useState("");
  const [memberJoinDate, setMemberJoinDate] = useState("");
  const [memberDecisionNumber, setMemberDecisionNumber] = useState("");
  const [memberDecisionDate, setMemberDecisionDate] = useState("");
  const [memberAvatar, setMemberAvatar] = useState("");
  const [decisionFile, setDecisionFile] = useState<AssociationMember["decisionFile"] | null>(null);
  const [isScanningOcr, setIsScanningOcr] = useState(false);
  const [ocrResult, setOcrResult] = useState<DecisionDocumentOcrResult | null>(null);
  const ocrAppliedRef = useRef(false);

  // Batch-member states
  const [batchDrafts, setBatchDrafts] = useState<BatchMemberDraft[]>([]);
  const [batchDefaultRole, setBatchDefaultRole] = useState("Hội viên");
  const [batchDefaultJoinDate, setBatchDefaultJoinDate] = useState(() =>
    new Date().toLocaleDateString("vi-VN")
  );
  const [batchRowErrors, setBatchRowErrors] = useState<Record<string, string>>({});

  // Resident search filter for create mode
  const [residentSearchQuery, setResidentSearchQuery] = useState("");
  const [showResidentSuggestions, setShowResidentSuggestions] = useState(false);

  // Notice & Errors
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const availableRoleOptions = useMemo(() => {
    const presetRoles = currentAssociation
      ? getAssociationRolePresets(currentAssociation).allSuggestedRoles
      : [];
    const seen = new Set<string>();
    const combined: string[] = [];
    for (const r of [...presetRoles, ...COMMON_MEMBER_ROLES]) {
      if (!seen.has(r)) {
        seen.add(r);
        combined.push(r);
      }
    }
    return combined;
  }, [currentAssociation]);

  useEffect(() => {
    if (ocrAppliedRef.current) {
      ocrAppliedRef.current = false;
      return;
    }
    if (mode === "edit" && existingMember) {
      setMemberFullName(existingMember.fullName || "");
      setMemberCccd(existingMember.cccd || "");
      if (availableRoleOptions.includes(existingMember.role)) {
        setMemberRole(existingMember.role);
        setCustomRoleInput("");
      } else {
        setMemberRole("custom");
        setCustomRoleInput(existingMember.role || "");
      }
      setMemberPhone(existingMember.phone === "N/A" ? "" : existingMember.phone || "");
      setMemberEmail(existingMember.email || "");
      setMemberPosition(existingMember.position || "");
      setMemberWorkplace(existingMember.workplace || "");
      setMemberAddress(existingMember.address || "");
      setMemberZaloUserId(existingMember.zaloUserId || "");
      setMemberNotes(existingMember.notes || "");
      setMemberBirthDate(existingMember.birthDate || "");
      setMemberJoinDate(existingMember.joinDate || "");
      setMemberDecisionNumber(existingMember.decisionNumber || "");
      setMemberDecisionDate(existingMember.decisionDate || "");
      setMemberAvatar(existingMember.avatar || "");
      setDecisionFile(existingMember.decisionFile || null);
    } else if (mode === "create") {
      const defMemberRole = currentAssociation
        ? getAssociationRolePresets(currentAssociation).memberRoles[0] || "Hội viên"
        : "Hội viên";
      setMemberFullName("");
      setMemberCccd("");
      setMemberRole(defMemberRole);
      setBatchDefaultRole(defMemberRole);
      setCustomRoleInput("");
      setMemberPhone("");
      setMemberEmail("");
      setMemberPosition("");
      setMemberWorkplace("");
      setMemberAddress("");
      setMemberZaloUserId("");
      setMemberNotes("");
      setMemberBirthDate("");
      setMemberJoinDate(new Date().toLocaleDateString("vi-VN"));
      setMemberDecisionNumber("");
      setMemberDecisionDate("");
      setMemberAvatar("");
      setDecisionFile(null);
    }
  }, [mode, existingMember, availableRoleOptions, currentAssociation]);

  // Filtered residents for quick picking in create mode
  const filteredResidents = useMemo(() => {
    if (!residentSearchQuery.trim()) return [];
    const q = residentSearchQuery.toLowerCase();
    return residents
      .filter(
        (r) =>
          r.fullName.toLowerCase().includes(q) ||
          r.cccd.toLowerCase().includes(q) ||
          (r.phone && r.phone.includes(q))
      )
      .slice(0, createMode === "batch" ? 12 : 8);
  }, [residents, residentSearchQuery, createMode]);

  const batchCccdCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of batchDrafts) {
      const key = d.cccd.trim();
      if (!key) continue;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }, [batchDrafts]);

  const batchSelectedCccdSet = useMemo(() => {
    return new Set(batchDrafts.map((d) => d.cccd.trim()).filter(Boolean));
  }, [batchDrafts]);

  const handleSelectResidentSingle = (res: Resident) => {
    setMemberFullName(res.fullName);
    setMemberCccd(res.cccd);
    setMemberPhone(res.phone === "N/A" ? "" : res.phone || "");
    setMemberEmail(res.email || "");
    setMemberWorkplace(res.workplace || "");
    setMemberAddress(res.address || "");
    setMemberZaloUserId(res.zaloUserId || "");
    setMemberNotes(res.notes || "");
    setMemberBirthDate(res.birthDate === "Chưa cập nhật" ? "" : res.birthDate || "");
    if (res.avatar) setMemberAvatar(res.avatar);
    setShowResidentSuggestions(false);
    setResidentSearchQuery("");
  };

  const handleToggleResidentInBatch = (res: Resident) => {
    const key = res.cccd.trim();
    const alreadyIdx = batchDrafts.findIndex((d) => d.cccd.trim() === key);
    if (alreadyIdx >= 0) {
      setBatchDrafts((prev) => prev.filter((_, i) => i !== alreadyIdx));
      return;
    }
    const newDraft: BatchMemberDraft = {
      draftId: createDraftId("res"),
      fullName: res.fullName,
      cccd: key,
      role: batchDefaultRole,
      customRole: "",
      phone: res.phone === "N/A" ? "" : res.phone || "",
      birthDate: res.birthDate === "Chưa cập nhật" ? "" : res.birthDate || "",
      joinDate: batchDefaultJoinDate || new Date().toLocaleDateString("vi-VN"),
      email: res.email || undefined,
      workplace: res.workplace || undefined,
      address: res.address || undefined,
      zaloUserId: res.zaloUserId || undefined,
      notes: res.notes || undefined,
      avatar: res.avatar || undefined,
    };
    setBatchDrafts((prev) => [...prev, newDraft]);
    setBatchRowErrors((prev) => ({ ...prev, _general: "" }));
  };

  const handleAddEmptyBatchRow = () => {
    setBatchDrafts((prev) => [
      ...prev,
      {
        draftId: createDraftId("row"),
        fullName: "",
        cccd: "",
        role: batchDefaultRole,
        customRole: "",
        phone: "",
        birthDate: "",
        joinDate: batchDefaultJoinDate || new Date().toLocaleDateString("vi-VN"),
      },
    ]);
    setBatchRowErrors((prev) => ({ ...prev, _general: "" }));
  };

  const handleUpdateBatchDraft = (
    draftId: string,
    patch: Partial<BatchMemberDraft>
  ) => {
    setBatchDrafts((prev) =>
      prev.map((d) => (d.draftId === draftId ? { ...d, ...patch } : d))
    );
    setBatchRowErrors((prev) => {
      if (!prev[draftId]) return prev;
      const next = { ...prev };
      delete next[draftId];
      return next;
    });
  };

  const handleRemoveBatchDraft = (draftId: string) => {
    setBatchDrafts((prev) => prev.filter((d) => d.draftId !== draftId));
    setBatchRowErrors((prev) => {
      if (!prev[draftId]) return prev;
      const next = { ...prev };
      delete next[draftId];
      return next;
    });
  };

  const handleApplyBatchDefaultsToAll = () => {
    if (batchDrafts.length === 0) return;
    setBatchDrafts((prev) =>
      prev.map((d) => ({
        ...d,
        role: batchDefaultRole,
        customRole: "",
        joinDate: batchDefaultJoinDate || d.joinDate,
      }))
    );
    setNotice({
      type: "success",
      message: `Đã áp dụng chức danh "${batchDefaultRole}" và ngày tham gia "${batchDefaultJoinDate}" cho ${batchDrafts.length} dòng.`,
    });
  };

  const applyAppointeeToForm = (person: DecisionAppointeeOcr) => {
    if (mode === "create") {
      if (person.fullName) setMemberFullName(person.fullName);
      if (person.cccd) setMemberCccd(person.cccd);
      if (person.phone) setMemberPhone(person.phone);
      if (person.birthDate) setMemberBirthDate(person.birthDate);
      if (person.matchedResident?.avatar) setMemberAvatar(person.matchedResident.avatar);
    }
    if (person.role) {
      if (availableRoleOptions.includes(person.role)) {
        setMemberRole(person.role);
        setCustomRoleInput("");
      } else {
        setMemberRole("custom");
        setCustomRoleInput(person.role);
      }
    }
  };

  const handleLoadAllOcrAppointeesToBatch = (appointees: DecisionAppointeeOcr[]) => {
    if (!appointees || appointees.length === 0) return;
    setCreateMode("batch");
    setBatchDrafts((prev) => {
      const existingKeys = new Set(prev.map((d) => d.cccd.trim()).filter(Boolean));
      const additions: BatchMemberDraft[] = [];
      for (const p of appointees) {
        const cccdVal = String(p.cccd || p.matchedResident?.cccd || "").trim();
        if (cccdVal && existingKeys.has(cccdVal)) continue;
        if (cccdVal) existingKeys.add(cccdVal);
        const roleMatch = p.role && availableRoleOptions.includes(p.role);
        additions.push({
          draftId: createDraftId("ocr"),
          fullName: p.fullName || p.matchedResident?.fullName || "",
          cccd: cccdVal,
          role: roleMatch ? p.role! : p.role ? "custom" : batchDefaultRole,
          customRole: roleMatch ? "" : p.role || "",
          phone: p.phone || p.matchedResident?.phone || "",
          birthDate: p.birthDate || p.matchedResident?.birthDate || "",
          joinDate:
            memberDecisionDate ||
            batchDefaultJoinDate ||
            new Date().toLocaleDateString("vi-VN"),
          email: p.matchedResident?.email || undefined,
          workplace: p.matchedResident?.workplace || undefined,
          address: p.matchedResident?.address || undefined,
          zaloUserId: p.matchedResident?.zaloUserId || undefined,
          avatar: p.matchedResident?.avatar || undefined,
        });
      }
      return [...prev, ...additions];
    });
    setNotice({
      type: "success",
      message: `Đã nạp ${appointees.length} nhân sự từ Quyết định vào danh sách bổ nhiệm hàng loạt.`,
    });
  };

  const handleProcessFileUpload = async (file: File) => {
    if (!file) return;
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    const isImage = file.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(file.name);

    if (!isPdf && !isImage) {
      setNotice({ type: "error", message: "Chỉ hỗ trợ tệp định dạng PDF hoặc hình ảnh (PNG, JPG, WebP)!" });
      return;
    }

    const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
    const MAX_INLINE_BASE64_BYTES = 1.5 * 1024 * 1024;
    if (file.size > MAX_UPLOAD_BYTES) {
      setNotice({
        type: "error",
        message: "Dung lượng tệp vượt quá giới hạn 4MB. Vui lòng nén tệp trước khi tải lên!",
      });
      return;
    }

    const sizeStr =
      file.size > 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`;

    setIsScanningOcr(true);
    try {
      const [uploadedUrl, scanned] = await Promise.all([
        uploadFileToStorageBucket(file, "admin-forms", "decisions").catch(() => null),
        extractDecisionDocumentViaOcr(file, associations, residents),
      ]);

      let resolvedUrl = uploadedUrl || "";
      if (!resolvedUrl && file.size <= MAX_INLINE_BASE64_BYTES) {
        resolvedUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => resolve("");
          reader.readAsDataURL(file);
        });
      }

      if (resolvedUrl) {
        setDecisionFile({
          name: file.name,
          type: isPdf ? "pdf" : "image",
          size: sizeStr,
          url: resolvedUrl,
          uploadDate: new Date().toLocaleDateString("vi-VN"),
        });
      } else {
        setNotice({
          type: "error",
          message:
            "Không thể tải tệp lên Cloud và tệp vượt mức lưu tạm trên thiết bị (1.5MB). Vui lòng thử lại khi có mạng!",
        });
      }

      setOcrResult(scanned);

      const filledFields: string[] = [];
      if (scanned.decisionNumber) {
        setMemberDecisionNumber(scanned.decisionNumber);
        filledFields.push(`Số QĐ (${scanned.decisionNumber})`);
      }
      if (scanned.decisionDate) {
        setMemberDecisionDate(scanned.decisionDate);
        if (!memberJoinDate) setMemberJoinDate(scanned.decisionDate);
        setBatchDefaultJoinDate(scanned.decisionDate);
        filledFields.push(`Ngày ký (${scanned.decisionDate})`);
      }
      if (mode === "create" && scanned.matchedAssocId) {
        ocrAppliedRef.current = true;
        setSelectedAssocId(scanned.matchedAssocId);
        filledFields.push("Chi hội mục tiêu");
      }

      if (scanned.appointees.length > 0) {
        if (mode === "create" && (createMode === "batch" || scanned.appointees.length > 1)) {
          filledFields.push(`${scanned.appointees.length} nhân sự trong Quyết định`);
          if (createMode === "batch") {
            handleLoadAllOcrAppointeesToBatch(scanned.appointees);
          } else {
            applyAppointeeToForm(scanned.appointees[0]);
          }
        } else {
          const matchedTarget =
            mode === "edit" && existingMember
              ? scanned.appointees.find(
                  (p) =>
                    (p.cccd && p.cccd === existingMember.cccd) ||
                    p.fullName.toLowerCase() === existingMember.fullName.toLowerCase()
                ) || scanned.appointees[0]
              : scanned.appointees[0];
          applyAppointeeToForm(matchedTarget);
          filledFields.push(`Nhân sự (${matchedTarget.fullName} — ${matchedTarget.role})`);
        }
      }

      setNotice({
        type: "success",
        message:
          filledFields.length > 0
            ? `AI OCR đã đọc "${file.name}" và tự điền: ${filledFields.join(", ")}.`
            : `Đã đính kèm tệp "${file.name}". Vui lòng kiểm tra số hiệu Quyết định bên dưới.`,
      });
    } catch {
      setNotice({
        type: "success",
        message: `Đã đính kèm tệp "${file.name}" (${sizeStr}).`,
      });
    } finally {
      setIsScanningOcr(false);
    }
  };

  const handleAvatarFile = (file: File) => {
    if (!file || !file.type.startsWith("image/")) {
      setNotice({ type: "error", message: "Vui lòng chọn tệp hình ảnh hợp lệ làm avatar!" });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setNotice({
        type: "error",
        message: "Ảnh đại diện vượt quá 2MB. Vui lòng chọn ảnh gọn hơn để tránh đầy bộ nhớ!",
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setMemberAvatar(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const validateSingle = () => {
    const errs: Record<string, string> = {};
    if (!selectedAssocId) {
      errs.assoc = "Vui lòng chọn Chi hội / Tổ chức sinh hoạt.";
    }
    if (!memberFullName.trim()) {
      errs.fullName = "Họ và tên hội viên không được để trống.";
    }
    if (!memberCccd.trim()) {
      errs.cccd = "Số CCCD / Mã định danh không được để trống.";
    } else if (memberCccd.trim().length < 9) {
      errs.cccd = "Số CCCD / CMND phải có ít nhất 9 chữ số.";
    }
    const effectiveRole = memberRole === "custom" ? customRoleInput.trim() : memberRole;
    if (!effectiveRole) {
      errs.role = "Vui lòng chỉ định chức danh / vai trò của hội viên.";
    }
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validateBatch = () => {
    const errs: Record<string, string> = {};
    if (!selectedAssocId) {
      setFormErrors({ assoc: "Vui lòng chọn Chi hội / Tổ chức sinh hoạt." });
      return false;
    }
    setFormErrors({});

    if (batchDrafts.length === 0) {
      errs._general = "Vui lòng chọn cư dân từ CSDL, nạp từ OCR hoặc thêm ít nhất 1 dòng hội viên.";
      setBatchRowErrors(errs);
      return false;
    }

    const seenCccd = new Set<string>();
    for (const d of batchDrafts) {
      const nameVal = d.fullName.trim();
      const cccdVal = d.cccd.trim();
      const roleVal = d.role === "custom" ? d.customRole.trim() : d.role.trim();

      if (!nameVal) {
        errs[d.draftId] = "Họ và tên không được để trống.";
      } else if (!cccdVal || cccdVal.length < 9) {
        errs[d.draftId] = "Số CCCD / CMND phải có ít nhất 9 ký tự.";
      } else if (seenCccd.has(cccdVal)) {
        errs[d.draftId] = `Số CCCD "${cccdVal}" bị trùng trong danh sách.`;
      } else if (!roleVal) {
        errs[d.draftId] = "Vui lòng chọn hoặc nhập chức danh.";
      }
      if (cccdVal) seenCccd.add(cccdVal);
    }

    setBatchRowErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmitBatch = () => {
    if (!validateBatch()) {
      setNotice({
        type: "error",
        message: "Vui lòng kiểm tra lại các dòng hội viên chưa hợp lệ hoặc bị trùng CCCD.",
      });
      return;
    }
    if (!currentAssociation) {
      setNotice({ type: "error", message: "Không tìm thấy Chi hội hợp lệ để lưu." });
      return;
    }

    const baseTs = Date.now();
    const membersPayload: AssociationMember[] = batchDrafts.map((d, idx) => {
      const effectiveRole = d.role === "custom" ? d.customRole.trim() : d.role.trim();
      const existing = (currentAssociation.members || []).find(
        (m) => m.cccd === d.cccd.trim()
      );
      return {
        ...(existing || {}),
        id: existing?.id || `mem-${baseTs}-${idx}`,
        fullName: d.fullName.trim(),
        cccd: d.cccd.trim(),
        role: effectiveRole,
        phone: d.phone.trim(),
        email: d.email?.trim() || existing?.email || undefined,
        workplace: d.workplace?.trim() || existing?.workplace || undefined,
        address: d.address?.trim() || existing?.address || undefined,
        zaloUserId: d.zaloUserId?.trim() || existing?.zaloUserId || undefined,
        isLinkedZalo: Boolean(d.zaloUserId?.trim() || existing?.isLinkedZalo),
        notes: d.notes?.trim() || existing?.notes || undefined,
        birthDate: d.birthDate.trim() || existing?.birthDate || undefined,
        joinDate: d.joinDate.trim() || batchDefaultJoinDate || undefined,
        decisionNumber: memberDecisionNumber.trim() || existing?.decisionNumber || undefined,
        decisionDate: memberDecisionDate.trim() || existing?.decisionDate || undefined,
        avatar: d.avatar || existing?.avatar || undefined,
        decisionFile: decisionFile || existing?.decisionFile || undefined,
      };
    });

    if (onAddMembersBatch) {
      onAddMembersBatch(currentAssociation.id, membersPayload);
    } else if (onUpdateAssociations) {
      const next = applyMembersBatchToAssociations(
        associations,
        currentAssociation.id,
        membersPayload
      );
      onUpdateAssociations(next);
    } else if (onAddMember && membersPayload.length === 1) {
      onAddMember(currentAssociation.id, membersPayload[0]);
    }

    if (onSavedBatch) {
      onSavedBatch(membersPayload, currentAssociation);
    } else if (onSaved && membersPayload.length === 1) {
      onSaved(membersPayload[0], currentAssociation, "create");
    } else {
      navigate(basePath);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "create" && createMode === "batch") {
      handleSubmitBatch();
      return;
    }

    if (!validateSingle()) {
      setNotice({ type: "error", message: "Vui lòng kiểm tra lại các trường dữ liệu bắt buộc." });
      return;
    }

    if (!currentAssociation) {
      setNotice({ type: "error", message: "Không tìm thấy Chi hội hợp lệ để lưu." });
      return;
    }

    const effectiveRole = memberRole === "custom" ? customRoleInput.trim() : memberRole;

    const memberPayload: AssociationMember = {
      ...(existingMember || {}),
      id: existingMember?.id || `mem-${Date.now()}`,
      fullName: memberFullName.trim(),
      cccd: memberCccd.trim(),
      role: effectiveRole,
      phone: memberPhone.trim(),
      email: memberEmail.trim() || undefined,
      position: memberPosition.trim() || undefined,
      workplace: memberWorkplace.trim() || undefined,
      address: memberAddress.trim() || undefined,
      zaloUserId: memberZaloUserId.trim() || undefined,
      isLinkedZalo: Boolean(memberZaloUserId.trim() || existingMember?.isLinkedZalo),
      notes: memberNotes.trim() || undefined,
      birthDate: memberBirthDate.trim() || undefined,
      joinDate: memberJoinDate.trim() || undefined,
      decisionNumber: memberDecisionNumber.trim() || undefined,
      decisionDate: memberDecisionDate.trim() || undefined,
      avatar: memberAvatar || undefined,
      decisionFile: decisionFile || undefined,
    };

    if (mode === "create") {
      if (onAddMember) {
        onAddMember(currentAssociation.id, memberPayload);
      } else if (onUpdateAssociations) {
        onUpdateAssociations(
          applyMembersBatchToAssociations(associations, currentAssociation.id, [
            memberPayload,
          ])
        );
      }

      if (onSaved) {
        onSaved(memberPayload, currentAssociation, "create");
      } else {
        navigate(
          getPartyMemberDetailPath(memberPayload.cccd, currentAssociation.id, basePath)
        );
      }
    } else {
      if (onUpdateMember) {
        onUpdateMember(currentAssociation.id, memberPayload);
      } else if (onUpdateAssociations) {
        const baseNext = associations.map((assoc) => {
          if (assoc.id !== currentAssociation.id) return assoc;
          return {
            ...assoc,
            members: (assoc.members || []).map((m) =>
              m.id === memberPayload.id || m.cccd === memberPayload.cccd
                ? memberPayload
                : m
            ),
          };
        });
        const roleSynced = assignMemberRoleInAssociation(
          baseNext,
          currentAssociation.id,
          memberPayload.cccd,
          memberPayload.role
        );
        onUpdateAssociations(
          syncMemberContactAcrossAssociations(roleSynced, memberPayload, {
            previousCccd: existingMember?.cccd,
            previousName: existingMember?.fullName,
            allowEmptyPhone: true,
          })
        );
      }

      if (onSaved) {
        onSaved(memberPayload, currentAssociation, "edit");
      } else {
        navigate(
          getPartyMemberDetailPath(memberPayload.cccd, currentAssociation.id, basePath)
        );
      }
    }
  };

  if (isDataLoading && mode === "edit" && !existingMember) {
    return <LoadingFade title="Đang tải dữ liệu hồ sơ hội viên..." />;
  }

  return (
    <div className="space-y-4 max-w-5xl mx-auto pb-12">
      {/* Page Header */}
      <PageHeader
        badgeText={
          mode === "create"
            ? createMode === "batch"
              ? `Bổ nhiệm hàng loạt (${batchDrafts.length} hội viên)`
              : "Thêm mới Hội viên Chi hội"
            : `Cập nhật: ${existingMember?.fullName || "Hội viên"}`
        }
        title={
          mode === "create"
            ? "Tiếp nhận & Bổ nhiệm Hội viên mới"
            : "Chỉnh sửa Hồ sơ & Quyết định Thành viên"
        }
        description={
          mode === "create"
            ? `Chi hội: ${currentAssociation?.name || "Chọn chi hội"} • Hỗ trợ thêm lẻ hoặc tiếp nhận nhiều hội viên cùng lúc`
            : `Chi hội: ${currentAssociation?.name} • CCCD: ${existingMember?.cccd} • Điều chỉnh thông tin & quyết định`
        }
        onBackClick={onCancel || (() => navigate(basePath))}
      />

      {/* Notice Message */}
      {notice && (
        <InlineNotice
          type={notice.type}
          message={notice.message}
          onDismiss={() => setNotice(null)}
        />
      )}

      {/* Mode Switcher (Create mode only) */}
      {mode === "create" && (
        <div
          role="tablist"
          aria-label="Chế độ tiếp nhận hội viên"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/90"
        >
          <button
            type="button"
            role="tab"
            aria-selected={createMode === "single"}
            onClick={() => setCreateMode("single")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              createMode === "single"
                ? "bg-white text-emerald-800 shadow-2xs border border-slate-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <User size={14} aria-hidden="true" />
            <span>Thêm 1 hội viên</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={createMode === "batch"}
            onClick={() => setCreateMode("batch")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              createMode === "batch"
                ? "bg-emerald-700 text-white shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <UserPlus size={14} aria-hidden="true" />
            <span>Thêm nhiều hội viên cùng lúc</span>
            {batchDrafts.length > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                  createMode === "batch"
                    ? "bg-white/20 text-white"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {batchDrafts.length}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Form Card */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-6"
      >
        {/* Khối Quét AI OCR Quyết định thông minh ngay đầu biểu mẫu */}
        <div className="p-4 rounded-2xl border border-indigo-200/90 bg-indigo-50/45 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-indigo-950 uppercase tracking-wide">
                <Sparkles size={15} className="text-indigo-700 shrink-0" />
                <span>AI Vision OCR — Đọc Quyết định &amp; Tự động điền biểu mẫu</span>
              </div>
              <p className="text-xs text-slate-600">
                Tải ảnh chụp hoặc PDF Quyết định chuẩn y / công nhận nhân sự để AI tự bóc tách Số QĐ, Ngày ký, Chi hội và danh sách nhân sự (hỗ trợ cả Quyết định có nhiều người).
              </p>
            </div>

            <label
              className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold shrink-0 transition-colors cursor-pointer ${
                isScanningOcr
                  ? "bg-indigo-200 text-indigo-900 cursor-wait"
                  : "bg-indigo-700 hover:bg-indigo-800 text-white shadow-2xs"
              }`}
            >
              {isScanningOcr ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Đang đọc OCR Quyết định...</span>
                </>
              ) : (
                <>
                  <UploadCloud size={15} />
                  <span>Tải Quyết định &amp; Tự điền (PDF/Ảnh)</span>
                </>
              )}
              <input
                type="file"
                accept=".pdf,image/*"
                disabled={isScanningOcr}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleProcessFileUpload(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>

          {ocrResult && (
            <div className="p-3 rounded-xl bg-white border border-indigo-200/90 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-indigo-900 flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                  <span>
                    Kết quả trích xuất OCR ({ocrResult.source === "gemini_vision" ? "Gemini Vision AI" : "Bộ đọc văn bản"}):
                  </span>
                </span>
                {ocrResult.issuingAuthority && (
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                    {ocrResult.issuingAuthority}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-slate-700">
                <div>
                  Số QĐ: <strong className="font-mono text-slate-900">{ocrResult.decisionNumber || "Chưa rõ"}</strong>
                </div>
                <div>
                  Ngày ký: <strong className="font-mono text-slate-900">{ocrResult.decisionDate || "Chưa rõ"}</strong>
                </div>
                <div className="truncate" title={ocrResult.summary}>
                  Trích yếu: <strong className="text-slate-900">{ocrResult.summary || ocrResult.organizationName || "Đã nhận diện"}</strong>
                </div>
              </div>

              {ocrResult.appointees.length > 1 && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-600">
                      Phát hiện {ocrResult.appointees.length} nhân sự trong Quyết định:
                    </span>
                    {mode === "create" && (
                      <button
                        type="button"
                        onClick={() => handleLoadAllOcrAppointeesToBatch(ocrResult.appointees)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <UserPlus size={13} aria-hidden="true" />
                        <span>Nạp tất cả {ocrResult.appointees.length} nhân sự vào danh sách</span>
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ocrResult.appointees.map((p, idx) => (
                      <button
                        key={`${p.fullName}-${idx}`}
                        type="button"
                        onClick={() => {
                          if (mode === "create" && createMode === "batch") {
                            handleLoadAllOcrAppointeesToBatch([p]);
                          } else {
                            applyAppointeeToForm(p);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 font-semibold cursor-pointer transition-colors"
                      >
                        {p.fullName} — {p.role}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Section 1: Chi hội sinh hoạt (Dùng chung cả 2 chế độ) */}
        <div className="space-y-3 pb-5 border-b border-slate-100">
          <div className="flex items-center gap-2 text-slate-900 font-bold text-xs uppercase tracking-wider">
            <Users size={15} className="text-emerald-700" />
            <span>1. Chi hội / Tổ chức phong trào sinh hoạt *</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Thuộc Chi hội / Tổ chức *
              </label>
              <ReportSelect
                value={selectedAssocId}
                onChange={(val) => setSelectedAssocId(val)}
                options={associations.map((a) => ({
                  value: a.id,
                  label: `${a.name} (${a.members?.length || 0} hội viên)`,
                }))}
              />
              {formErrors.assoc && (
                <p className="text-xs text-rose-600 mt-1 font-medium">{formErrors.assoc}</p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Phân loại Chi hội
              </label>
              <input
                type="text"
                disabled
                value={currentAssociation?.category || "Chính trị - Xã hội"}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 font-medium cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        {/* Section 2 + 3: CHẾ ĐỘ THÊM HÀNG LOẠT */}
        {mode === "create" && createMode === "batch" ? (
          <div className="space-y-4 pb-5 border-b border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-xs uppercase tracking-wider">
                <UserPlus size={15} className="text-emerald-700" />
                <span>2. Danh sách hội viên tiếp nhận cùng lúc ({batchDrafts.length}) *</span>
              </div>
              <button
                type="button"
                onClick={handleAddEmptyBatchRow}
                className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Plus size={14} aria-hidden="true" />
                <span>Thêm dòng nhập tay</span>
              </button>
            </div>

            {/* Mặc định dùng chung cho cả đợt */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Chức danh mặc định cho đợt bổ nhiệm
                </label>
                <ReportSelect
                  value={batchDefaultRole}
                  onChange={(val) => setBatchDefaultRole(val)}
                  options={availableRoleOptions.map((r) => ({ value: r, label: r }))}
                />
              </div>
              <div className="sm:col-span-4">
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Ngày tham gia mặc định
                </label>
                <input
                  type="text"
                  placeholder="DD/MM/YYYY"
                  value={batchDefaultJoinDate}
                  onChange={(e) => setBatchDefaultJoinDate(e.target.value)}
                  className="w-full h-[38px] px-3 bg-white border border-slate-200 rounded-xl text-xs font-mono outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="button"
                  disabled={batchDrafts.length === 0}
                  onClick={handleApplyBatchDefaultsToAll}
                  className="w-full h-[38px] px-3 rounded-xl bg-white hover:bg-emerald-50 border border-slate-300 hover:border-emerald-500 text-xs font-bold text-slate-700 hover:text-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  Áp dụng tất cả
                </button>
              </div>
            </div>

            {/* Ô tìm & tích chọn nhiều cư dân từ CSDL */}
            <div className="relative">
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Tìm &amp; chọn nhanh nhiều cư dân từ CSDL KP3 (bấm để thêm / bỏ chọn liên tiếp)
              </label>
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  placeholder="Nhập họ tên, số CCCD hoặc SĐT cư dân để chọn nhiều người..."
                  value={residentSearchQuery}
                  onChange={(e) => {
                    setResidentSearchQuery(e.target.value);
                    setShowResidentSuggestions(true);
                  }}
                  onFocus={() => setShowResidentSuggestions(true)}
                  className="w-full pl-9 pr-4 py-2.5 border border-slate-200/90 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                />
              </div>

              {showResidentSuggestions && filteredResidents.length > 0 && (
                <div className="mt-1.5 bg-white border border-slate-200 rounded-xl shadow-md max-h-64 overflow-y-auto divide-y divide-slate-100">
                  {filteredResidents.map((res) => {
                    const key = res.cccd.trim();
                    const isPicked = batchSelectedCccdSet.has(key);
                    const alreadyInAssoc = existingCccdSet.has(key);
                    return (
                      <button
                        key={res.cccd}
                        type="button"
                        onClick={() => handleToggleResidentInBatch(res)}
                        className={`w-full p-2.5 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                          isPicked ? "bg-emerald-50" : "hover:bg-slate-50"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-900 truncate">{res.fullName}</span>
                            {alreadyInAssoc && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                Đã có trong chi hội
                              </span>
                            )}
                          </div>
                          <span className="text-slate-500 font-mono text-[11px] block truncate">
                            CCCD: {res.cccd} {res.phone && res.phone !== "N/A" ? `• ${res.phone}` : ""} • {res.address}
                          </span>
                        </div>
                        <span
                          className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                            isPicked
                              ? "bg-emerald-700 text-white"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {isPicked ? (
                            <>
                              <Check size={12} aria-hidden="true" /> Đã chọn
                            </>
                          ) : (
                            <>
                              <Plus size={12} aria-hidden="true" /> Thêm
                            </>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {batchRowErrors._general && (
              <p className="text-xs text-rose-600 font-semibold flex items-center gap-1.5">
                <AlertTriangle size={14} aria-hidden="true" />
                <span>{batchRowErrors._general}</span>
              </p>
            )}

            {/* Bảng / Danh sách các dòng hội viên chờ bổ nhiệm */}
            {batchDrafts.length === 0 ? (
              <div className="border-2 border-dashed border-slate-200 rounded-2xl p-6 text-center space-y-2">
                <Users size={28} className="mx-auto text-slate-300" aria-hidden="true" />
                <p className="text-xs font-semibold text-slate-700">
                  Chưa có hội viên nào trong danh sách chờ bổ nhiệm.
                </p>
                <p className="text-[11px] text-slate-500">
                  Hãy tìm &amp; chọn cư dân ở ô phía trên, tải Quyết định OCR có nhiều người, hoặc bấm &ldquo;Thêm dòng nhập tay&rdquo;.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {batchDrafts.map((draft, idx) => {
                  const key = draft.cccd.trim();
                  const isDuplicate = Boolean(key && (batchCccdCounts.get(key) || 0) > 1);
                  const alreadyInAssoc = Boolean(key && existingCccdSet.has(key));
                  const rowErr = batchRowErrors[draft.draftId];

                  return (
                    <div
                      key={draft.draftId}
                      className={`p-3.5 rounded-xl border space-y-2.5 transition-colors ${
                        rowErr || isDuplicate
                          ? "border-rose-300 bg-rose-50/40"
                          : alreadyInAssoc
                          ? "border-amber-300 bg-amber-50/35"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 font-mono font-bold flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-slate-800">
                            {draft.fullName.trim() || `Hội viên mới #${idx + 1}`}
                          </span>
                          {alreadyInAssoc && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                              Đã có — sẽ cập nhật
                            </span>
                          )}
                          {isDuplicate && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                              Trùng CCCD
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveBatchDraft(draft.draftId)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Gỡ hội viên này khỏi danh sách"
                          aria-label={`Xóa dòng ${idx + 1}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                        <div>
                          <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                            Họ và tên *
                          </label>
                          <input
                            type="text"
                            placeholder="Nguyễn Văn A"
                            value={draft.fullName}
                            onChange={(e) =>
                              handleUpdateBatchDraft(draft.draftId, { fullName: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs outline-none focus:border-emerald-600"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                            CCCD / CMND *
                          </label>
                          <input
                            type="text"
                            placeholder="12 chữ số"
                            value={draft.cccd}
                            onChange={(e) =>
                              handleUpdateBatchDraft(draft.draftId, { cccd: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono outline-none focus:border-emerald-600"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                            Số điện thoại
                          </label>
                          <input
                            type="text"
                            placeholder="0912..."
                            value={draft.phone}
                            onChange={(e) =>
                              handleUpdateBatchDraft(draft.draftId, { phone: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono outline-none focus:border-emerald-600"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                            Ngày sinh
                          </label>
                          <input
                            type="text"
                            placeholder="DD/MM/YYYY"
                            value={draft.birthDate}
                            onChange={(e) =>
                              handleUpdateBatchDraft(draft.draftId, { birthDate: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono outline-none focus:border-emerald-600"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                            Chức danh *
                          </label>
                          <select
                            value={draft.role}
                            onChange={(e) =>
                              handleUpdateBatchDraft(draft.draftId, { role: e.target.value })
                            }
                            aria-label={`Chức danh dòng ${idx + 1}`}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs outline-none focus:border-emerald-600"
                          >
                            {availableRoleOptions.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                            <option value="custom">+ Chức danh khác...</option>
                          </select>
                        </div>
                      </div>

                      {draft.role === "custom" && (
                        <div>
                          <input
                            type="text"
                            placeholder="Nhập chức danh / nhiệm vụ đặc thù..."
                            value={draft.customRole}
                            onChange={(e) =>
                              handleUpdateBatchDraft(draft.draftId, { customRole: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs outline-none focus:border-emerald-600"
                          />
                        </div>
                      )}

                      {rowErr && (
                        <p className="text-[11px] text-rose-600 font-semibold">{rowErr}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Section 2: Định danh Hội viên (Chế độ đơn lẻ & edit) */}
            <div className="space-y-4 pb-5 border-b border-slate-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-xs uppercase tracking-wider">
                  <User size={15} className="text-emerald-700" />
                  <span>2. Thông tin định danh Hội viên *</span>
                </div>
                {mode === "create" && (
                  <span className="text-xs text-emerald-800 font-semibold bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    Tìm nhanh từ CSDL 11.632 Cư dân KP3
                  </span>
                )}
              </div>

              {mode === "create" && (
                <div className="relative">
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Tìm kiếm cư dân KP3 để tự động điền nhanh
                  </label>
                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="text"
                      placeholder="Nhập họ tên, số CCCD hoặc SĐT cư dân..."
                      value={residentSearchQuery}
                      onChange={(e) => {
                        setResidentSearchQuery(e.target.value);
                        setShowResidentSuggestions(true);
                      }}
                      onFocus={() => setShowResidentSuggestions(true)}
                      className="w-full pl-9 pr-4 py-2 border border-slate-200/90 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                    />
                  </div>

                  {showResidentSuggestions && filteredResidents.length > 0 && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-20 max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {filteredResidents.map((res) => (
                        <button
                          key={res.cccd}
                          type="button"
                          onClick={() => handleSelectResidentSingle(res)}
                          className="w-full p-2.5 text-left hover:bg-emerald-50/70 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900 block truncate">{res.fullName}</span>
                            <span className="text-slate-500 font-mono text-[11px]">CCCD: {res.cccd} • {res.address}</span>
                          </div>
                          <span className="shrink-0 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                            Chọn
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Họ và tên Hội viên *
                  </label>
                  <input
                    type="text"
                    placeholder="Ví dụ: Nguyễn Văn A"
                    value={memberFullName}
                    onChange={(e) => setMemberFullName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200/90 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none font-medium"
                  />
                  {formErrors.fullName && (
                    <p className="text-xs text-rose-600 mt-1 font-medium">{formErrors.fullName}</p>
                  )}
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Số CCCD / Mã định danh *
                  </label>
                  <input
                    type="text"
                    placeholder="12 chữ số CCCD gắn chip"
                    value={memberCccd}
                    onChange={(e) => setMemberCccd(e.target.value)}
                    disabled={mode === "edit"}
                    className={`w-full px-3 py-2 border border-slate-200/90 rounded-xl text-xs font-mono outline-none ${
                      mode === "edit"
                        ? "bg-slate-50 text-slate-600 cursor-not-allowed"
                        : "focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                    }`}
                  />
                  {formErrors.cccd && (
                    <p className="text-xs text-rose-600 mt-1 font-medium">{formErrors.cccd}</p>
                  )}
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Số điện thoại liên hệ
                  </label>
                  <input
                    type="text"
                    placeholder="Ví dụ: 0912345678"
                    value={memberPhone}
                    onChange={(e) => setMemberPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200/90 rounded-xl text-xs font-mono focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Ngày / Năm sinh
                  </label>
                  <input
                    type="text"
                    placeholder="DD/MM/YYYY (ví dụ: 12/05/1985)"
                    value={memberBirthDate}
                    onChange={(e) => setMemberBirthDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200/90 rounded-xl text-xs font-mono focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Email liên hệ
                  </label>
                  <input
                    type="email"
                    placeholder="canbo@phuonganphu.vn"
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200/90 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Zalo UID (Liên kết Zalo OA)
                  </label>
                  <input
                    type="text"
                    placeholder="Mã định danh Zalo OA (tùy chọn)"
                    value={memberZaloUserId}
                    onChange={(e) => setMemberZaloUserId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200/90 rounded-xl text-xs font-mono focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Nơi công tác / Nghề nghiệp
                  </label>
                  <input
                    type="text"
                    placeholder="Cơ quan, đơn vị công tác..."
                    value={memberWorkplace}
                    onChange={(e) => setMemberWorkplace(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200/90 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Địa chỉ liên hệ
                  </label>
                  <input
                    type="text"
                    placeholder="Số nhà, đường, Khu phố 3..."
                    value={memberAddress}
                    onChange={(e) => setMemberAddress(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200/90 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Ghi chú hồ sơ cán bộ / hội viên
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Thông tin bổ sung, kiêm nhiệm, ghi chú liên hệ..."
                    value={memberNotes}
                    onChange={(e) => setMemberNotes(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200/90 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                  />
                </div>
              </div>

              {/* Avatar Upload Preview */}
              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div className="relative shrink-0">
                  <img
                    src={
                      memberAvatar ||
                      "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150"
                    }
                    alt={memberFullName || "Avatar"}
                    className="w-12 h-12 rounded-xl object-cover border border-slate-200 bg-white"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-slate-900">Ảnh đại diện hội viên</div>
                  <div className="text-[11px] text-slate-500">
                    {memberAvatar ? "Đã có ảnh đại diện" : "Đang dùng ảnh mặc định hệ thống"}
                  </div>
                </div>
                <label className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer transition-colors">
                  <Camera size={13} className="text-emerald-700" />
                  <span>Tải ảnh lên</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleAvatarFile(file);
                    }}
                  />
                </label>
              </div>
            </div>

            {/* Section 3: Chức vụ & Vai trò */}
            <div className="space-y-4 pb-5 border-b border-slate-100">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-xs uppercase tracking-wider">
                <Sparkles size={15} className="text-amber-500" />
                <span>3. Chức danh / Vai trò trong Chi hội *</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Chức danh quy chuẩn *
                  </label>
                  <ReportSelect
                    value={memberRole}
                    onChange={(val) => setMemberRole(val)}
                    options={[
                      ...availableRoleOptions.map((r) => ({ value: r, label: r })),
                      { value: "custom", label: "+ Chức danh khác..." },
                    ]}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Ngày tham gia Chi hội
                    </label>
                    <button
                      type="button"
                      onClick={() => setMemberJoinDate(new Date().toLocaleDateString("vi-VN"))}
                      className="text-xs text-emerald-700 hover:underline font-semibold cursor-pointer"
                    >
                      Hôm nay
                    </button>
                  </div>
                  <div className="relative">
                    <Calendar
                      size={13}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="text"
                      placeholder="DD/MM/YYYY (ví dụ: 15/08/2023)"
                      value={memberJoinDate}
                      onChange={(e) => setMemberJoinDate(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 border border-slate-200/90 rounded-xl text-xs font-mono focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                    />
                  </div>
                </div>
              </div>

              {memberRole === "custom" && (
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Tự nhập chức danh / nhiệm vụ đặc thù *
                  </label>
                  <input
                    type="text"
                    placeholder="Ví dụ: Phụ trách Đội phản ứng nhanh PCCC"
                    value={customRoleInput}
                    onChange={(e) => setCustomRoleInput(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200/90 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none font-medium"
                  />
                  {formErrors.role && (
                    <p className="text-xs text-rose-600 mt-1 font-medium">{formErrors.role}</p>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {/* Section 4: Quyết định công nhận & Tệp đính kèm (Dùng chung cho cả 1 người và cả đợt) */}
        <div className="space-y-4 pb-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-xs uppercase tracking-wider">
              <FileCheck size={15} className="text-emerald-700" />
              <span>
                {mode === "create" && createMode === "batch"
                  ? "3. Quyết định công nhận & Tệp đính kèm dùng chung (tối đa 4MB)"
                  : "4. Quyết định công nhận & Tệp đính kèm (tối đa 4MB)"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Số Quyết định công nhận / chuẩn y
              </label>
              <input
                type="text"
                placeholder="Ví dụ: QĐ-08/UBND-KP3"
                value={memberDecisionNumber}
                onChange={(e) => setMemberDecisionNumber(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200/90 rounded-xl text-xs font-mono focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Ngày ký / ban hành Quyết định
              </label>
              <input
                type="text"
                placeholder="DD/MM/YYYY (ví dụ: 10/08/2023)"
                value={memberDecisionDate}
                onChange={(e) => setMemberDecisionDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200/90 rounded-xl text-xs font-mono focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
              />
            </div>
          </div>

          {decisionFile ? (
            <div className="flex items-center justify-between p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/60">
              <div className="flex items-center gap-3 min-w-0">
                {decisionFile.type === "pdf" ? (
                  <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                    <FileText size={20} />
                  </div>
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <ImageIcon size={20} />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800 truncate">
                    {decisionFile.name}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {decisionFile.type.toUpperCase()} • {decisionFile.size || "Sẵn sàng"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setDecisionFile(null)}
                  className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg hover:bg-white transition-colors cursor-pointer"
                  title="Gỡ bỏ tệp này"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ) : (
            <label className="border-2 border-dashed border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/30 rounded-xl p-5 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all">
              <UploadCloud size={28} className="text-slate-400" />
              <span className="text-xs font-semibold text-slate-700">
                Kéo thả hoặc nhấp để tải lên tệp Quyết định mới
              </span>
              <span className="text-[11px] text-slate-500">
                Hỗ trợ tệp PDF hoặc hình ảnh (PNG, JPG, WebP)
              </span>
              <input
                type="file"
                accept=".pdf,image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleProcessFileUpload(file);
                }}
              />
            </label>
          )}
        </div>

        {/* Action Buttons */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel || (() => navigate(basePath))}
            className="px-4 py-2.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer shadow-xs"
          >
            <Save size={14} />
            <span>
              {mode === "create"
                ? createMode === "batch"
                  ? `Lưu & Bổ nhiệm ${batchDrafts.length} Hội viên`
                  : "Lưu & Bổ nhiệm Hội viên"
                : "Lưu thay đổi"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
