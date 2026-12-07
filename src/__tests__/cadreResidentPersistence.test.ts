// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Association, LandingConfig, Resident } from "../types";
import { INITIAL_ASSOCIATIONS } from "../data/associationsData";
import { DEFAULT_LANDING_CONFIG } from "../components/landing/landingConstants";
import {
  deriveSystemLeadership,
  syncLandingConfigWithAssociations,
  syncMemberContactAcrossAssociations,
  syncPortalLeaderChangeToAssociations,
} from "../utils/leadershipSync";
import staffAdminHandler from "../../api/staff-admin";
import notificationsHandler from "../../api/notifications";

// ============================================================================
// MOCKED IN-MEMORY SUPABASE DB FOR FULL SAVE -> F5 RELOAD ROUND-TRIP TESTS
// ============================================================================

interface MockDbState {
  authRole: "admin" | "cadre" | null;
  authUserId: string;
  residentsTable: Map<string, Record<string, any>>;
  portalSettings: Map<string, any>;
  householdsUpserts: Record<string, any>[];
  missingResidentColumns: Set<string>;
  failPortalReadForKey: string | null;
}

const mockDb: MockDbState = {
  authRole: "cadre",
  authUserId: "cadre-user-1",
  residentsTable: new Map(),
  portalSettings: new Map(),
  householdsUpserts: [],
  missingResidentColumns: new Set(),
  failPortalReadForKey: null,
};

function createSupabaseMock() {
  return {
    auth: {
      getSession: vi.fn(async () => {
        if (!mockDb.authRole) return { data: { session: null }, error: null };
        return {
          data: {
            session: {
              user: { id: mockDb.authUserId, email: `${mockDb.authRole}@kp3.vn` },
            },
          },
          error: null,
        };
      }),
      signOut: vi.fn(async () => ({ error: null })),
    },
    from: vi.fn((table: string) => {
      if (table === "user_profiles") {
        return {
          select: () => ({
            eq: (_col: string, _val: string) => ({
              maybeSingle: async () => {
                if (!mockDb.authRole) return { data: null, error: null };
                return {
                  data: {
                    id: mockDb.authUserId,
                    email: `${mockDb.authRole}@kp3.vn`,
                    full_name: mockDb.authRole === "admin" ? "Bí thư Admin" : "Cán bộ KP3",
                    phone: "0909000111",
                    role: mockDb.authRole,
                    approval_status: "approved",
                  },
                  error: null,
                };
              },
            }),
          }),
        };
      }

      if (table === "portal_settings") {
        return {
          select: () => ({
            eq: (_col: string, key: string) => ({
              maybeSingle: async () => {
                if (mockDb.failPortalReadForKey === key) {
                  return {
                    data: null,
                    error: { message: "Simulated transient PostgREST timeout" },
                  };
                }
                if (!mockDb.portalSettings.has(key)) {
                  return { data: null, error: null };
                }
                return {
                  data: { value: structuredClone(mockDb.portalSettings.get(key)) },
                  error: null,
                };
              },
            }),
          }),
          upsert: async (row: { key: string; value: any }) => {
            mockDb.portalSettings.set(row.key, structuredClone(row.value));
            return { error: null };
          },
        };
      }

      if (table === "residents") {
        return {
          upsert: async (payload: Record<string, any> | Record<string, any>[]) => {
            const rows = Array.isArray(payload) ? payload : [payload];
            for (const row of rows) {
              for (const missingCol of mockDb.missingResidentColumns) {
                if (Object.prototype.hasOwnProperty.call(row, missingCol)) {
                  return {
                    error: {
                      code: "PGRST204",
                      message: `Could not find the '${missingCol}' column of 'residents' in the schema cache`,
                    },
                  };
                }
              }
            }
            for (const row of rows) {
              const key = row.id || row.cccd;
              const existing = mockDb.residentsTable.get(key) || {};
              const stored = { ...existing, ...structuredClone(row), id: row.id || existing.id || `db-${row.cccd}` };
              mockDb.residentsTable.set(stored.id, stored);
              if (row.cccd && row.cccd !== stored.id) {
                mockDb.residentsTable.set(row.cccd, stored);
              }
            }
            return { error: null };
          },
          delete: () => ({
            eq: async (_col: string, val: string) => {
              mockDb.residentsTable.delete(val);
              return { error: null };
            },
          }),
        };
      }

      if (table === "households") {
        return {
          upsert: async (payload: Record<string, any> | Record<string, any>[]) => {
            const rows = Array.isArray(payload) ? payload : [payload];
            mockDb.householdsUpserts.push(...rows);
            return { error: null };
          },
          delete: () => ({
            eq: async () => ({ error: null }),
          }),
        };
      }

      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
        upsert: async () => ({ error: null }),
      };
    }),
  };
}

vi.mock("../lib/supabase", () => ({
  isSupabaseConfigured: true,
  supabase: createSupabaseMock(),
}));

import {
  RESIDENT_EXTENDED_META_KEY,
  applyResidentExtendedMeta,
  extractResidentExtendedMeta,
  hydrateResidentFromDbRow,
  resetMissingResidentColumnsCacheForTests,
  savePortalSetting,
  syncHouseholdsDiffToDb,
  syncResidentsDiffToDb,
  upsertResidentToDb,
} from "../utils/supabaseSync";

function createMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: any = null;
  return {
    setHeader(k: string, v: string) {
      headers[k] = v;
    },
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: any) {
      body = payload;
      return this;
    },
    getStatus: () => statusCode,
    getBody: () => body,
    getHeaders: () => headers,
  };
}

