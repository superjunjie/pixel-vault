export interface CoverInfo {
  path: string;
  name: string;
  width: number;
  height: number;
  capacity1Bit: number;
  capacity2Bit: number;
}

export interface CoverInspectResult {
  covers: CoverInfo[];
  skippedCount: number;
}

export interface SourceInfo {
  path: string;
  name: string;
  size: number;
  kind: "file" | "directory";
  fileCount: number;
}

export interface HideRequest {
  sourcePath: string;
  coverPaths: string[];
  outputDir: string;
  password: string;
  bitsPerChannel: number;
  maxShardMb: number | null;
  kdfProfile: number;
  respectGitignore: boolean;
  includeGit: boolean;
  autoGenerateCovers: boolean;
}

export interface ShardOutput {
  path: string;
  fileName: string;
  width: number;
  height: number;
  payloadBytes: number;
  fileSizeBytes: number;
  embeddedBytes: number;
  capacityBytes: number;
  usagePercent: number;
  psnrDb: number;
  thumbnailDataUrl: string;
  generated: boolean;
}

export interface HideResult {
  outputDir: string;
  outputImagesTotalBytes: number;
  archiveSize: number;
  sourceSize: number;
  uncompressedSize: number;
  compressionRatio: number;
  fileCount: number;
  dirCount: number;
  skippedSymlinks: number;
  shardCount: number;
  bitsPerChannel: number;
  averagePsnrDb: number;
  sha256: string;
  elapsedMs: number;
  shards: ShardOutput[];
}

export interface ShardGroupInfo {
  groupId: string;
  shortId: string;
  shardCount: number;
  foundCount: number;
  archiveSize: number;
  complete: boolean;
  foundIndices: number[];
  missingIndices: number[];
  paths: string[];
}

export interface ShardScanResult {
  groups: ShardGroupInfo[];
  scannedImages: number;
  ignoredImages: number;
  ignoredPaths: string[];
}

export interface EntryPreview {
  path: string;
  size: number;
  isDir: boolean;
}

export interface InspectResult {
  sessionId: string;
  rootName: string;
  archiveSize: number;
  uncompressedSize: number;
  fileCount: number;
  dirCount: number;
  skippedSymlinks: number;
  sha256: string;
  entries: EntryPreview[];
  truncated: boolean;
  shardCount: number;
}

export interface ExtractResult {
  destination: string;
  extractedFiles: number;
  extractedDirs: number;
  uncompressedSize: number;
}

export interface ProgressEvent {
  stage: string;
  percent: number;
  message: string;
}

export type AppTab = "hide" | "extract" | "guide";
