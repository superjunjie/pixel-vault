import { Channel, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  CoverInfo,
  CoverInspectResult,
  ExtractResult,
  HideRequest,
  HideResult,
  InspectResult,
  ProgressEvent,
  ShardScanResult,
  SourceInfo,
} from "../types";
import { basename } from "./format";

export const isTauriRuntime =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const IMAGE_EXTS = ["png", "jpg", "jpeg", "bmp", "webp"];
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function isImageFileName(name: string): boolean {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return IMAGE_EXTS.includes(ext);
}

export function readableError(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  return String(error ?? "发生未知错误");
}

export async function chooseSourcePath(kind: "file" | "directory"): Promise<string | null> {
  if (!isTauriRuntime) {
    return kind === "directory"
      ? "/Users/demo/Projects/nebula-web"
      : "/Users/demo/Documents/极光产品设计手册.pdf";
  }
  const selected = await open({
    multiple: false,
    directory: kind === "directory",
    title: kind === "directory" ? "选择要藏入的文件夹或代码仓库" : "选择要藏入的文档",
  });
  return typeof selected === "string" ? selected : null;
}

export async function chooseCoverImages(
  title = "选择一张或多张载体图片",
): Promise<string[]> {
  if (!isTauriRuntime) {
    return [
      "/Users/demo/Pictures/coastal-light.png",
      "/Users/demo/Pictures/forest-mist.png",
      "/Users/demo/Pictures/terracotta-lines.png",
    ];
  }
  const selected = await open({
    multiple: true,
    directory: false,
    title,
    filters: [{ name: "图片", extensions: IMAGE_EXTS }],
  });
  return Array.isArray(selected) ? selected : selected ? [selected] : [];
}

export async function chooseImageFolder(title = "选择图片所在文件夹"): Promise<string | null> {
  if (!isTauriRuntime) return "/Users/demo/Pictures/藏图合集";
  const selected = await open({ multiple: false, directory: true, title });
  return typeof selected === "string" ? selected : null;
}

export async function chooseOutputFolder(title: string): Promise<string | null> {
  if (!isTauriRuntime) return "/Users/demo/Desktop/PixelVault 输出";
  const selected = await open({ multiple: false, directory: true, title });
  return typeof selected === "string" ? selected : null;
}

export async function inspectSource(
  path: string,
  respectGitignore: boolean,
  includeGit: boolean,
): Promise<SourceInfo> {
  if (isTauriRuntime) {
    return invoke<SourceInfo>("inspect_source", {
      path,
      respectGitignore,
      includeGit,
    });
  }
  const isDir = !basename(path).includes(".");
  const baseSize = isDir ? 3_320_000 : 2_480_000;
  return {
    path,
    name: basename(path),
    size: isDir ? (respectGitignore && !includeGit ? baseSize : baseSize * 4) : baseSize,
    kind: isDir ? "directory" : "file",
    fileCount: isDir ? (respectGitignore && !includeGit ? 186 : 3120) : 1,
  };
}

function mockCover(path: string, seed: number): CoverInfo {
  const dims: [number, number][] = [
    [1920, 1080],
    [2048, 1024],
    [1920, 1080],
  ];
  const [width, height] = dims[seed % dims.length];
  return {
    path,
    name: basename(path),
    width,
    height,
    capacity1Bit: Math.floor((width * height * 3) / 8) - 112,
    capacity2Bit: Math.floor((width * height * 3 * 2) / 8) - 112,
  };
}

export async function inspectCovers(paths: string[]): Promise<CoverInspectResult> {
  if (isTauriRuntime) return invoke<CoverInspectResult>("inspect_covers", { paths });
  const expanded = paths.flatMap((p) =>
    isImageFileName(p)
      ? [p]
      : [
          "/Users/demo/Pictures/藏图合集/coastal-light.png",
          "/Users/demo/Pictures/藏图合集/forest-mist.png",
          "/Users/demo/Pictures/藏图合集/terracotta-lines.png",
        ],
  );
  return {
    covers: [...new Set(expanded)].map((p, i) => mockCover(p, i)),
    skippedCount: 0,
  };
}

export async function generateDemoCovers(count = 4): Promise<CoverInspectResult> {
  if (isTauriRuntime) {
    return invoke<CoverInspectResult>("generate_demo_covers", { count });
  }
  return {
    covers: Array.from({ length: count }, (_, i) =>
      mockCover(`/demo-covers/pixel-cover-${String(i + 1).padStart(2, "0")}.png`, i),
    ),
    skippedCount: 0,
  };
}

