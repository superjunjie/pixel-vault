import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  File,
  FileArchive,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  Images,
  Layers,
  Lock,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
} from "lucide-react";
import type {
  ExtractResult,
  InspectResult,
  ProgressEvent,
  ShardGroupInfo,
  ShardScanResult,
} from "../types";
import {
  chooseCoverImages,
  chooseImageFolder,
  chooseOutputFolder,
  exportSession,
  inspectShards,
  isTauriRuntime,
  openPath,
  readableError,
  scanShards,
} from "../lib/api";
import { buildTreeRows, formatBytes, shortMiddle } from "../lib/format";
import {
  CopyButton,
  ErrorBanner,
  PasswordField,
  ProgressBox,
  SectionCard,
} from "./Shared";
import type { NativeDrop } from "./HidePanel";

export function ExtractPanel({
  nativeDrop,
  active,
}: {
  nativeDrop: NativeDrop | null;
  active: boolean;
}) {
  const [candidatePaths, setCandidatePaths] = useState<string[]>([]);
  const [scan, setScan] = useState<ShardScanResult | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [outputDir, setOutputDir] = useState("");
  const [overwrite, setOverwrite] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<ProgressEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inspected, setInspected] = useState<InspectResult | null>(null);
  const [exported, setExported] = useState<ExtractResult | null>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const handledDropSeq = useRef(0);

  const runScan = async (paths: string[], preferredGroup?: string) => {
    setScanBusy(true);
    setError(null);
    try {
      const result = await scanShards(paths);
      setScan(result);
      const target =
        result.groups.find((g) => g.groupId === (preferredGroup ?? selectedGroupId)) ??
        result.groups[0] ??
        null;
      setSelectedGroupId(target?.groupId ?? null);
      setInspected(null);
      setExported(null);
    } catch (err) {
      setError(readableError(err));
    } finally {
      setScanBusy(false);
    }
  };

  const addCandidates = async (paths: string[]) => {
    if (!paths.length) return;
    const next = [...new Set([...candidatePaths, ...paths])];
    setCandidatePaths(next);
    await runScan(next);
  };

  useEffect(() => {
    if (!nativeDrop || nativeDrop.seq === handledDropSeq.current) return;
    handledDropSeq.current = nativeDrop.seq;
    if (!active || !nativeDrop.paths.length) return;
    void addCandidates(nativeDrop.paths);
    // Event payload identity is the sole trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nativeDrop, active]);

  const group: ShardGroupInfo | null =
    scan?.groups.find((g) => g.groupId === selectedGroupId) ?? scan?.groups[0] ?? null;

  const pickImages = async () => {
    const paths = await chooseCoverImages("选择藏图分片（可多选）");
    await addCandidates(paths);
  };

  const pickFolder = async () => {
    const folder = await chooseImageFolder("选择藏图所在文件夹");
    if (folder) await addCandidates([folder]);
  };

  const pickDestination = async () => {
    const folder = await chooseOutputFolder("选择还原文件导出位置");
    if (folder) setOutputDir(folder);
  };

  const decryptPreview = async () => {
    if (!group || !group.complete) return;
    if (!password) return setError("请输入这组藏图的加密密码。");
    setBusy(true);
    setError(null);
    setExported(null);
    setProgress({ stage: "start", percent: 1, message: "准备解密…" });
    try {
      const result = await inspectShards(group.paths, password, setProgress);
      setInspected(result);
      setProgress(null);
    } catch (err) {
      setError(readableError(err));
      setProgress(null);
    } finally {
      setBusy(false);
    }
  };

  const doExport = async () => {
    if (!inspected) return;
    if (!outputDir) return setError("请先选择导出到哪个文件夹。");
    setBusy(true);
    setError(null);
    try {
      const result = await exportSession(inspected.sessionId, outputDir, overwrite);
      setExported(result);
    } catch (err) {
      setError(readableError(err));
    } finally {
      setBusy(false);
    }
  };

  const loadBrowserDemo = async () => {
    const demoPaths = Array.from(
      { length: 4 },
      (_, i) => `/Users/demo/Downloads/aurora_pxvault_${i + 1}.png`,
    );
    setCandidatePaths(demoPaths);
    await runScan(demoPaths);
    setPassword("pixel vault · aurora 2026");
    setOutputDir("/Users/demo/Desktop/还原输出");
  };

  const resetAll = () => {
    setCandidatePaths([]);
    setScan(null);
    setSelectedGroupId(null);
    setInspected(null);
    setExported(null);
    setPassword("");
    setError(null);
  };

  const treeRows = inspected ? buildTreeRows(inspected.entries).slice(0, 180) : [];

  return (
    <div className="workspace-grid" data-testid="extract-panel">
      <div className="workflow-column">
        <div className="page-heading">
          <div>
            <span className="eyebrow">EXTRACT PAYLOAD · 像素还原台</span>
            <h1>从图片里找回文件</h1>
            <p>可以乱序、分批或整文件夹导入；自动识别同组藏图，先验明正身再落盘。</p>
          </div>
          {isTauriRuntime ? (
            <span className="local-badge"><ShieldCheck size={14} />仅在本机内存解密</span>
          ) : (
            <button type="button" className="demo-badge" onClick={loadBrowserDemo} data-testid="extract-demo">
              <Sparkles size={14} />界面预览模式 · 载入示例藏图
            </button>
          )}
        </div>

        <ErrorBanner message={error} onClose={() => setError(null)} />

        <SectionCard
          step="01"
          title="放入藏图分片"
          subtitle="可以只选其中一张再扫文件夹，或直接丢进整个存放目录"
          action={
            (candidatePaths.length > 0 || scan) && (
              <button type="button" className="text-btn small" onClick={resetAll} disabled={busy}>
                <Trash2 size={14} />全部清除
              </button>
            )
          }
        >
          <div ref={dropRef} className="native-drop-target">
            <div className="cover-dropzone extract-drop">
              <div className="cover-drop-copy">
                <div className="cover-drop-icon"><ScanLine size={23} /></div>
                <div>
                  <strong>{scanBusy ? "正在扫描像素头与自动分组…" : "拖入藏图 PNG，或整个藏图文件夹"}</strong>
                  <span>普通照片会自动跳过；如果混入其他组藏图，也能按分组切换</span>
                </div>
              </div>
              <div className="button-cluster">
                <button type="button" className="btn btn-secondary btn-small" onClick={pickImages} disabled={scanBusy || busy} data-testid="extract-pick-images">
                  <ImageIcon size={14} />选藏图
                </button>
                <button type="button" className="btn btn-ghost btn-small" onClick={pickFolder} disabled={scanBusy || busy} data-testid="extract-pick-folder">
                  <FolderOpen size={14} />选所在文件夹
                </button>
              </div>
            </div>
          </div>

          {scan && (
            <div className="scan-meta-row">
              <span>已扫描 {scan.scannedImages} 张图片</span>
              <span>识别到 {scan.groups.length} 组藏图</span>
              {scan.ignoredImages > 0 && <span>自动忽略 {scan.ignoredImages} 张非藏图</span>}
            </div>
          )}

          {scan && scan.groups.length === 0 && (
            <div className="empty-hint-box">
              <Images size={22} />
              <div>
                <strong>这些图片里没有像素密匣数据</strong>
                <p>藏图必须保持 PNG 像素未被修改。如果你把图片发去了聊天软件并压缩过，请回到发送设备重新导出原文件。</p>
              </div>
            </div>
          )}

          {scan && scan.groups.length > 0 && (
            <div className="group-list" role="radiogroup" aria-label="藏图分组">
              {scan.groups.map((item) => {
                const active = group?.groupId === item.groupId;
                return (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={active}
                    key={item.groupId}
                    className={`group-card ${active ? "active" : ""}`}
                    onClick={() => {
                      setSelectedGroupId(item.groupId);
                      setInspected(null);
                      setExported(null);
                    }}
                    data-testid={`group-${item.shortId}`}
                  >
                    <div className="group-radio"><span /></div>
                    <div className="group-main">
                      <div className="group-title-row">
                        <strong>藏图组 #{item.shortId}</strong>
                        <span className={`status-pill ${item.complete ? "ok" : "warn"}`}>
                          {item.complete ? "分片齐全" : `还缺 ${item.missingIndices.length} 张`}
                        </span>
                      </div>
                      <div className="group-sub-row">
                        <span>已找到 {item.foundCount} / {item.shardCount} 张</span>
                        <span>压缩包 {formatBytes(item.archiveSize)}</span>
                      </div>
                      {!item.complete && item.missingIndices.length > 0 && (
                        <div className="missing-list">
                          缺少编号：
                          {item.missingIndices.slice(0, 16).map((i) => (
                            <em key={i}>{i + 1}</em>
                          ))}
                          {item.missingIndices.length > 16 && `…共 ${item.missingIndices.length} 张`}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </SectionCard>

        <SectionCard
          step="02"
          title="验证密码并预览目录"
          subtitle="先解密到内存检查文件列表，确认无误后再写入磁盘"
        >
          <div className="password-decrypt-row">
            <PasswordField
              value={password}
              onChange={setPassword}
              label="藏图密码"
              placeholder="输入生成藏图时设置的密码"
              testId="extract-password"
            />
            <button
              type="button"
              className="btn btn-primary decrypt-btn"
              onClick={decryptPreview}
              disabled={busy || !group?.complete || !password}
              data-testid="extract-submit"
            >
              <Unlock size={16} />
              {busy && !inspected ? "正在解密…" : "解密并预览"}
            </button>
          </div>
          {group && !group.complete && (
            <p className="warning-callout">
              <AlertCircle size={15} />当前分片不全，缺少的编号已在上方标出。补齐同一目录中的 PNG 后重新添加即可。
            </p>
          )}
          <ProgressBox progress={progress} />

          {inspected && (
            <div className="preview-panel" data-testid="inspect-result">
              <div className="preview-head">
                <div className="preview-folder-icon"><FileArchive size={22} /></div>
                <div>
                  <div className="preview-title-line">
                    <strong>{inspected.rootName}</strong>
                    <span className="verified-pill"><ShieldCheck size={12} />AEAD 认证通过</span>
                  </div>
                  <p>
                    {inspected.fileCount} 个文件 · {inspected.dirCount} 个目录 · 解压后 {formatBytes(inspected.uncompressedSize)} · 由 {inspected.shardCount} 张图重组
                  </p>
                </div>
              </div>
              <div className="file-tree" role="tree" aria-label="还原文件列表">
                {treeRows.map((row) => (
                  <div className="tree-row" key={row.key} style={{ paddingLeft: `${row.depth * 18 + 14}px` }}>
                    {row.isDir ? <Folder size={14} className="folder-glyph" /> : <File size={14} className="file-glyph" />}
                    <span className="tree-name">{row.name}</span>
                    {!row.isDir && <span className="tree-size">{formatBytes(row.size)}</span>}
                  </div>
                ))}
              </div>
              {inspected.truncated && (
                <p className="micro-note center">目录较长，仅预览部分条目；导出时会还原全部 {inspected.fileCount} 个文件。</p>
              )}
              <div className="hash-box">
                <div>
                  <span>归档 SHA-256</span>
                  <code>{inspected.sha256.slice(0, 20)}…{inspected.sha256.slice(-8)}</code>
                </div>
                <CopyButton text={inspected.sha256} label="复制" />
              </div>
              {inspected.skippedSymlinks > 0 && (
                <p className="micro-note">原始藏入时跳过了 {inspected.skippedSymlinks} 个符号链接（出于安全考虑不还原软链接）。</p>
              )}
            </div>
          )}
        </SectionCard>

        {inspected && (
          <SectionCard
            step="03"
            title="导出还原文件"
            subtitle="文件会按原有目录结构写入选定文件夹"
          >
            <div className="field-label-row">
              <label className="field-label"><FolderOpen size={14} />导出位置</label>
            </div>
            <div className="path-picker-row">
              <input type="text" readOnly value={outputDir} placeholder="选择导出到的目标文件夹" onClick={pickDestination} />
              <button type="button" className="btn btn-secondary" onClick={pickDestination} disabled={busy} data-testid="export-destination">
                选择位置
              </button>
            </div>
            <label className="check-row top-gap">
              <input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />
              <span>允许覆盖同名文件<small>不勾选时若发现同名文件，会在写入任何内容前中止并列出冲突</small></span>
            </label>
            <div className="export-action-row">
              <span><Lock size={13} />明文只写入你指定的目录</span>
              <button type="button" className="btn btn-primary" onClick={doExport} disabled={busy || !outputDir} data-testid="export-submit">
                <Download size={16} />{busy ? "正在导出…" : "导出全部文件"}
                <ArrowRight size={16} />
              </button>
            </div>
            {exported && (
              <div className="export-success" data-testid="export-result">
                <CheckCircle2 size={22} />
                <div>
                  <strong>已成功还原 {exported.extractedFiles} 个文件</strong>
                  <p>{shortMiddle(exported.destination, 58)} · 共 {formatBytes(exported.uncompressedSize)}</p>
                </div>
                <button type="button" className="btn btn-secondary btn-small" onClick={() => openPath(exported.destination)}>
                  <ExternalLink size={14} />打开目录
                </button>
              </div>
            )}
          </SectionCard>
        )}
      </div>

      <aside className="summary-column">
        <div className="card how-it-works-card">
          <span className="eyebrow">RECOVERY FLOW</span>
          <h3>取回的三道保险</h3>
          <div className="insurance-item">
            <span className="insurance-num">1</span>
            <div><strong>分组与齐套检查</strong><p>按随机组 ID 聚合分片，核对总张数和序号，缺片时明确指出编号。</p></div>
          </div>
          <div className="insurance-item">
            <span className="insurance-num">2</span>
            <div><strong>逐片认证解密</strong><p>每个分片都有 Poly1305 认证标签，头部参数也参与校验；错密码或改一个像素位都会失败。</p></div>
          </div>
          <div className="insurance-item">
            <span className="insurance-num">3</span>
            <div><strong>安全解压与冲突预检</strong><p>拒绝 Zip Slip 路径与符号链接，落盘前先检查同名冲突，避免半途中断留下残局。</p></div>
          </div>
        </div>

        <div className="card transport-card muted-card">
          <Layers size={20} />
          <div>
            <strong>为什么换台电脑也能解开？</strong>
            <p>格式版本、KDF 参数、组 ID 和盐都编码在每张图的像素头里，不依赖本机数据库或原电脑配置。</p>
          </div>
        </div>
      </aside>
    </div>
  );
}
