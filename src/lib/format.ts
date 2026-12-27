import type { EntryPreview } from "../types";

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  const digits = index === 0 ? 0 : value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits)} ${units[index]}`;
}

/** Decimal units matching macOS Finder's displayed MB/GB sizes. */
export function formatDiskBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1000) return `${Math.round(bytes)} B`;
  if (bytes < 1_000_000) {
    const kb = bytes / 1000;
    return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  }
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
}

export function basename(path: string): string {
  const normalized = path.replace(/\\/g, "/").replace(/\/+$/, "");
  return normalized.split("/").pop() || normalized;
}

export function parentPath(path: string): string {
  const normalized = path.replace(/\\/g, "/").replace(/\/+$/, "");
  const idx = normalized.lastIndexOf("/");
  return idx > 0 ? normalized.slice(0, idx) : "/";
}

export function shortMiddle(text: string, max = 44): string {
  if (text.length <= max) return text;
  const head = Math.ceil((max - 1) * 0.45);
  const tail = max - head - 1;
  return `${text.slice(0, head)}…${text.slice(-tail)}`;
}

export interface PasswordScore {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  hint: string;
}

export function passwordStrength(password: string): PasswordScore {
  if (!password) {
    return {
      score: 0,
      label: "未设置",
      hint: "建议使用 12 位以上的随机密码或 5 个以上词的口令短语",
    };
  }
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (password.length >= 16) score++;
  const classes = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
  if (classes >= 3) score++;
  else if (classes === 1 && password.length < 16) score = Math.max(1, score - 1);
  const lowered = password.toLowerCase();
  if (/^(password|123456|qwerty|iloveyou|letmein)/.test(lowered) || /(.)\1{3,}/.test(password)) {
    score = Math.min(score, 1);
  }
  const normalized = Math.min(4, Math.max(1, score)) as 0 | 1 | 2 | 3 | 4;
  const labels = ["未设置", "偏弱", "一般", "良好", "很强"] as const;
  const hints = [
    "",
    "容易被字典或暴力破解，请增加长度",
    "可以使用，但建议混入更多词组或随机字符",
    "强度不错，适合一般敏感资料",
    "抗离线暴力破解能力强，请妥善备份密码",
  ];
  return { score: normalized, label: labels[normalized], hint: hints[normalized] };
}

export function estimateArchiveBytes(
  sourceSize: number,
  kind: "file" | "directory",
  fileName: string,
): number {
  if (kind === "file") {
    const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
    const alreadyCompressed = [
      "zip",
      "gz",
      "7z",
      "rar",
      "png",
      "jpg",
      "jpeg",
      "webp",
      "mp4",
      "mov",
      "mp3",
      "pdf",
    ].includes(ext);
    return Math.round(sourceSize * (alreadyCompressed ? 0.99 : 0.65));
  }
  return Math.round(sourceSize * 0.58);
}

export interface TreeRow {
  key: string;
  name: string;
  depth: number;
  isDir: boolean;
  size: number;
}

interface MutableNode {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  children: Map<string, MutableNode>;
}

export function buildTreeRows(entries: EntryPreview[]): TreeRow[] {
  const root: MutableNode = { name: "", path: "", isDir: true, size: 0, children: new Map() };
  for (const entry of entries) {
    const parts = entry.path.replace(/\/$/, "").split("/").filter(Boolean);
    let current = root;
    parts.forEach((part, index) => {
      const nextPath = current.path ? `${current.path}/${part}` : part;
      let next = current.children.get(part);
      if (!next) {
        next = {
          name: part,
          path: nextPath,
          isDir: index < parts.length - 1 || entry.isDir,
          size: index === parts.length - 1 ? entry.size : 0,
          children: new Map(),
        };
        current.children.set(part, next);
      } else if (index === parts.length - 1) {
        next.isDir = next.isDir || entry.isDir;
        next.size = entry.size;
      }
      current = next;
    });
  }

  const rows: TreeRow[] = [];
  const visit = (node: MutableNode, depth: number) => {
    const sorted = [...node.children.values()].sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const child of sorted) {
      rows.push({ key: child.path, name: child.name, depth, isDir: child.isDir, size: child.size });
      if (child.isDir) visit(child, depth + 1);
    }
  };
  visit(root, 0);
  return rows;
}
