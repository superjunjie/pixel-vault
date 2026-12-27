import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Binary,
  CheckCircle2,
  ExternalLink,
  FileArchive,
  FileText,
  Folder,
  FolderOpen,
  Gauge,
  Image as ImageIcon,
  Images,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import type {
  CoverInfo,
  HideResult,
  ProgressEvent,
  SourceInfo,
} from "../types";
import {
  chooseCoverImages,
  chooseImageFolder,
  chooseOutputFolder,
  chooseSourcePath,
  generateDemoCovers,
  hidePayload,
  inspectCovers,
  inspectSource,
  isImageFileName,
  isTauriRuntime,
  mockArtwork,
  openPath,
  readableError,
} from "../lib/api";
import { estimateArchiveBytes, formatBytes, formatDiskBytes, shortMiddle } from "../lib/format";
import {
  CopyButton,
  ErrorBanner,
  PasswordField,
  ProgressBox,
  SectionCard,
} from "./Shared";

export interface NativeDrop {
  seq: number;
  paths: string[];
  x: number;
  y: number;
}

export function HidePanel({
  nativeDrop,
  active,
}: {
  nativeDrop: NativeDrop | null;
  active: boolean;
}) {
  const [sourceMode, setSourceMode] = useState<"file" | "directory">("file");
  const [source, setSource] = useState<SourceInfo | null>(null);
  const [sourceBusy, setSourceBusy] = useState(false);
  const [respectGitignore, setRespectGitignore] = useState(true);
  const [includeGit, setIncludeGit] = useState(false);

  const [covers, setCovers] = useState<CoverInfo[]>([]);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverNote, setCoverNote] = useState<string | null>(null);
  const [bitsPerChannel, setBitsPerChannel] = useState<1 | 2>(1);
  const [maxShardMb, setMaxShardMb] = useState("");
  const [autoGenerate, setAutoGenerate] = useState(true);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [kdfProfile, setKdfProfile] = useState<1 | 2>(1);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [outputDir, setOutputDir] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<ProgressEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<HideResult | null>(null);

  const sourceDropRef = useRef<HTMLDivElement>(null);
  const coverDropRef = useRef<HTMLDivElement>(null);
  const handledDropSeq = useRef(0);

  const loadSource = async (path: string, forceKind?: "file" | "directory") => {
    setSourceBusy(true);
    setError(null);
    setResult(null);
    try {
      const info = await inspectSource(path, respectGitignore, includeGit);
      setSource(info);
      setSourceMode(forceKind ?? info.kind);
    } catch (err) {
      setError(readableError(err));
    } finally {
      setSourceBusy(false);
    }
  };

  useEffect(() => {
    if (!source || source.kind !== "directory") return;
    void inspectSource(source.path, respectGitignore, includeGit)
      .then(setSource)
      .catch((err) => setError(readableError(err)));
    // Only re-scan when directory filter switches change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [respectGitignore, includeGit]);

  const addCovers = async (paths: string[]) => {
    if (!paths.length) return;
    setCoverBusy(true);
    setError(null);
    try {
      const result = await inspectCovers(paths);
      if (!result.covers.length) {
        setCoverNote("没有找到可用的 PNG / JPG / BMP / WebP 图片。");
      } else {
        setCovers((prev) => {
          const map = new Map(prev.map((item) => [item.path, item]));
          for (const item of result.covers) map.set(item.path, item);
          return [...map.values()];
        });
        setCoverNote(
          result.skippedCount > 0
            ? `已跳过 ${result.skippedCount} 张损坏或过小的图片。`
            : null,
        );
        setResult(null);
      }
    } catch (err) {
      setError(readableError(err));
    } finally {
      setCoverBusy(false);
    }
  };

  useEffect(() => {
    if (!nativeDrop || nativeDrop.seq === handledDropSeq.current) return;
    handledDropSeq.current = nativeDrop.seq;
    if (!active || !nativeDrop.paths.length) return;
    const { x, y, paths } = nativeDrop;
    const inside = (el: HTMLDivElement | null) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    if (inside(sourceDropRef.current)) {
      void loadSource(paths[0]);
    } else if (inside(coverDropRef.current)) {
      void addCovers(paths);
    } else {
      const nonImages = paths.filter((p) => !isImageFileName(p));
      if (nonImages.length && (!source || source.path !== nonImages[0])) {
        void loadSource(nonImages[0]);
        const images = paths.filter(isImageFileName);
        if (images.length) void addCovers(images);
      } else {
        void addCovers(paths);
      }
    }
    // Event payload identity is intentionally the sole trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nativeDrop, active]);

  const pickSource = async () => {
    if (busy) return;
    const path = await chooseSourcePath(sourceMode);
    if (path) await loadSource(path);
  };

  const pickCovers = async (folder: boolean) => {
    const paths = folder
      ? await chooseImageFolder("选择存放载体图片的文件夹")
      : await chooseCoverImages();
    if (!paths || !paths.length) return;
    await addCovers(Array.isArray(paths) ? paths : [paths]);
  };

  const makeDemoCovers = async () => {
    setCoverBusy(true);
    try {
      const generated = await generateDemoCovers(4);
      setCovers((prev) => {
        const map = new Map(prev.map((c) => [c.path, c]));
        generated.covers.forEach((c) => map.set(c.path, c));
        return [...map.values()];
      });
      setResult(null);
    } catch (err) {
      setError(readableError(err));
    } finally {
      setCoverBusy(false);
    }
  };

  const fillBrowserDemo = async () => {
    setSourceMode("directory");
    await loadSource("/Users/demo/Projects/nebula-web", "directory");
    await makeDemoCovers();
    setPassword("pixel vault · aurora 2026");
    setConfirmPassword("pixel vault · aurora 2026");
    setOutputDir("/Users/demo/Desktop/PixelVault 输出");
  };

  const pickOutput = async () => {
    const path = await chooseOutputFolder("选择藏图保存位置");
    if (path) setOutputDir(path);
  };

  const effectiveCapacity = (c: CoverInfo) =>
    bitsPerChannel === 1 ? c.capacity1Bit : c.capacity2Bit;
  const totalCapacity = covers.reduce((sum, c) => sum + effectiveCapacity(c), 0);
  const estimatedArchive = source
    ? estimateArchiveBytes(source.size, source.kind, source.name)
    : 0;
  const maxLimitBytes = maxShardMb ? Number(maxShardMb) * 1024 * 1024 : 0;
  const estimatedShards = !estimatedArchive
    ? 0
    : covers.length === 0
      ? Math.max(1, Math.ceil(estimatedArchive / (bitsPerChannel === 1 ? 780_000 : 1_560_000)))
      : maxLimitBytes > 0
        ? Math.max(1, Math.ceil(estimatedArchive / maxLimitBytes))
        : Math.max(1, Math.ceil(estimatedArchive / Math.max(1, totalCapacity / covers.length)));
  const capacityRatio =
    totalCapacity > 0 && estimatedArchive > 0
      ? Math.min(100, (estimatedArchive / totalCapacity) * 100)
      : 0;
  const capacityInsufficient =
    covers.length > 0 && estimatedArchive > totalCapacity && !autoGenerate;

  const submit = async () => {
    setError(null);
    if (!source) return setError("请先选择要藏入的文档或代码仓库文件夹。");
    if (!outputDir) return setError("请选择藏图输出位置。");
    if (password.length < 6) return setError("加密密码至少需要 6 个字符，建议使用 12 位以上密码。");
    if (password !== confirmPassword) return setError("两次输入的密码不一致，请检查确认密码。");
    const limit = maxShardMb.trim() ? Number(maxShardMb) : null;
    if (limit !== null && (!Number.isFinite(limit) || limit < 0.05 || limit > 1024)) {
      return setError("单张分片上限需在 0.05 到 1024 MiB 之间。");
    }
    setBusy(true);
    setResult(null);
    setProgress({ stage: "start", percent: 1, message: "准备开始…" });
    try {
      const res = await hidePayload(
        {
          sourcePath: source.path,
          coverPaths: covers.map((c) => c.path),
          outputDir,
          password,
          bitsPerChannel,
          maxShardMb: limit,
          kdfProfile,
          respectGitignore,
          includeGit,
          autoGenerateCovers: autoGenerate,
        },
        setProgress,
      );
      setResult(res);
      setProgress(null);
    } catch (err) {
      setError(readableError(err));
      setProgress(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="workspace-grid" data-testid="hide-panel">
      <div className="workflow-column">
        <div className="page-heading">
          <div>
            <span className="eyebrow">HIDE PAYLOAD · 本地藏图室</span>
            <h1>把秘密藏进像素里</h1>
            <p>文档或整个代码仓库先压缩加密，再拆成一张张普通的无损 PNG 图片。</p>
          </div>
          {isTauriRuntime ? (
            <span className="local-badge"><ShieldCheck size={14} />全程离线运算</span>
          ) : (
            <button type="button" className="demo-badge" onClick={fillBrowserDemo} data-testid="fill-demo">
              <Sparkles size={14} />界面预览模式 · 填充演示
            </button>
          )}
        </div>

        <ErrorBanner message={error} onClose={() => setError(null)} />

        <SectionCard
          step="01"
          title="选择要藏入的内容"
          subtitle="支持单个文档、压缩包，或完整代码仓库文件夹"
          action={
            source && (
              <button type="button" className="text-btn small" onClick={() => setSource(null)}>
                <Trash2 size={14} />清除
              </button>
            )
          }
        >
          <div className="segmented source-mode" role="tablist" aria-label="来源类型">
            <button
              type="button"
              className={sourceMode === "file" ? "active" : ""}
              onClick={() => {
                setSourceMode("file");
                if (source && source.kind !== "file") setSource(null);
              }}
            >
              <FileText size={15} />单个文档
            </button>
            <button
              type="button"
              className={sourceMode === "directory" ? "active" : ""}
              onClick={() => {
                setSourceMode("directory");
                if (source && source.kind !== "directory") setSource(null);
              }}
            >
              <Folder size={15} />文件夹 / 代码仓库
            </button>
          </div>

          <div ref={sourceDropRef} className="native-drop-target">
            {!source ? (
              <button
                type="button"
                className={`dropzone ${sourceBusy ? "busy" : ""}`}
                onClick={pickSource}
                data-testid="source-dropzone"
                disabled={sourceBusy || busy}
              >
                <span className="drop-icon">
                  {sourceMode === "file" ? <FileArchive size={24} /> : <FolderOpen size={24} />}
                </span>
                <div>
                  <strong>
                    {sourceBusy
                      ? "正在读取目录信息…"
                      : sourceMode === "file"
                        ? "拖入一个文件，或点击浏览"
                        : "拖入一个文件夹 / Git 仓库"}
                  </strong>
                  <span>所有内容只在本机内存处理，不会上传到任何服务器</span>
                </div>
                <span className="btn btn-secondary btn-small">浏览</span>
              </button>
            ) : (
              <div className="selected-source">
                <div className="source-icon">
                  {source.kind === "directory" ? <Folder size={24} /> : <FileText size={24} />}
                </div>
                <div className="source-details">
                  <div className="source-name-row">
                    <strong>{source.name}</strong>
                    <span className="tag">{source.kind === "directory" ? "文件夹" : "单文件"}</span>
                  </div>
                  <p className="path-text" title={source.path}>{shortMiddle(source.path, 66)}</p>
                  <div className="source-metrics">
                    <span>{formatBytes(source.size)}</span>
                    <span>{source.fileCount.toLocaleString()} 个文件</span>
                  </div>
                </div>
                <button type="button" className="btn btn-ghost btn-small" onClick={pickSource} disabled={busy}>
                  更换
                </button>
              </div>
            )}
          </div>

          <div className="archive-options">
            <label className={`check-row ${source?.kind !== "directory" ? "disabled" : ""}`}>
              <input
                type="checkbox"
                checked={respectGitignore}
                disabled={source?.kind !== "directory"}
                onChange={(e) => setRespectGitignore(e.target.checked)}
              />
              <span>
                遵循 <code>.gitignore</code>，跳过构建产物与依赖目录
              </span>
            </label>
            <label className={`check-row ${source?.kind !== "directory" ? "disabled" : ""}`}>
              <input
                type="checkbox"
                checked={includeGit}
                disabled={source?.kind !== "directory"}
                onChange={(e) => setIncludeGit(e.target.checked)}
              />
              <span>包含 <code>.git</code> 历史目录（默认不含，体积更小）</span>
            </label>
          </div>
          <p className="micro-note">
            提示：仓库内的隐藏文件（如 <code>.env</code>）也会被收录，密码保护的是整包内容。符号链接会跳过并计数，单批原始内容上限 512 MiB。
          </p>
        </SectionCard>

        <SectionCard
          step="02"
          title="挑选载体图片"
          subtitle="不修改原图；输出为全新无损 PNG，支持自动补齐分片"
          action={
            covers.length > 0 && (
              <button type="button" className="text-btn small" onClick={() => setCovers([])} disabled={busy}>
                <Trash2 size={14} />清空 {covers.length} 张
              </button>
            )
          }
        >
          <div ref={coverDropRef} className="native-drop-target">
            <div className={`cover-dropzone ${covers.length ? "compact" : ""}`}>
              <div className="cover-drop-copy">
                <div className="cover-drop-icon"><Images size={23} /></div>
                <div>
                  <strong>拖入多张图片或图片文件夹</strong>
                  <span>推荐纹理丰富的照片或插画；也支持 JPG / WebP 载体</span>
                </div>
              </div>
              <div className="button-cluster">
                <button type="button" className="btn btn-secondary btn-small" onClick={() => pickCovers(false)} disabled={coverBusy || busy} data-testid="add-covers">
                  <ImageIcon size={14} />选图片
                </button>
                <button type="button" className="btn btn-ghost btn-small" onClick={() => pickCovers(true)} disabled={coverBusy || busy}>
                  <FolderOpen size={14} />选文件夹
                </button>
                <button type="button" className="btn btn-ghost btn-small accent-text" onClick={makeDemoCovers} disabled={coverBusy || busy} data-testid="demo-covers">
                  <Wand2 size={14} />{coverBusy ? "生成中…" : "生成测试图"}
                </button>
              </div>
            </div>
          </div>

          {coverNote && <p className="inline-note"><AlertCircle size={14} />{coverNote}</p>}

          {covers.length > 0 && (
            <div className="cover-list">
              {covers.map((cover, index) => (
                <div className="cover-item" key={cover.path}>
                  <div className="cover-thumb-placeholder" style={{ backgroundImage: `url("${mockArtwork(index)}")` }}>
                    <span>{index + 1}</span>
                  </div>
                  <div className="cover-item-info">
                    <strong title={cover.path}>{cover.name}</strong>
                    <span>{cover.width} × {cover.height} · 可藏 {formatBytes(effectiveCapacity(cover))}</span>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`移除 ${cover.name}`}
                    onClick={() => setCovers((prev) => prev.filter((c) => c.path !== cover.path))}
                    disabled={busy}
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="option-subsection">
            <div className="option-label">LSB 嵌入深度</div>
            <div className="choice-grid two">
              <button
                type="button"
                className={`choice-card ${bitsPerChannel === 1 ? "selected" : ""}`}
                onClick={() => setBitsPerChannel(1)}
              >
                <div className="choice-title"><Binary size={16} />低痕迹 · 1-bit<span className="recommend-tag">推荐</span></div>
                <p>只改 RGB 最低 1 位，单像素最大变化 ±1，视觉几乎无损。</p>
                <span className="mono-note">3 bit / 像素 ≈ 37.5% 像素字节</span>
              </button>
              <button
                type="button"
                className={`choice-card ${bitsPerChannel === 2 ? "selected" : ""}`}
                onClick={() => setBitsPerChannel(2)}
              >
                <div className="choice-title"><Layers size={16} />高密度 · 2-bit</div>
                <p>每通道用最低 2 位，容量翻倍，放大对比时可能出现轻微色阶变化。</p>
                <span className="mono-note">6 bit / 像素 ≈ 75% 像素字节</span>
              </button>
            </div>
          </div>

          <div className="split-options-row">
            <div>
              <div className="option-label">单张分片大小上限</div>
              <div className="chip-row">
                {[
                  { label: "自动均摊", value: "" },
                  { label: "1 MB", value: "1" },
                  { label: "2 MB", value: "2" },
                  { label: "5 MB", value: "5" },
                ].map((preset) => (
                  <button
                    type="button"
                    key={preset.label}
                    className={`chip ${maxShardMb === preset.value ? "active" : ""}`}
                    onClick={() => setMaxShardMb(preset.value)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <label className="check-row auto-cover-check">
              <input type="checkbox" checked={autoGenerate} onChange={(e) => setAutoGenerate(e.target.checked)} />
              <span>容量不足时自动生成补充图<small>1920 × 1080 抽象纹理 PNG</small></span>
            </label>
          </div>
        </SectionCard>

        <SectionCard
          step="03"
          title="密码保护与输出位置"
          subtitle="密码不写入图片，也不保存在本机；忘记密码无法找回"
        >
          <div className="password-grid">
            <PasswordField
              value={password}
              onChange={setPassword}
              showStrength
              placeholder="建议 12 位以上密码或口令短语"
              testId="hide-password"
            />
            <PasswordField
              value={confirmPassword}
              onChange={setConfirmPassword}
              label="确认密码"
              placeholder="再次输入密码"
              testId="hide-confirm-password"
            />
          </div>
          {confirmPassword && (
            <p className={`match-note ${password === confirmPassword ? "ok" : "bad"}`}>
              {password === confirmPassword ? "两次输入一致" : "两次输入的密码不一致"}
            </p>
          )}

          <div className="advanced-toggle-row">
            <button type="button" className="text-btn" onClick={() => setShowAdvanced((v) => !v)}>
              <ShieldCheck size={15} />{showAdvanced ? "收起密钥派生设置" : "密钥派生强度设置"}
              <span className="muted-text">
                当前：Argon2id {kdfProfile === 1 ? "19 MiB · 2 轮（OWASP 基线）" : "64 MiB · 3 轮（高强度）"}
              </span>
            </button>
          </div>
          {showAdvanced && (
            <div className="choice-grid two compact-choices">
              <button type="button" className={`choice-card ${kdfProfile === 1 ? "selected" : ""}`} onClick={() => setKdfProfile(1)}>
                <div className="choice-title">均衡防护 · 默认</div>
                <p>Argon2id 19 MiB 内存 / 2 轮迭代 / 并行度 1，符合 OWASP 最低建议，响应更快。</p>
              </button>
              <button type="button" className={`choice-card ${kdfProfile === 2 ? "selected" : ""}`} onClick={() => setKdfProfile(2)}>
                <div className="choice-title">高强度 · 抗暴力破解</div>
                <p>Argon2id 64 MiB 内存 / 3 轮迭代，适合高价值机密；解密同样由图片头自动识别。</p>
              </button>
            </div>
          )}

          <div className="field-label-row top-gap">
            <label className="field-label"><FolderOpen size={14} />藏图输出目录</label>
          </div>
          <div className="path-picker-row">
            <input type="text" readOnly value={outputDir} placeholder="选择一个文件夹，将在其中新建独立子文件夹" onClick={pickOutput} />
            <button type="button" className="btn btn-secondary" onClick={pickOutput} disabled={busy} data-testid="pick-output">
              选择位置
            </button>
          </div>
        </SectionCard>
      </div>

      <aside className="summary-column">
        <div className="card summary-card">
          <div className="summary-title-row">
            <span className="eyebrow">CAPACITY RADAR</span>
            <Gauge size={17} />
          </div>
          <h3>分片容量估算</h3>
          <p className="summary-note">按当前载体与 LSB 深度实时估算，实际以压缩后体积为准。</p>

          <div className="metric-list">
            <div className="metric-row">
              <span>原始内容</span>
              <strong>{source ? formatBytes(source.size) : "—"}</strong>
            </div>
            <div className="metric-row">
              <span>预估压缩包</span>
              <strong>{estimatedArchive ? `≈ ${formatBytes(estimatedArchive)}` : "—"}</strong>
            </div>
            <div className="metric-row">
              <span>已选载体容量</span>
              <strong>{covers.length ? formatBytes(totalCapacity) : "0 B"}</strong>
            </div>
          </div>

          <div className="capacity-gauge">
            <div className="capacity-gauge-track">
              <div
                className={`capacity-gauge-fill ${capacityInsufficient ? "warning" : ""}`}
                style={{ width: `${covers.length ? Math.max(4, capacityRatio) : 0}%` }}
              />
            </div>
            <div className="gauge-caption">
              <span>{covers.length ? `已选 ${covers.length} 张载体` : "可直接自动生成全部载体"}</span>
              <span>{covers.length ? `${capacityRatio.toFixed(0)}%` : "小画布自适应"}</span>
            </div>
          </div>

          {capacityInsufficient && (
            <p className="warning-callout"><AlertCircle size={15} />所选图片容量不够：可开启“自动补图”、改用 2-bit 高密度，或压缩/拆分源文件。</p>
          )}

          <div className="shard-estimate-box">
            <div>
              <span>预计输出</span>
              <strong>{estimatedShards ? `${estimatedShards} 张` : "—"}</strong>
            </div>
            <div className="shard-mini-pixels" aria-hidden="true">
              {Array.from({ length: 24 }, (_, i) => (
                <span key={i} className={estimatedShards && i < Math.min(24, estimatedShards * 3) ? "on" : ""} />
              ))}
            </div>
          </div>

          <div className="crypto-summary-list">
            <div><Lock size={14} /><span>加密</span><strong>XChaCha20-Poly1305</strong></div>
            <div><ShieldCheck size={14} /><span>密钥派生</span><strong>Argon2id · {kdfProfile === 1 ? "19M/2r" : "64M/3r"}</strong></div>
            <div><Layers size={14} /><span>分片</span><strong>乱序重组 · 自动分组</strong></div>
          </div>

          <ProgressBox progress={progress} />

          <button
            type="button"
            className="btn btn-primary btn-large full-width"
            disabled={busy || !source}
            onClick={submit}
            data-testid="hide-submit"
          >
            <Lock size={17} />
            {busy ? "正在加密并嵌入像素…" : "开始加密藏入"}
            {!busy && <ArrowRight size={17} className="ml-auto" />}
          </button>
          <p className="cta-footnote">将自动新建子文件夹，绝不覆盖你的原始图片。</p>
          <p className="cta-footnote">不选载体时按载荷配小画布，小文档不硬套 1080p。</p>
        </div>

        <div className="card transport-card">
          <div className="transport-icon"><Upload size={18} /></div>
          <div>
            <strong>发送时请用“文件 / 原图”方式</strong>
            <p>微信、网页或社交平台的压缩图、截图、转 JPG 都会破坏像素低位。请直接发送 PNG 原文件。</p>
          </div>
        </div>

        {result && (
          <div className="card result-card" data-testid="hide-result">
            <div className="result-banner">
              <CheckCircle2 size={22} />
              <div>
                <strong>已藏入 {result.shardCount} 张图片</strong>
                <span>耗时 {(result.elapsedMs / 1000).toFixed(1)} 秒 · 平均 PSNR {result.averagePsnrDb.toFixed(1)} dB</span>
              </div>
            </div>
            <div className="result-stats">
              <div title="压缩打包后、分片加密前的 ZIP 字节数"><span>ZIP 归档</span><strong>{formatBytes(result.archiveSize)}</strong></div>
              <div title={`访达对照口径，共 ${result.outputImagesTotalBytes.toLocaleString()} 字节`}><span>PNG 文件总计</span><strong>{formatDiskBytes(result.outputImagesTotalBytes)}</strong></div>
              <div><span>收录文件</span><strong>{result.fileCount}</strong></div>
              <div><span>跳过软链</span><strong>{result.skippedSymlinks}</strong></div>
            </div>
            <p className="size-explainer">PNG 文件总计对应访达中全部 {result.shardCount} 张图的大小之和；“藏入”是每张图携带的加密前分片载荷。</p>
            <div className="result-path-row">
              <span title={result.outputDir}>{shortMiddle(result.outputDir, 38)}</span>
              <button type="button" className="text-btn small" onClick={() => openPath(result.outputDir)}>
                <ExternalLink size={13} />打开
              </button>
            </div>
            <div className="shard-gallery">
              {result.shards.map((shard, i) => (
                <div className="shard-card" key={shard.path}>
                  <img src={shard.thumbnailDataUrl} alt={`藏图分片 ${i + 1}`} />
                  <div className="shard-card-body">
                    <strong title={shard.fileName}>第 {i + 1} 张 {shard.generated ? "· 自动图" : ""}</strong>
                    <span className="shard-dims">{shard.width} × {shard.height}</span>
                    <div className="usage-bar" title={`像素容量占用 ${shard.usagePercent.toFixed(1)}%`}><span style={{ width: `${Math.min(100, shard.usagePercent)}%` }} /></div>
                    <div className="shard-size-grid">
                      <span>藏入 <b>{formatBytes(shard.payloadBytes)}</b></span>
                      <span title={`PNG 精确大小：${shard.fileSizeBytes.toLocaleString()} 字节`}>PNG <b>{formatDiskBytes(shard.fileSizeBytes)}</b></span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="hash-box">
              <div>
                <span>内容 SHA-256</span>
                <code>{result.sha256.slice(0, 18)}…{result.sha256.slice(-8)}</code>
              </div>
              <CopyButton text={result.sha256} label="复制校验值" />
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