export function mockArtwork(seed: number): string {
  const palettes = [
    ["#133c38", "#45b596", "#f1bd67", "#e9efe2"],
    ["#24254c", "#7b69c2", "#ef8d73", "#f5dcaf"],
    ["#1b3150", "#3d89b8", "#8fd4c4", "#edf0dc"],
  ];
  const p = palettes[seed % palettes.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${p[0]}"/><stop offset="1" stop-color="${p[1]}"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/><circle cx="${430 - seed * 35}" cy="130" r="112" fill="${p[2]}" opacity=".88"/><path d="M0 270 Q180 ${110 + seed * 30} 360 250 T640 200 V360 H0Z" fill="${p[0]}" opacity=".72"/><path d="M0 310 Q210 200 640 290 V360 H0Z" fill="${p[3]}" opacity=".22"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export async function hidePayload(
  request: HideRequest,
  onProgress: (event: ProgressEvent) => void,
): Promise<HideResult> {
  if (isTauriRuntime) {
    const channel = new Channel<ProgressEvent>();
    channel.onmessage = onProgress;
    return invoke<HideResult>("hide_payload", { request, onProgress: channel });
  }
  onProgress({ stage: "archive", percent: 18, message: "正在压缩归档…" });
  await sleep(260);
  onProgress({ stage: "crypto", percent: 36, message: "正在派生密钥并加密分片…" });
  await sleep(260);
  onProgress({ stage: "embed", percent: 72, message: "正在嵌入像素并保存无损 PNG…" });
  await sleep(300);
  const count = 3;
  const shards = Array.from({ length: count }, (_, i) => ({
    path: `/Users/demo/Desktop/PixelVault 输出/nebula-web-pxvault/nebula-web_pxvault_00${i + 1}of003.png`,
    fileName: `nebula-web_pxvault_00${i + 1}of003.png`,
    width: 1920,
    height: 1080,
    payloadBytes: [620_000, 580_000, 310_000][i],
    fileSizeBytes: [1_840_000, 1_790_000, 980_000][i],
    embeddedBytes: [620_112, 580_112, 310_112][i],
    capacityBytes: 777_600,
    usagePercent: [79.7, 74.6, 39.9][i],
    psnrDb: [61.4, 61.1, 63.8][i],
    thumbnailDataUrl: mockArtwork(i),
    generated: i === 2,
  }));
  onProgress({ stage: "done", percent: 100, message: "全部藏图生成完毕" });
  return {
    outputDir: "/Users/demo/Desktop/PixelVault 输出/nebula-web-pxvault",
    outputImagesTotalBytes: 4_610_000,
    archiveSize: 1_510_112,
    sourceSize: 3_320_000,
    uncompressedSize: 3_320_000,
    compressionRatio: 0.455,
    fileCount: 186,
    dirCount: 36,
    skippedSymlinks: 0,
    shardCount: count,
    bitsPerChannel: request.bitsPerChannel,
    averagePsnrDb: 62.1,
    sha256: "6e7a91f3c4d8b02a9e5f174c2d6a803b41e95c10d7f4b628a3c19d50e8b27a6c",
    elapsedMs: 842,
    shards,
  };
}

export async function scanShards(paths: string[]): Promise<ShardScanResult> {
  if (isTauriRuntime) return invoke<ShardScanResult>("scan_shards", { paths });
  const shardPaths = Array.from(
    { length: 3 },
    (_, i) =>
      `/Users/demo/Downloads/nebula-web_pxvault/nebula-web_pxvault_${String(i + 1).padStart(3, "0")}of003.png`,
  );
  return {
    groups: [
      {
        groupId: "a84c9e1d2b3f4056a84c9e1d2b3f4056",
        shortId: "6e7a91f3",
        shardCount: 3,
        foundCount: 3,
        archiveSize: 1_510_112,
        complete: true,
        foundIndices: [0, 1, 2],
        missingIndices: [],
        paths: shardPaths,
      },
    ],
    scannedImages: paths.length || 4,
    ignoredImages: 0,
    ignoredPaths: [],
  };
}

export async function inspectShards(
  paths: string[],
  password: string,
  onProgress: (event: ProgressEvent) => void,
): Promise<InspectResult> {
  if (isTauriRuntime) {
    const channel = new Channel<ProgressEvent>();
    channel.onmessage = onProgress;
    return invoke<InspectResult>("inspect_shards", {
      request: { paths, password },
      onProgress: channel,
    });
  }
  onProgress({ stage: "crypto", percent: 28, message: "正在校验密码并解密分片…" });
  await sleep(320);
  onProgress({ stage: "verify", percent: 92, message: "认证通过，正在读取文件目录…" });
  await sleep(180);
  const entries = [
    { path: "nebula-web/", size: 0, isDir: true },
    { path: "nebula-web/package.json", size: 1240, isDir: false },
    { path: "nebula-web/pnpm-lock.yaml", size: 68420, isDir: false },
    { path: "nebula-web/README.md", size: 4820, isDir: false },
    { path: "nebula-web/.env.example", size: 312, isDir: false },
    { path: "nebula-web/src/main.tsx", size: 820, isDir: false },
    { path: "nebula-web/src/App.tsx", size: 12480, isDir: false },
    { path: "nebula-web/src/lib/crypto.ts", size: 3920, isDir: false },
    { path: "nebula-web/src/styles.css", size: 8140, isDir: false },
    { path: "nebula-web/public/brand-mark.svg", size: 2160, isDir: false },
    { path: "nebula-web/docs/架构说明.md", size: 9400, isDir: false },
  ];
  return {
    sessionId: "browser-preview-session",
    rootName: "nebula-web",
    archiveSize: 1_510_112,
    uncompressedSize: 3_320_000,
    fileCount: 186,
    dirCount: 36,
    skippedSymlinks: 1,
    sha256: "6e7a91f3c4d8b02a9e5f174c2d6a803b41e95c10d7f4b628a3c19d50e8b27a6c",
    entries,
    truncated: true,
    shardCount: 3,
  };
}

export async function exportSession(
  sessionId: string,
  destination: string,
  overwrite: boolean,
): Promise<ExtractResult> {
  if (isTauriRuntime) {
    return invoke<ExtractResult>("export_session", {
      sessionId,
      destination,
      overwrite,
    });
  }
  await sleep(260);
  return {
    destination,
    extractedFiles: 186,
    extractedDirs: 36,
    uncompressedSize: 3_320_000,
  };
}

export async function openPath(path: string): Promise<void> {
  if (isTauriRuntime) await invoke("open_path", { path });
}
