// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT_DIR = path.resolve(__dirname, "../..");

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), "utf-8");
}

function getFileInputs(source: string): string[] {
  return source.match(/<input\b[^>]*type=["']file["'][^>]*>/gs) || [];
}

describe("Field Report Photo Picker (Gallery / Pre-taken Timemark + Camera)", () => {
  const DUAL_MODE_FILES = [
    "src/components/landing/CitizenReflectionSection.tsx",
    "src/page/ReportFormPage.tsx",
    "src/components/reports/ReportFormModal.tsx",
    "src/page/ReportResolvePage.tsx",
    "src/components/reports/ResolveReportModal.tsx",
  ];

  const CHAT_ATTACH_FILES = [
    "src/page/ReportDetailPage.tsx",
    "src/components/reports/ReportDetailModal.tsx",
  ];

  it("provides a gallery/library picker WITHOUT capture='environment' alongside a camera button in all 5 report upload forms", () => {
    for (const relPath of DUAL_MODE_FILES) {
      const inputs = getFileInputs(readSrc(relPath));
      expect(inputs.length, `${relPath} should have 2 file inputs (gallery + camera)`).toBe(2);

      const galleryInput = inputs.find((tag) => !/capture\s*=/.test(tag));
      const cameraInput = inputs.find((tag) => /capture=["']environment["']/.test(tag));

      expect(galleryInput, `${relPath} must have a gallery picker without capture`).toBeTruthy();
      expect(galleryInput, `${relPath} gallery picker should allow multiple selection`).toMatch(/\bmultiple\b/);
      expect(cameraInput, `${relPath} should keep a dedicated camera capture input`).toBeTruthy();
    }
  });

  it("removes forced capture='environment' from report chat attachment pickers so saved Timemark photos can be attached", () => {
    for (const relPath of CHAT_ATTACH_FILES) {
      const inputs = getFileInputs(readSrc(relPath));
      expect(inputs.length, `${relPath} should have a file input`).toBeGreaterThanOrEqual(1);
      for (const tag of inputs) {
        expect(tag, `${relPath} must not force capture='environment'`).not.toMatch(/capture\s*=/);
        expect(tag, `${relPath} should allow multiple selection`).toMatch(/\bmultiple\b/);
      }
    }
  });
});