describe("Cadre & Resident Persistence Regression Suite", () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    mockDb.authRole = "cadre";
    mockDb.authUserId = "cadre-user-1";
    mockDb.residentsTable.clear();
    mockDb.portalSettings.clear();
    mockDb.householdsUpserts = [];
    mockDb.missingResidentColumns.clear();
    mockDb.failPortalReadForKey = null;
    resetMissingResidentColumnsCacheForTests();

    process.env.VITE_SUPABASE_URL = "https://wjdgaobhipkgzveidtra.supabase.co";
    process.env.VITE_SUPABASE_ANON_KEY = "test-anon-key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  // ==========================================================================
  // 1. RESIDENT SAVE -> RELOAD ROUND-TRIP & ZERO-SCHEMA-BREAKAGE FALLBACK
  // ==========================================================================
  describe("Resident Persistence & Reload Hydration (supabaseSync)", () => {
    it("round-trips ALL standard + supplementary Resident fields (phone, email, occupation, workplace, temporary dates, policy/ANTT tags, Zalo UID, notes, foreigner TRC)", async () => {
      const residentId = "11111111-2222-4333-8444-555555555555";
      const resident: Resident = {
        id: residentId,
        fullName: "Nguyễn Minh Tuấn",
        gender: "Nam",
        birthDate: "15/08/1989",
        cccd: "079089004455",
        phone: "0909888777",
        email: "minhtuan.kp3@gmail.com",
        zaloUserId: "8204901768555080999",
        anttTags: "Tổ liên gia PCCC số 4",
        managementStatus: "Ổn định",
        status: "Tạm trú",
        occupation: "Kỹ sư phần mềm",
        workplace: "Công ty TNHH Công nghệ Thủ Đức",
        education: "Đại học",
        maritalStatus: "Đã kết hôn",
        nationality: "Việt Nam",
        ethnicity: "Kinh",
        religion: "Không",
        hometown: "TP. Cần Thơ",
        address: "24/B2 Đường Lương Định Của, Khu phố 3",
        permanentAddress: "Phường Ninh Kiều, TP. Cần Thơ",
        temporaryAddress: "24/B2 Đường Lương Định Của, Khu phố 3",
        currentAddress: "24/B2 Đường Lương Định Của, Khu phố 3",
        fatherName: "Nguyễn Văn Thành",
        motherName: "Lê Thị Hồng",
        ownerName: "Trần Văn Bình",
        temporaryRegDate: "01/03/2026",
        temporaryExpDate: "01/03/2028",
        householdId: "TT-0042",
        relationToOwner: "Người thuê trọ",
        idIssueDate: "10/05/2022",
        idIssuePlace: "Cục Cảnh sát QLHC về TTXH",
        healthInsuranceNumber: "DN47900998877",
        militaryServiceStatus: "Đã hoàn thành",
        policyGroup: "Đảng viên, Hội viên Cựu chiến binh",
        emergencyContact: "Lê Thị Lan (Vợ) - 0912333444",
        notes: "Đã hoàn tất khai báo tạm trú trực tuyến VNeID đợt 2/2026",
        isForeigner: true,
        passportNumber: "P99887766",
        passportExpiryDate: "2030-05-01",
        visaOrCardType: "Thẻ tạm trú (TRC)",
        visaOrCardNumber: "TRC-2026-8899",
        visaValidFrom: "2026-01-01",
        visaValidUntil: "2028-01-01",
        temporaryRegistrationCode: "CT08-AP-2026-112",
        temporaryRegistrationDate: "2026-03-01",
        temporaryRegistrationStatus: "Đã khai báo",
        workPermitNumber: "GPLD-79-2026-004",
        sponsoringOrganization: "Công ty TNHH Công nghệ Thủ Đức",
        landlordContact: "Trần Văn Bình - 0903111222",
      };

      const saved = await upsertResidentToDb(resident);
      expect(saved).toBe(true);

      // Simulate F5 reload from DB row + portal_settings.resident_extended_meta
      const dbRow = mockDb.residentsTable.get(residentId);
      expect(dbRow).toBeDefined();
      expect(dbRow?.phone).toBe("0909888777");

      const extRegistry = mockDb.portalSettings.get(RESIDENT_EXTENDED_META_KEY);
      expect(extRegistry?.["079089004455"]).toBeDefined();

      const reloaded = hydrateResidentFromDbRow(dbRow, extRegistry);
      expect(reloaded.fullName).toBe("Nguyễn Minh Tuấn");
      expect(reloaded.phone).toBe("0909888777");
      expect(reloaded.email).toBe("minhtuan.kp3@gmail.com");
      expect(reloaded.zaloUserId).toBe("8204901768555080999");
      expect(reloaded.anttTags).toBe("Tổ liên gia PCCC số 4");
      expect(reloaded.occupation).toBe("Kỹ sư phần mềm");
      expect(reloaded.workplace).toBe("Công ty TNHH Công nghệ Thủ Đức");
      expect(reloaded.permanentAddress).toBe("Phường Ninh Kiều, TP. Cần Thơ");
      expect(reloaded.temporaryAddress).toBe("24/B2 Đường Lương Định Của, Khu phố 3");
      expect(reloaded.ownerName).toBe("Trần Văn Bình");
      expect(reloaded.fatherName).toBe("Nguyễn Văn Thành");
      expect(reloaded.motherName).toBe("Lê Thị Hồng");
      expect(reloaded.temporaryRegDate).toBe("01/03/2026");
      expect(reloaded.temporaryExpDate).toBe("01/03/2028");
      expect(reloaded.policyGroup).toBe("Đảng viên, Hội viên Cựu chiến binh");
      expect(reloaded.healthInsuranceNumber).toBe("DN47900998877");
      expect(reloaded.emergencyContact).toBe("Lê Thị Lan (Vợ) - 0912333444");
      expect(reloaded.notes).toBe("Đã hoàn tất khai báo tạm trú trực tuyến VNeID đợt 2/2026");
      expect(reloaded.isForeigner).toBe(true);
      expect(reloaded.passportNumber).toBe("P99887766");
      expect(reloaded.visaOrCardNumber).toBe("TRC-2026-8899");
      expect(reloaded.workPermitNumber).toBe("GPLD-79-2026-004");
      expect(reloaded.landlordContact).toBe("Trần Văn Bình - 0903111222");
    });

    it("falls back cleanly when live DB residents table lacks optional columns (owner_name, extended_meta, temporary_reg_date, permanent_address) without losing phone or supplementary data", async () => {
      // Simulate Production DB running base schema.sql without later optional columns
      mockDb.missingResidentColumns = new Set([
        "owner_name",
        "extended_meta",
        "temporary_reg_date",
        "temporary_exp_date",
        "permanent_address",
        "current_address",
        "management_status",
      ]);

      const resident: Resident = {
        id: "22222222-3333-4444-8555-666666666666",
        fullName: "Lê Thị Thu Hà",
        gender: "Nữ",
        birthDate: "20/11/1992",
        cccd: "079192007788",
        phone: "0988777666",
        email: "thuha@kp3.vn",
        status: "Tạm trú",
        occupation: "Kế toán",
        workplace: "Công ty An Phú",
        address: "18 Đường X3, Khu phố 3",
        permanentAddress: "TP. Biên Hòa, Đồng Nai",
        temporaryAddress: "18 Đường X3, Khu phố 3",
        ownerName: "Nguyễn Văn Chủ Trọ",
        temporaryRegDate: "10/01/2026",
        temporaryExpDate: "10/01/2027",
        managementStatus: "Cần theo dõi gia hạn",
        householdId: "TT-0088",
        relationToOwner: "Thành viên tạm trú",
        notes: "Đã cập nhật SĐT mới tháng 12/2026",
      };

      const saved = await upsertResidentToDb(resident);
      expect(saved).toBe(true);

      // Core DB row persisted phone & stripped missing columns safely
      const dbRow = mockDb.residentsTable.get(resident.id);
      expect(dbRow).toBeDefined();
      expect(dbRow?.phone).toBe("0988777666");
      expect(dbRow?.owner_name).toBeUndefined();
      expect(dbRow?.extended_meta).toBeUndefined();

      // Reload hydrates ALL stripped columns + supplementary fields from resident_extended_meta!
      const extRegistry = mockDb.portalSettings.get(RESIDENT_EXTENDED_META_KEY);
      const reloaded = hydrateResidentFromDbRow(dbRow, extRegistry);
      expect(reloaded.phone).toBe("0988777666");
      expect(reloaded.email).toBe("thuha@kp3.vn");
      expect(reloaded.ownerName).toBe("Nguyễn Văn Chủ Trọ");
      expect(reloaded.permanentAddress).toBe("TP. Biên Hòa, Đồng Nai");
      expect(reloaded.temporaryRegDate).toBe("10/01/2026");
      expect(reloaded.temporaryExpDate).toBe("10/01/2027");
      expect(reloaded.managementStatus).toBe("Cần theo dõi gia hạn");
      expect(reloaded.notes).toBe("Đã cập nhật SĐT mới tháng 12/2026");
    });

    it("allows non-admin cadre to save resident_extended_meta while keeping admin-only portal settings strictly blocked", async () => {
      mockDb.authRole = "cadre";
      const okResident = await upsertResidentToDb({
        id: "33333333-4444-4555-8666-777777777777",
        fullName: "Phạm Quốc Anh",
        gender: "Nam",
        birthDate: "01/01/1995",
        cccd: "079095001122",
        phone: "0912345678",
        status: "Thường trú",
        occupation: "Nhân viên văn phòng",
        address: "12 Lương Định Của",
        householdId: "HK-301",
        relationToOwner: "Con trai",
        notes: "Cán bộ thường cập nhật SĐT",
      });
      expect(okResident).toBe(true);
      expect(
        mockDb.portalSettings.get(RESIDENT_EXTENDED_META_KEY)?.["079095001122"]?.notes
      ).toBe("Cán bộ thường cập nhật SĐT");

      // Admin-only keys MUST still be blocked for non-admin cadre (BUG-023 security invariant)
      const blockedLanding = await savePortalSetting("landing_config", { siteTitle: "Hacked" }, true);
      const blockedPerms = await savePortalSetting("resident_permissions", { residents: true }, true);
      expect(blockedLanding).toBe(false);
      expect(blockedPerms).toBe(false);
    });

    it("prevents RMW data-wipe across concurrent saves and aborts safely on transient read failure", async () => {
      // Seed existing resident A in portal_settings
      mockDb.portalSettings.set(RESIDENT_EXTENDED_META_KEY, {
        "079080000001": {
          phone: "0901000001",
          notes: "Ghi chú cư dân A phải được bảo toàn",
          __metaVersion: 2,
          __updatedAt: "2026-12-01T00:00:00.000Z",
        },
      });

      // Concurrent saves for Resident B and Resident C
      const [okB, okC] = await Promise.all([
        upsertResidentToDb({
          id: "res-b",
          fullName: "Cư dân B",
          gender: "Nam",
          birthDate: "02/02/1990",
          cccd: "079090000002",
          phone: "0902000002",
          status: "Thường trú",
          occupation: "",
          address: "KP3",
          householdId: "HK-1",
          relationToOwner: "Chủ hộ",
          notes: "Ghi chú B",
        }),
        upsertResidentToDb({
          id: "res-c",
          fullName: "Cư dân C",
          gender: "Nữ",
          birthDate: "03/03/1991",
          cccd: "079091000003",
          phone: "0903000003",
          status: "Thường trú",
          occupation: "",
          address: "KP3",
          householdId: "HK-2",
          relationToOwner: "Chủ hộ",
          notes: "Ghi chú C",
        }),
      ]);

      expect(okB).toBe(true);
      expect(okC).toBe(true);

      const merged = mockDb.portalSettings.get(RESIDENT_EXTENDED_META_KEY);
      expect(merged["079080000001"]?.notes).toBe("Ghi chú cư dân A phải được bảo toàn");
      expect(merged["079090000002"]?.notes).toBe("Ghi chú B");
      expect(merged["079091000003"]?.notes).toBe("Ghi chú C");

      // Now simulate transient read failure on resident_extended_meta
      const syncErrors: any[] = [];
      const handler = (ev: Event) => syncErrors.push((ev as CustomEvent).detail);
      window.addEventListener("kp3-sync-error", handler);

      mockDb.failPortalReadForKey = RESIDENT_EXTENDED_META_KEY;
      const failedSave = await upsertResidentToDb({
        id: "res-d",
        fullName: "Cư dân D",
        gender: "Nam",
        birthDate: "04/04/1994",
        cccd: "079094000004",
        phone: "0904000004",
        status: "Thường trú",
        occupation: "",
        address: "KP3",
        householdId: "HK-3",
        relationToOwner: "Chủ hộ",
        notes: "Ghi chú D",
      });
      window.removeEventListener("kp3-sync-error", handler);

      expect(failedSave).toBe(false);
      expect(syncErrors.length).toBeGreaterThan(0);
      // Existing A, B, C entries MUST NOT have been wiped!
      const afterFailure = mockDb.portalSettings.get(RESIDENT_EXTENDED_META_KEY);
      expect(afterFailure["079080000001"]?.notes).toBe("Ghi chú cư dân A phải được bảo toàn");
      expect(afterFailure["079090000002"]?.notes).toBe("Ghi chú B");
      expect(afterFailure["079091000003"]?.notes).toBe("Ghi chú C");
    });

    it("clears previously saved supplementary fields cleanly and prevents stale legacy id-key from shadowing fresh cccd-key", async () => {
      const resId = "44444444-5555-4666-8777-888888888888";
      // Legacy stale entry keyed by UUID `resId` with old notes & old phone
      mockDb.portalSettings.set(RESIDENT_EXTENDED_META_KEY, {
        [resId]: {
          notes: "Ghi chú cũ bị lỗi thời",
          policyGroup: "Hộ nghèo",
          phone: "0900000000",
        },
      });

      const updated: Resident = {
        id: resId,
        fullName: "Đặng Minh Khôi",
        gender: "Nam",
        birthDate: "10/10/1985",
        cccd: "079085009999",
        phone: "0933444555",
        status: "Thường trú",
        occupation: "Kinh doanh",
        address: "42 Lương Định Của",
        householdId: "HK-42",
        relationToOwner: "Chủ hộ",
        // User cleared notes & policyGroup!
        notes: undefined,
        policyGroup: undefined,
      };

      const saved = await upsertResidentToDb(updated);
      expect(saved).toBe(true);

      const extMap = mockDb.portalSettings.get(RESIDENT_EXTENDED_META_KEY);
      // Legacy UUID key removed so it cannot shadow cccd key
      expect(extMap[resId]).toBeUndefined();
      expect(extMap["079085009999"]?.phone).toBe("0933444555");
      expect(extMap["079085009999"]?.notes).toBeUndefined();

      const reloaded = hydrateResidentFromDbRow(mockDb.residentsTable.get(resId), extMap);
      expect(reloaded.phone).toBe("0933444555");
      expect(reloaded.notes).toBeUndefined();
      expect(reloaded.policyGroup).toBeUndefined();

      // Also verify direct applyResidentExtendedMeta picks newest v2 snapshot over stale legacy id entry
      const manualShadowCheck = applyResidentExtendedMeta(
        { ...updated, phone: "", notes: undefined },
        {
          [resId]: { notes: "Stale legacy note", phone: "0900000000" },
          "079085009999": {
            phone: "0933444555",
            __metaVersion: 2,
            __updatedAt: "2026-12-07T10:00:00.000Z",
          },
        }
      );
      expect(manualShadowCheck.phone).toBe("0933444555");
      expect(manualShadowCheck.notes).toBeUndefined();

      // Verify default placeholder avatars are NOT stored in extended meta
      const extWithDefaultAvatar = extractResidentExtendedMeta({
        ...updated,
        avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150",
      });
      expect(extWithDefaultAvatar.avatar).toBeUndefined();
    });

    it("syncResidentsDiffToDb updates changed resident + cleans old CCCD key, and syncHouseholdsDiffToDb skips synthetic HH-TT-* clusters", async () => {
      const prev: Resident[] = [
        {
          id: "55555555-6666-4777-8888-999999999999",
          fullName: "Vũ Thị Lan",
          gender: "Nữ",
          birthDate: "05/05/1990",
          cccd: "079190001111",
          phone: "0901111111",
          status: "Tạm trú",
          occupation: "Giáo viên",
          address: "55 Song Hành",
          householdId: "TT-0001",
          relationToOwner: "Thành viên tạm trú",
        },
      ];
      mockDb.portalSettings.set(RESIDENT_EXTENDED_META_KEY, {
        "079190001111": { phone: "0901111111", notes: "Cũ" },
      });

      const next: Resident[] = [
        {
          ...prev[0],
          cccd: "079190002222",
          phone: "0902222222",
          email: "vulan@kp3.vn",
          notes: "Đã đổi CCCD và cập nhật SĐT mới",
        },
      ];

      const synced = await syncResidentsDiffToDb(prev, next);
      expect(synced).toBe(true);

      const extMap = mockDb.portalSettings.get(RESIDENT_EXTENDED_META_KEY);
      expect(extMap["079190001111"]).toBeUndefined();
      expect(extMap["079190002222"]?.phone).toBe("0902222222");
      expect(extMap["079190002222"]?.email).toBe("vulan@kp3.vn");

      // Verify syncHouseholdsDiffToDb ignores synthetic HH-TT-* auto-clusters
      await syncHouseholdsDiffToDb([], [
        {
          id: "HH-TT-1234",
          code: "TT-0001",
          ownerName: "Vũ Thị Lan",
          address: "55 Song Hành",
          memberCount: 1,
          type: "Tạm trú",
          members: [],
        },
      ]);
      expect(mockDb.householdsUpserts).toHaveLength(0);
    });
  });

  // ==========================================================================
  // 2. CADRE / STAFF PROFILE UPDATE & RELOAD (api/staff-admin.ts)
  // ==========================================================================
  describe("Cadre / Staff Profile Persistence (api/staff-admin)", () => {
    it("persists Admin profile update (phone, position, Zalo UID, email, workplace, address, notes) and hydrates on GET reload without wiping other cadres", async () => {
      const staffRows = new Map<string, any>([
        [
          "admin-1",
          {
            id: "admin-1",
            email: "bdhkhupho3.ap@gmail.com",
            full_name: "Bí thư Nghiêm Xuân Quỳnh",
            phone: "0825681868",
            role: "admin",
            approval_status: "approved",
            position: "Bí thư Chi bộ",
          },
        ],
        [
          "cadre-2",
          {
            id: "cadre-2",
            email: "huy.kp3@kp3.vn",
            full_name: "Nguyễn Trung Huy",
            phone: "0962037937",
            role: "cadre",
            approval_status: "approved",
            position: "Trưởng Khu phố",
          },
        ],
      ]);

      const portalStore: Record<string, any> = {
        staff_profile_meta_v1: {
          "admin-1": {
            phone: "0825681868",
            notes: "Ghi chú của Bí thư phải được giữ nguyên",
            updatedAt: "2026-12-01T00:00:00.000Z",
          },
        },
      };

      const assocRecords: any[] = [
        {
          id: "ASC_BDH",
          name: "Ban Điều hành Khu phố 3",
          members: [
            {
              id: "M-HUY",
              fullName: "Nguyễn Trung Huy",
              role: "Trưởng Khu phố",
              cccd: "079088001122",
              phone: "0962037937",
            },
          ],
        },
      ];

      globalThis.fetch = vi.fn(async (url: string, init?: any) => {
        const method = String(init?.method || "GET").toUpperCase();
        if (url.includes("/auth/v1/user")) {
          return { ok: true, json: async () => ({ id: "admin-1" }) } as any;
        }
        if (url.includes("/rest/v1/user_profiles")) {
          if (method === "GET") {
            const match = url.match(/id=eq\.([^&]+)/);
            if (match) {
              const row = staffRows.get(decodeURIComponent(match[1]));
              return { ok: true, json: async () => (row ? [row] : []) } as any;
            }
            return { ok: true, json: async () => Array.from(staffRows.values()) } as any;
          }
          if (method === "PATCH") {
            const match = url.match(/id=eq\.([^&]+)/);
            const id = match ? decodeURIComponent(match[1]) : "";
            const body = JSON.parse(init.body);
            const updated = { ...staffRows.get(id), ...body };
            staffRows.set(id, updated);
            return { ok: true, json: async () => [updated] } as any;
          }
        }
        if (url.includes("/rest/v1/portal_settings")) {
          if (method === "GET") {
            if (url.includes("key=in.")) {
              return {
                ok: true,
                json: async () =>
                  Object.entries(portalStore).map(([key, value]) => ({ key, value })),
              } as any;
            }
            const keyMatch = url.match(/key=eq\.([^&]+)/);
            const key = keyMatch ? decodeURIComponent(keyMatch[1]) : "";
            return {
              ok: true,
              json: async () => (portalStore[key] ? [{ key, value: portalStore[key] }] : []),
            } as any;
          }
          if (method === "POST") {
            const payload = JSON.parse(init.body);
            portalStore[payload.key] = payload.value;
            return { ok: true, json: async () => ({}) } as any;
          }
        }
        if (url.includes("/rest/v1/associations_records")) {
          if (method === "GET") {
            return { ok: true, json: async () => [{ payload: assocRecords }] } as any;
          }
          if (method === "PATCH") {
            const payload = JSON.parse(init.body);
            assocRecords.splice(0, assocRecords.length, ...payload.payload);
            return { ok: true, json: async () => ({}) } as any;
          }
        }
        return { ok: true, json: async () => [] } as any;
      }) as any;

      // 1. Admin updates cadre-2 supplementary info + new phone
      const patchRes = createMockRes();
      await staffAdminHandler(
        {
          method: "PATCH",
          headers: { authorization: "Bearer admin-token" },
          body: {
            action: "update_profile",
            cadreId: "cadre-2",
            full_name: "Nguyễn Trung Huy",
            phone: "0977666555",
            position: "Trưởng Khu phố kiêm Chi ủy viên",
            zalo_user_id: "6920129842444200396",
            contact_email: "trunghuy.contact@kp3.vn",
            workplace: "Nhà Văn hóa Khu phố 3",
            address: "17/A3 Đường X3, KP3",
            notes: "Phụ trách trực địa bàn thứ 2-6",
          },
        },
        patchRes
      );

      expect(patchRes.getStatus()).toBe(200);
      expect(patchRes.getBody().ok).toBe(true);
      expect(patchRes.getBody().profile.phone).toBe("0977666555");
      expect(patchRes.getBody().profile.zalo_user_id).toBe("6920129842444200396");
      expect(patchRes.getBody().profile.notes).toBe("Phụ trách trực địa bàn thứ 2-6");

      // Verify associations_records was cross-synced too
      expect(assocRecords[0].members[0].phone).toBe("0977666555");
      expect(assocRecords[0].members[0].zaloUserId).toBe("6920129842444200396");

      // Verify admin-1's metadata in staff_profile_meta_v1 was NOT wiped!
      expect(portalStore.staff_profile_meta_v1["admin-1"].notes).toBe(
        "Ghi chú của Bí thư phải được giữ nguyên"
      );

      // 2. Simulate F5 reload via GET /api/staff-admin
      const getRes = createMockRes();
      await staffAdminHandler(
        {
          method: "GET",
          headers: { authorization: "Bearer admin-token" },
        },
        getRes
      );

      expect(getRes.getStatus()).toBe(200);
      const reloadedCadre = getRes
        .getBody()
        .profiles.find((p: any) => p.id === "cadre-2");
      expect(reloadedCadre.phone).toBe("0977666555");
      expect(reloadedCadre.position).toBe("Trưởng Khu phố kiêm Chi ủy viên");
      expect(reloadedCadre.zalo_user_id).toBe("6920129842444200396");
      expect(reloadedCadre.contact_email).toBe("trunghuy.contact@kp3.vn");
      expect(reloadedCadre.workplace).toBe("Nhà Văn hóa Khu phố 3");
      expect(reloadedCadre.address).toBe("17/A3 Đường X3, KP3");
      expect(reloadedCadre.notes).toBe("Phụ trách trực địa bàn thứ 2-6");
    });

    it("allows non-admin cadre to update own profile, rejects editing peer cadre (403), and blocks role escalation (403)", async () => {
      const mockCallerCadre = () => {
        globalThis.fetch = vi
          .fn()
          .mockResolvedValueOnce({ ok: true, json: async () => ({ id: "cadre-1" }) })
          .mockResolvedValueOnce({
            ok: true,
            json: async () => [
              {
                id: "cadre-1",
                email: "c1@kp3.vn",
                full_name: "Cán bộ 1",
                phone: "0901111111",
                role: "cadre",
                approval_status: "approved",
              },
            ],
          }) as any;
      };

      // 1. Attempting to edit ANOTHER cadre -> 403
      mockCallerCadre();
      const peerRes = createMockRes();
      await staffAdminHandler(
        {
          method: "PATCH",
          headers: { authorization: "Bearer cadre-token" },
          body: { action: "update_profile", cadreId: "admin-1", phone: "0999888777" },
        },
        peerRes
      );
      expect(peerRes.getStatus()).toBe(403);

      // 2. Attempting self-escalation via role field -> 403
      mockCallerCadre();
      const escRes = createMockRes();
      await staffAdminHandler(
        {
          method: "PATCH",
          headers: { authorization: "Bearer cadre-token" },
          body: {
            action: "update_profile",
            cadreId: "cadre-1",
            phone: "0905555666",
            role: "admin",
          },
        },
        escRes
      );
      expect(escRes.getStatus()).toBe(403);

      // 3. Invalid phone -> 400
      mockCallerCadre();
      const badPhoneRes = createMockRes();
      await staffAdminHandler(
        {
          method: "PATCH",
          headers: { authorization: "Bearer cadre-token" },
          body: { action: "update_profile", cadreId: "cadre-1", phone: "123" },
        },
        badPhoneRes
      );
      expect(badPhoneRes.getStatus()).toBe(400);

      // 4. Approved cadre updating OWN phone & supplementary notes -> 200 & peer PII stays redacted on GET
      const selfMetaStore: Record<string, any> = {
        "admin-1": {
          phone: "0825681868",
          workplace: "Chi bộ KP3 Secret",
          address: "Địa chỉ riêng Admin",
          notes: "Ghi chú nội bộ Admin",
          zaloUserId: "zalo-admin-secret",
          updatedAt: "2026-12-01T00:00:00.000Z",
        },
      };
      const rows = new Map<string, any>([
        [
          "cadre-1",
          {
            id: "cadre-1",
            email: "c1@kp3.vn",
            full_name: "Cán bộ 1",
            phone: "0901111111",
            role: "cadre",
            approval_status: "approved",
            position: "Tổ trưởng",
          },
        ],
        [
          "admin-1",
          {
            id: "admin-1",
            email: "admin@kp3.vn",
            full_name: "Bí thư Admin",
            phone: "0825681868",
            role: "admin",
            approval_status: "approved",
            position: "Bí thư Chi bộ",
          },
        ],
      ]);

      globalThis.fetch = vi.fn(async (url: string, init?: any) => {
        const method = String(init?.method || "GET").toUpperCase();
        if (url.includes("/auth/v1/user")) {
          return { ok: true, json: async () => ({ id: "cadre-1" }) } as any;
        }
        if (url.includes("/rest/v1/user_profiles")) {
          if (method === "GET") {
            const match = url.match(/id=eq\.([^&]+)/);
            if (match) {
              const row = rows.get(decodeURIComponent(match[1]));
              return { ok: true, json: async () => (row ? [row] : []) } as any;
            }
            return { ok: true, json: async () => Array.from(rows.values()) } as any;
          }
          if (method === "PATCH") {
            const match = url.match(/id=eq\.([^&]+)/);
            const id = match ? decodeURIComponent(match[1]) : "";
            const updated = { ...rows.get(id), ...JSON.parse(init.body) };
            rows.set(id, updated);
            return { ok: true, json: async () => [updated] } as any;
          }
        }
        if (url.includes("/rest/v1/portal_settings")) {
          if (method === "GET") {
            if (url.includes("key=in.")) {
              return {
                ok: true,
                json: async () => [{ key: "staff_profile_meta_v1", value: selfMetaStore }],
              } as any;
            }
            return {
              ok: true,
              json: async () => [{ value: selfMetaStore }],
            } as any;
          }
          if (method === "POST") {
            const body = JSON.parse(init.body);
            Object.assign(selfMetaStore, body.value);
            return { ok: true, json: async () => ({}) } as any;
          }
        }
        return { ok: true, json: async () => [] } as any;
      }) as any;

      const selfUpdateRes = createMockRes();
      await staffAdminHandler(
        {
          method: "PATCH",
          headers: { authorization: "Bearer cadre-token" },
          body: {
            action: "update_profile",
            cadreId: "cadre-1",
            phone: "0905555666",
            workplace: "Ban Điều hành KP3",
            notes: "Đã đổi số liên hệ trực chốt",
          },
        },
        selfUpdateRes
      );
      expect(selfUpdateRes.getStatus()).toBe(200);
      expect(selfUpdateRes.getBody().profile.phone).toBe("0905555666");
      expect(selfUpdateRes.getBody().profile.notes).toBe("Đã đổi số liên hệ trực chốt");

      // Reload as non-admin cadre: sees OWN updated fields, peer Admin's PII & supplementary fields stay redacted
      const getAsCadre = createMockRes();
      await staffAdminHandler(
        { method: "GET", headers: { authorization: "Bearer cadre-token" } },
        getAsCadre
      );
      expect(getAsCadre.getStatus()).toBe(200);
      const selfView = getAsCadre.getBody().profiles.find((p: any) => p.id === "cadre-1");
      const peerView = getAsCadre.getBody().profiles.find((p: any) => p.id === "admin-1");
      expect(selfView.phone).toBe("0905555666");
      expect(selfView.workplace).toBe("Ban Điều hành KP3");
      expect(selfView.notes).toBe("Đã đổi số liên hệ trực chốt");
      expect(peerView.phone).toBeNull();
      expect(peerView.email).toBe("");
      expect(peerView.zalo_user_id).toBeNull();
      expect(peerView.workplace).toBeNull();
      expect(peerView.address).toBeNull();
      expect(peerView.notes).toBeNull();
    });

    it("aborts PATCH update_profile with 503 if reading staff_profile_meta_v1 fails (prevents wiping other cadres)", async () => {
      let wrotePortalSettings = false;
      globalThis.fetch = vi.fn(async (url: string, init?: any) => {
        const method = String(init?.method || "GET").toUpperCase();
        if (url.includes("/auth/v1/user")) {
          return { ok: true, json: async () => ({ id: "admin-1" }) } as any;
        }
        if (url.includes("/rest/v1/user_profiles")) {
          if (method === "GET") {
            return {
              ok: true,
              json: async () => [
                {
                  id: "admin-1",
                  email: "bdhkhupho3.ap@gmail.com",
                  full_name: "Admin",
                  role: "admin",
                  approval_status: "approved",
                },
              ],
            } as any;
          }
          return {
            ok: true,
            json: async () => [{ id: "admin-1", full_name: "Admin", phone: "0909888777" }],
          } as any;
        }
        if (url.includes("/rest/v1/portal_settings")) {
          if (method === "GET") {
            return { ok: false, status: 500, json: async () => ({ message: "DB error" }) } as any;
          }
          wrotePortalSettings = true;
          return { ok: true, json: async () => ({}) } as any;
        }
        return { ok: true, json: async () => [] } as any;
      }) as any;

      const res = createMockRes();
      await staffAdminHandler(
        {
          method: "PATCH",
          headers: { authorization: "Bearer admin-token" },
          body: {
            action: "update_profile",
            cadreId: "admin-1",
            phone: "0909888777",
            notes: "Ghi chú mới",
          },
        },
        res
      );

      expect(res.getStatus()).toBe(503);
      expect(res.getBody().ok).toBe(false);
      expect(wrotePortalSettings).toBe(false);
    });
  });

  // ==========================================================================
  // 3. MULTI-ASSOCIATION CONTACT SYNC, PORTAL LEADERSHIP & ZALO LINK PHONE SYNC
  // ==========================================================================
  describe("Party/Association Multi-Role Contact & Portal Leadership Persistence", () => {
    it("syncs updated cadre phone/email/notes across all associations so deriveSystemLeadership never reverts to stale ASC_DANG phone", () => {
      // Nguyễn Trung Huy is in BOTH ASC_DANG (Chi ủy viên) and ASC_BDH (Trưởng Khu phố)
      const cloned: Association[] = structuredClone(INITIAL_ASSOCIATIONS);
      const bdh = cloned.find((a) => a.id === "ASC_BDH")!;
      const huyInBdh = bdh.members.find((m) => m.fullName.includes("Nguyễn Trung Huy"))!;

      // Simulate user editing Huy's phone, email, notes in Ban Điều hành
      const syncedAssocs = syncMemberContactAcrossAssociations(
        cloned,
        {
          fullName: huyInBdh.fullName,
          cccd: huyInBdh.cccd,
          phone: "0979123456",
          email: "huy.bdh@kp3.vn",
          notes: "SĐT trực đường dây nóng KP3",
        },
        { allowEmptyPhone: true }
      );

      // Both ASC_DANG and ASC_BDH now carry the updated phone/email/notes
      const huyInParty = syncedAssocs
        .find((a) => a.id === "ASC_DANG")!
        .members.find((m) => m.fullName.includes("Nguyễn Trung Huy"))!;
      const huyInBdhAfter = syncedAssocs
        .find((a) => a.id === "ASC_BDH")!
        .members.find((m) => m.fullName.includes("Nguyễn Trung Huy"))!;

      expect(huyInParty.phone).toBe("0979123456");
      expect(huyInBdhAfter.phone).toBe("0979123456");
      expect(huyInParty.email).toBe("huy.bdh@kp3.vn");

      const derived = deriveSystemLeadership(syncedAssocs, DEFAULT_LANDING_CONFIG.leadership || []);
      const huyLeader = derived.find((l) => l.name.includes("Nguyễn Trung Huy"))!;
      expect(huyLeader.phone).toBe("0979123456");
      expect(huyLeader.email).toBe("huy.bdh@kp3.vn");
      expect(huyLeader.notes).toBe("SĐT trực đường dây nóng KP3");
    });

    it("preserves newly added custom-role leaders and phone updates across syncPortalLeaderChangeToAssociations -> syncLandingConfigWithAssociations", () => {
      const cloned: Association[] = structuredClone(INITIAL_ASSOCIATIONS);
      const customLeader = {
        id: "LD-CUSTOM-99",
        name: "Lê Minh Hoàng",
        role: "Thành viên Ban Điều hành",
        group: "Ban Điều hành Khu phố" as const,
        scope: "Phụ trách Chuyển đổi số KP3",
        phone: "0945111222",
        isCustomPortalLeader: true,
      };

      const editedLanding: LandingConfig = {
        ...DEFAULT_LANDING_CONFIG,
        leadership: [
          ...(DEFAULT_LANDING_CONFIG.leadership || []).map((l) =>
            l.name.includes("Nguyễn Trung Huy")
              ? { ...l, phone: "0966888999" }
              : l
          ),
          customLeader,
        ],
      };

      const updatedAssocs = syncPortalLeaderChangeToAssociations(
        cloned,
        editedLanding.leadership || []
      );
      const finalLanding = syncLandingConfigWithAssociations(editedLanding, updatedAssocs);

      // 1. Custom leader MUST NOT vanish after round-trip!
      const savedCustom = finalLanding.leadership?.find((l) => l.name === "Lê Minh Hoàng");
      expect(savedCustom).toBeDefined();
      expect(savedCustom?.phone).toBe("0945111222");

      // 2. Multi-role leader phone update MUST survive (not reverted by ASC_DANG)!
      const savedHuy = finalLanding.leadership?.find((l) => l.name.includes("Nguyễn Trung Huy"));
      expect(savedHuy?.phone).toBe("0966888999");
    });

    it("link_cadre_zalo persists updated cadre phone into cadre_zalo_mapping_v1 + associations_records and returns it on get_cadre_zalo_directory reload", async () => {
      const portalStore: Record<string, any> = {};
      const assocStore: any[] = [
        {
          id: "ASC_BDH",
          name: "Ban Điều hành Khu phố 3",
          members: [
            {
              id: "M-DUNG",
              fullName: "Trần Thị Mỹ Dung",
              role: "Phó Trưởng Khu phố",
              cccd: "079185003344",
              phone: "0901000000",
            },
          ],
        },
      ];

      globalThis.fetch = vi.fn(async (url: string, init?: any) => {
        const method = String(init?.method || "GET").toUpperCase();
        if (url.includes("/auth/v1/user")) {
          return { ok: true, json: async () => ({ id: "admin-1" }) } as any;
        }
        if (url.includes("/rest/v1/user_profiles")) {
          return {
            ok: true,
            json: async () => [
              {
                id: "admin-1",
                email: "bdhkhupho3.ap@gmail.com",
                full_name: "Bí thư Quỳnh",
                role: "admin",
                approval_status: "approved",
              },
            ],
          } as any;
        }
        if (url.includes("/rest/v1/portal_settings")) {
          if (method === "GET") {
            const keyMatch = url.match(/key=eq\.([^&]+)/);
            const key = keyMatch ? decodeURIComponent(keyMatch[1]) : "";
            return {
              ok: true,
              json: async () => (portalStore[key] ? [{ value: portalStore[key] }] : []),
            } as any;
          }
          if (method === "POST") {
            const body = JSON.parse(init.body);
            portalStore[body.key] = body.value;
            return { ok: true, json: async () => ({}) } as any;
          }
        }
        if (url.includes("/rest/v1/associations_records")) {
          if (method === "GET") {
            return { ok: true, json: async () => [{ payload: assocStore }] } as any;
          }
          if (method === "PATCH") {
            const body = JSON.parse(init.body);
            assocStore.splice(0, assocStore.length, ...body.payload);
            return { ok: true, json: async () => ({}) } as any;
          }
        }
        return { ok: true, json: async () => [] } as any;
      }) as any;

      const linkRes = createMockRes();
      await notificationsHandler(
        {
          method: "POST",
          headers: { authorization: "Bearer admin-token" },
          body: {
            action: "link_cadre_zalo",
            cadreKey: "tran thi my dung",
            fullName: "Trần Thị Mỹ Dung",
            phone: "0938777888",
            role: "Trưởng Ban CTMT",
            org: "Ban Công tác Mặt trận",
            zaloUserId: "4080370657469274213",
            zaloDisplayName: "My Dung",
          },
        },
        linkRes
      );

      expect(linkRes.getStatus()).toBe(200);
      expect(linkRes.getBody().ok).toBe(true);
      // associations_records member phone & zalo fields updated!
      expect(assocStore[0].members[0].phone).toBe("0938777888");
      expect(assocStore[0].members[0].zaloUserId).toBe("4080370657469274213");
      expect(assocStore[0].members[0].isLinkedZalo).toBe(true);

      // Reload via get_cadre_zalo_directory -> updated phone survives!
      const dirRes = createMockRes();
      await notificationsHandler(
        {
          method: "POST",
          headers: { authorization: "Bearer admin-token" },
          body: { action: "get_cadre_zalo_directory" },
        },
        dirRes
      );

      expect(dirRes.getStatus()).toBe(200);
      const dung = dirRes
        .getBody()
        .cadres.find((c: any) => c.cadreKey === "tran thi my dung");
      expect(dung).toBeDefined();
      expect(dung.phone).toBe("0938777888");
      expect(dung.zaloUserId).toBe("4080370657469274213");
      expect(dung.isLinked).toBe(true);
    });
  });
});
