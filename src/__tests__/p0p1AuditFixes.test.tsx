// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import fs from "node:fs";
import path from "node:path";
import CitizenAboutKP3Section from "../components/landing/CitizenAboutKP3Section";
import CitizenLeadershipSection from "../components/landing/CitizenLeadershipSection";
import CitizenNewsSection from "../components/landing/CitizenNewsSection";
import { DEFAULT_LANDING_CONFIG } from "../components/landing/landingConstants";
import type { Business, Household, Resident } from "../types";

const ROOT_DIR = path.resolve(__dirname, "../..");

afterEach(() => {
  cleanup();
});

describe("P0 + P1 Live Chrome Audit Fixes", () => {
  it("P0.1: masks CCCD by default across PartyBranch views via maskCccd & showSensitivePii toggle", () => {
    const src = fs.readFileSync(path.join(ROOT_DIR, "src/components/PartyBranch.tsx"), "utf-8");
    expect(src).toContain("maskCccd");
    expect(src).toContain("showSensitivePii");
    expect(src).toContain("maskCccd(member.cccd, showSensitivePii)");
    expect(src).toContain("maskCccd(m.cccd, showSensitivePii)");
    expect(src).toContain("maskCccd(dec.memberCccd, showSensitivePii)");
  });

  it("P0.2: syncs live household, population, and business stats on /about to match /dashboard", () => {
    const households: Household[] = [
      { id: "h1", code: "HK-01", ownerName: "A", address: "KP3", type: "Thường trú", memberCount: 2, members: [] },
      { id: "h2", code: "TT-01", ownerName: "B", address: "KP3", type: "Tạm trú", memberCount: 1, members: [] },
    ];
    const residents: Resident[] = [
      { id: "r1", fullName: "A", gender: "Nam", birthDate: "01/01/1990", cccd: "079090000001", phone: "", status: "Thường trú", occupation: "", address: "KP3", householdId: "HK-01", relationToOwner: "Chủ hộ" },
      { id: "r2", fullName: "B", gender: "Nữ", birthDate: "01/01/1995", cccd: "079195000002", phone: "", status: "Tạm trú", occupation: "", address: "KP3", householdId: "TT-01", relationToOwner: "Chủ hộ" },
    ];
    const businesses: Business[] = [
      { id: "b1", name: "Shop 1", type: "Bán lẻ", owner: "C", phone: "", address: "KP3", licenseNumber: "1", status: "Đang hoạt động", employeeCount: 2, safetyCertified: true },
    ];

    render(
      <CitizenAboutKP3Section
        landingConfig={DEFAULT_LANDING_CONFIG}
        residents={residents}
        households={households}
        businesses={businesses}
      />
    );

    expect(screen.getByText("1 thường trú (CT01) • 1 tạm trú (CT08)")).toBeTruthy();
    expect(screen.getByText(/Đồng bộ trực tiếp \(2 hồ sơ số hóa\)/i)).toBeTruthy();
  });

  it("P0.3: hides duplicate generic Unsplash stock avatars on /leadership and shows monogram badges", () => {
    const configWithDupStock = {
      ...DEFAULT_LANDING_CONFIG,
      leadership: [
        {
          id: "LD-DUP-1",
          name: "Nguyễn Thu Phương",
          role: "Phó Trưởng Khu phố",
          group: "Ban Điều hành Khu phố" as const,
          scope: "KP3",
          avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400",
        },
      ],
    };

    const { container } = render(<CitizenLeadershipSection landingConfig={configWithDupStock} />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("P")).toBeTruthy();
  });

  it("P1.4: GovDashboardCharts fixes Donut legend gap and allows negative balance on Finance bar chart", () => {
    const chartSrc = fs.readFileSync(
      path.join(ROOT_DIR, "src/components/dashboard/GovDashboardCharts.tsx"),
      "utf-8"
    );
    expect(chartSrc).toContain("ReferenceLine");
    expect(chartSrc).toContain("hasNegativeBalance");
    expect(chartSrc).not.toContain("Math.max(0, netFundBalance)");
    expect(chartSrc).toContain("gap-3");
  });

  it("P1.6: CitizenNewsSection shows loading skeleton instead of empty state flash while hydrating", () => {
    render(
      <CitizenNewsSection
        displayNews={[]}
        onNavigateToTab={() => {}}
      />
    );
    expect(screen.getByRole("status", { name: /Đang tải danh sách bản tin/i })).toBeTruthy();
    expect(screen.queryByText(/Không tìm thấy bài viết nào khớp/i)).toBeNull();
  });

  it("P1.7: CitizenLandingPage uses identical deterministic lead-story sort as CitizenNewsSection and does not clip hero title", () => {
    const landingSrc = fs.readFileSync(
      path.join(ROOT_DIR, "src/components/CitizenLandingPage.tsx"),
      "utf-8"
    );
    expect(landingSrc).toContain("localeCompare(String(a.id");
    expect(landingSrc).not.toMatch(/font-gov-serif[^"]*line-clamp-3/);
  });
});
