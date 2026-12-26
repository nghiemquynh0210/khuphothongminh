// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import PartyMemberFormPage, {
  applyMembersBatchToAssociations,
} from "../page/PartyMemberFormPage";
import type { Association, AssociationMember, Resident } from "../types";

afterEach(() => {
  cleanup();
});

const SAMPLE_ASSOCIATIONS: Association[] = [
  {
    id: "ASC_PN",
    name: "Chi hội Phụ nữ Khu phố 3",
    category: "Chính trị - Xã hội",
    description: "Chi hội phụ nữ địa bàn",
    leaderName: "Trần Thị Lan",
    leaderCccd: "079180000001",
    members: [
      {
        id: "mem-existing-1",
        fullName: "Trần Thị Lan",
        cccd: "079180000001",
        role: "Chi hội trưởng",
        phone: "0901000001",
      },
    ],
  },
];

const SAMPLE_RESIDENTS: Resident[] = [
  {
    id: "res-1",
    fullName: "Nguyễn Thị Hoa",
    cccd: "079190000011",
    phone: "0902000011",
    gender: "Nữ",
    birthDate: "10/05/1990",
    address: "12 Lương Định Của",
    householdId: "HK-01",
    occupation: "Giáo viên",
    relationToOwner: "Chủ hộ",
    status: "Thường trú",
  },
  {
    id: "res-2",
    fullName: "Lê Thị Mai",
    cccd: "079192000022",
    phone: "0902000022",
    gender: "Nữ",
    birthDate: "22/08/1992",
    address: "18 Lương Định Của",
    householdId: "HK-02",
    occupation: "Kế toán",
    relationToOwner: "Chủ hộ",
    status: "Thường trú",
  },
];

describe("PartyMemberFormPage — Batch Member Admission", () => {
  it("applyMembersBatchToAssociations adds multiple new members atomically without overwriting each other", () => {
    const newMembers: AssociationMember[] = [
      {
        id: "m-1",
        fullName: "Nguyễn Thị Hoa",
        cccd: "079190000011",
        role: "Hội viên",
        phone: "0902000011",
        decisionNumber: "QĐ-15/PN",
        decisionDate: "26/12/2026",
      },
      {
        id: "m-2",
        fullName: "Lê Thị Mai",
        cccd: "079192000022",
        role: "Hội viên nòng cốt",
        phone: "0902000022",
        decisionNumber: "QĐ-15/PN",
        decisionDate: "26/12/2026",
      },
    ];

    const updated = applyMembersBatchToAssociations(
      SAMPLE_ASSOCIATIONS,
      "ASC_PN",
      newMembers
    );
    const members = updated[0].members;

    expect(members).toHaveLength(3);
    expect(members.map((m) => m.cccd)).toContain("079180000001");
    expect(members.map((m) => m.cccd)).toContain("079190000011");
    expect(members.map((m) => m.cccd)).toContain("079192000022");
    expect(members.find((m) => m.cccd === "079190000011")?.decisionNumber).toBe("QĐ-15/PN");
    expect(members.find((m) => m.cccd === "079192000022")?.decisionNumber).toBe("QĐ-15/PN");
  });

  it("allows selecting multiple residents from CSDL, adding manual row, and submitting them in a single batch", () => {
    const onAddMembersBatch = vi.fn();
    const onSavedBatch = vi.fn();

    render(
      <PartyMemberFormPage
        mode="create"
        assocId="ASC_PN"
        associations={SAMPLE_ASSOCIATIONS}
        residents={SAMPLE_RESIDENTS}
        onAddMembersBatch={onAddMembersBatch}
        onSavedBatch={onSavedBatch}
      />
    );

    // Switch to batch admission tab
    fireEvent.click(screen.getByRole("tab", { name: /Thêm nhiều hội viên cùng lúc/i }));

    // Search residents and select both without closing the picker
    const searchInput = screen.getByPlaceholderText(/Nhập họ tên, số CCCD hoặc SĐT cư dân để chọn nhiều người/i);
    fireEvent.change(searchInput, { target: { value: "Thị" } });

    fireEvent.click(screen.getByText("Nguyễn Thị Hoa"));
    fireEvent.click(screen.getByText("Lê Thị Mai"));

    // Add shared decision number
    fireEvent.change(screen.getByPlaceholderText("Ví dụ: QĐ-08/UBND-KP3"), {
      target: { value: "QĐ-20/2026-PN" },
    });

    // Submit batch
    fireEvent.click(screen.getByRole("button", { name: /Lưu & Bổ nhiệm 2 Hội viên/i }));

    expect(onAddMembersBatch).toHaveBeenCalledTimes(1);
    const [assocIdArg, membersArg] = onAddMembersBatch.mock.calls[0];
    expect(assocIdArg).toBe("ASC_PN");
    expect(membersArg).toHaveLength(2);
    expect(membersArg[0].cccd).toBe("079190000011");
    expect(membersArg[1].cccd).toBe("079192000022");
    expect(membersArg[0].decisionNumber).toBe("QĐ-20/2026-PN");
    expect(membersArg[1].decisionNumber).toBe("QĐ-20/2026-PN");
    expect(onSavedBatch).toHaveBeenCalledTimes(1);
  });

  it("blocks batch submission when duplicate CCCDs exist in the draft list", () => {
    const onAddMembersBatch = vi.fn();

    render(
      <PartyMemberFormPage
        mode="create"
        assocId="ASC_PN"
        associations={SAMPLE_ASSOCIATIONS}
        residents={SAMPLE_RESIDENTS}
        onAddMembersBatch={onAddMembersBatch}
      />
    );

    fireEvent.click(screen.getByRole("tab", { name: /Thêm nhiều hội viên cùng lúc/i }));
    fireEvent.click(screen.getByRole("button", { name: /Thêm dòng nhập tay/i }));
    fireEvent.click(screen.getByRole("button", { name: /Thêm dòng nhập tay/i }));

    const nameInputs = screen.getAllByPlaceholderText("Nguyễn Văn A");
    const cccdInputs = screen.getAllByPlaceholderText("12 chữ số");

    fireEvent.change(nameInputs[0], { target: { value: "Trần Văn B" } });
    fireEvent.change(cccdInputs[0], { target: { value: "079195000099" } });
    fireEvent.change(nameInputs[1], { target: { value: "Trần Văn C" } });
    fireEvent.change(cccdInputs[1], { target: { value: "079195000099" } });

    fireEvent.click(screen.getByRole("button", { name: /Lưu & Bổ nhiệm 2 Hội viên/i }));

    expect(onAddMembersBatch).not.toHaveBeenCalled();
    expect(screen.getByText(/bị trùng trong danh sách/i)).toBeTruthy();
  });
});
