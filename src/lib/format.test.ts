import { describe, expect, it } from "vitest";
import {
  buildTreeRows,
  estimateArchiveBytes,
  formatBytes,
  formatDiskBytes,
  passwordStrength,
  shortMiddle,
} from "./format";

describe("format helpers", () => {
  it("formats byte units and truncates long strings in the middle", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("1.50 KB");
    expect(formatBytes(1024 * 1024 * 3)).toBe("3.00 MB");
    const short = shortMiddle("abcdefghijklmnop", 10);
    expect(short).toHaveLength(10);
    expect(short).toContain("…");
  });

  it("scores weak and strong passwords distinctly", () => {
    expect(passwordStrength("123456").score).toBe(1);
    expect(passwordStrength("short").score).toBeLessThanOrEqual(1);
    expect(passwordStrength("correct horse battery staple 2026!").score).toBe(4);
  });

  it("builds directory-first tree rows from flat archive paths", () => {
    const rows = buildTreeRows([
      { path: "repo/readme.md", size: 100, isDir: false },
      { path: "repo/src/lib.rs", size: 40, isDir: false },
      { path: "repo/src/", size: 0, isDir: true },
      { path: "repo/assets/logo.svg", size: 20, isDir: false },
    ]);
    expect(rows.map((r) => [r.name, r.depth, r.isDir])).toEqual([
      ["repo", 0, true],
      ["assets", 1, true],
      ["logo.svg", 2, false],
      ["src", 1, true],
      ["lib.rs", 2, false],
      ["readme.md", 1, false],
    ]);
  });

  it("does not assume already compressed formats shrink much", () => {
    expect(estimateArchiveBytes(1000, "file", "archive.zip")).toBe(990);
    expect(estimateArchiveBytes(1000, "directory", "repo")).toBe(580);
  });

  it("formats disk file sizes using Finder decimal MB", () => {
    expect(formatDiskBytes(3_750_000)).toBe("3.8 MB");
    expect(formatDiskBytes(3_740_000)).toBe("3.7 MB");
    expect(formatDiskBytes(26_200_000)).toBe("26.2 MB");
  });
});
