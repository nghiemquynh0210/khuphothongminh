// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import Pagination from "../components/Pagination";
import PartyBranch from "../components/PartyBranch";
import type { Association } from "../types";

const buildMockAssociation = (memberCount: number): Association => ({
  id: "ASC_TEST",
  name: "Chi hội Test Phân trang",
  category: "Đoàn thể nhân dân",
  description: "Chi hội kiểm thử phân trang 10-20-30-50-100",
  leaderName: "Hội viên Số 01",
  leaderCccd: "079090000001",
  members: Array.from({ length: memberCount }, (_, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    return {
      id: `MEM-${num}`,
      cccd: `07909000${String(idx + 1).padStart(4, "0")}`,
      fullName: `Hội viên Số ${num}`,
      phone: `0901000${String(idx + 1).padStart(3, "0")}`,
      address: `${idx + 1} Đường KP3`,
      birthDate: "01/01/1990",
      role: idx === 0 ? "Chi hội trưởng" : idx === 1 ? "Chi hội phó" : "Hội viên",
      joinedDate: "01/01/2023",
    };
  }),
});

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe("Pagination page-size selector", () => {
  it("renders page-size selector even when totalPages <= 1 so users can scale down from 100", () => {
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();

    render(
      <Pagination
        id="test-pagination"
        currentPage={1}
        totalItems={25}
        itemsPerPage={100}
        pageSizeOptions={[10, 20, 30, 50, 100]}
        itemLabel="hội viên"
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    );

    const select = screen.getByLabelText("Số dòng mỗi trang") as HTMLSelectElement;
    expect(select.value).toBe("100");
    expect(screen.getByText(/Hiển thị tất cả/i).textContent).toContain("25 hội viên");

    fireEvent.change(select, { target: { value: "20" } });
    expect(onPageSizeChange).toHaveBeenCalledWith(20);
  });

  it("styles active page button in Official Navy (#0B3B70) and calls onPageChange", () => {
    const onPageChange = vi.fn();

    render(
      <Pagination
        id="test-pagination-multi"
        currentPage={1}
        totalItems={45}
        itemsPerPage={20}
        pageSizeOptions={[10, 20, 30, 50, 100]}
        itemLabel="hội viên"
        onPageChange={onPageChange}
        onPageSizeChange={vi.fn()}
      />
    );

    const page1Btn = screen.getByRole("button", { name: "1" });
    expect(page1Btn.className).toContain("bg-[#0B3B70]");

    const page2Btn = screen.getByRole("button", { name: "2" });
    fireEvent.click(page2Btn);
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});

describe("PartyBranch member pagination (10 - 20 - 30 - 50 - 100)", () => {
  it("defaults to 20 items per page, keeps continuous STT across pages, supports page-size changes, and resets on search", () => {
    const mockAssoc = buildMockAssociation(45);

    render(
      <PartyBranch
        residents={[]}
        partyMembers={[]}
        associations={[mockAssoc]}
        selectedAssociationId="ASC_TEST"
        onAssociationsChange={vi.fn()}
      />
    );

    // Default page size is 20 -> Member 01..20 visible, Member 21 not visible
    expect(screen.getAllByText("Hội viên Số 01").length).toBeGreaterThan(0);
    expect(screen.getByText("Hội viên Số 20")).toBeTruthy();
    expect(screen.queryByText("Hội viên Số 21")).toBeNull();

    // Switch to Table view to verify continuous STT across pages
    fireEvent.click(screen.getByTitle("Hiển thị dạng bảng (Table)"));
    const firstPageRows = screen.getAllByTitle(/Nhấp để mở thông tin chi tiết:/);
    expect(firstPageRows).toHaveLength(20);
    expect(within(firstPageRows[0]).getByText("1")).toBeTruthy();
    expect(within(firstPageRows[19]).getByText("20")).toBeTruthy();

    // Navigate to page 2 -> STT 21..40
    const pagination = document.getElementById("party-members-pagination")!;
    fireEvent.click(within(pagination).getByRole("button", { name: "2" }));
    const secondPageRows = screen.getAllByTitle(/Nhấp để mở thông tin chi tiết:/);
    expect(secondPageRows).toHaveLength(20);
    expect(within(secondPageRows[0]).getByText("21")).toBeTruthy();
    expect(within(secondPageRows[19]).getByText("40")).toBeTruthy();
    expect(screen.queryByTitle("Nhấp để mở thông tin chi tiết: Hội viên Số 01")).toBeNull();

    // Change inline page size to 10 -> resets to page 1 with 10 rows and persists in localStorage
    const inlineSelect = screen.getByLabelText("Số hội viên mỗi trang") as HTMLSelectElement;
    fireEvent.change(inlineSelect, { target: { value: "10" } });
    expect(window.localStorage.getItem("kp3_party_member_page_size")).toBe("10");
    const tenRows = screen.getAllByTitle(/Nhấp để mở thông tin chi tiết:/);
    expect(tenRows).toHaveLength(10);
    expect(within(tenRows[0]).getByText("1")).toBeTruthy();

    // Go to page 2 then search -> resets back to page 1
    fireEvent.click(within(document.getElementById("party-members-pagination")!).getByRole("button", { name: "2" }));
    expect(screen.getByText("Hội viên Số 11")).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText("Lọc thành viên..."), { target: { value: "Số 03" } });
    expect(screen.getByText("Hội viên Số 03")).toBeTruthy();
    expect(screen.queryByText("Hội viên Số 11")).toBeNull();

    // Clear search and change to 50 -> all 45 rows shown, selector remains accessible
    fireEvent.change(screen.getByPlaceholderText("Lọc thành viên..."), { target: { value: "" } });
    fireEvent.change(inlineSelect, { target: { value: "50" } });
    expect(screen.getAllByTitle(/Nhấp để mở thông tin chi tiết:/)).toHaveLength(45);
    expect(screen.getByLabelText("Số dòng mỗi trang")).toBeTruthy();
  });

  it("shows a gentle hint in Card view when pageSize >= 50 and switches to Table on click", () => {
    const mockAssoc = buildMockAssociation(45);
    window.localStorage.setItem("kp3_party_member_page_size", "50");

    render(
      <PartyBranch
        residents={[]}
        partyMembers={[]}
        associations={[mockAssoc]}
        selectedAssociationId="ASC_TEST"
        onAssociationsChange={vi.fn()}
      />
    );

    const switchBtn = screen.getByRole("button", { name: "Chuyển sang Bảng" });
    expect(switchBtn).toBeTruthy();
    fireEvent.click(switchBtn);
    expect(screen.queryByRole("button", { name: "Chuyển sang Bảng" })).toBeNull();
    expect(screen.getAllByTitle(/Nhấp để mở thông tin chi tiết:/)).toHaveLength(45);
  });
});
