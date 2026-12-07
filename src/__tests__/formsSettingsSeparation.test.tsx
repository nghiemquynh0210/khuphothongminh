// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import fs from "node:fs";
import path from "node:path";
import AdministrativeForms from "../components/AdministrativeForms";
import SettingsAndPermissions from "../components/SettingsAndPermissions";

describe("Forms vs Settings module separation regression", () => {
  it("renders AdministrativeForms standalone without Settings header or sub-tabs", () => {
    render(
      <AdministrativeForms
        currentUser={{ role: "canbo", fullName: "Quản trị viên KP3" }}
      />
    );

    expect(screen.getByText(/Kho Biểu mẫu Hành chính/i)).toBeTruthy();
    expect(screen.queryByText(/Cấu hình & Phân quyền Hệ thống/i)).toBeNull();
    expect(screen.queryByText(/Zalo OA & Tự động/i)).toBeNull();
    expect(screen.queryByText(/Nhật ký kiểm toán/i)).toBeNull();
  });

  it("never embeds AdministrativeForms inside SettingsAndPermissions and redirects legacy defaultSubTab='forms'", () => {
    const onNavigate = vi.fn();
    render(
      <SettingsAndPermissions
        defaultSubTab="forms"
        isAdmin={true}
        pendingRegistrations={[]}
        onApproveRegistration={() => {}}
        onRejectRegistration={() => {}}
        residentPermissions={{}}
        onTogglePermission={() => {}}
        onNavigate={onNavigate}
        currentUser={{ role: "canbo", fullName: "Quản trị viên KP3" }}
      />
    );

    expect(onNavigate).toHaveBeenCalledWith("forms");
    expect(screen.getByText(/Cấu hình & Phân quyền Hệ thống/i)).toBeTruthy();
    expect(screen.queryByText(/Kho Biểu mẫu Hành chính/i)).toBeNull();
  });

  it("wires activeTab === 'forms' directly to AdministrativeForms and gives it a dedicated page title in App.tsx", () => {
    const appSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/App.tsx"),
      "utf-8"
    );

    expect(appSource).toContain('case "forms": return "Kho Biểu mẫu Hành chính";');
    expect(appSource).not.toContain('defaultSubTab="forms"');
    expect(appSource).toMatch(
      /activeTab === "forms" &&\s*\(\s*<AdministrativeForms/
    );
  });
});
