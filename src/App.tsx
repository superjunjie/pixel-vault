import { useEffect, useRef, useState } from "react";
import {
  Binary,
  BookOpen,
  HardDrive,
  ShieldCheck,
  Unlock,
  UploadCloud,
} from "lucide-react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import type { AppTab } from "./types";
import { isTauriRuntime } from "./lib/api";
import packageInfo from "../package.json";
import { HidePanel, type NativeDrop } from "./components/HidePanel";
import { ExtractPanel } from "./components/ExtractPanel";
import { GuidePanel } from "./components/GuidePanel";
import { PixelMark } from "./components/Shared";

export default function App() {
  const [tab, setTab] = useState<AppTab>("hide");
  const [nativeDrop, setNativeDrop] = useState<NativeDrop | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const tabRef = useRef(tab);
  tabRef.current = tab;

  useEffect(() => {
    if (!isTauriRuntime) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (event.payload.type === "enter" || event.payload.type === "over") {
          setDragActive(true);
        } else if (event.payload.type === "leave") {
          setDragActive(false);
        } else if (event.payload.type === "drop") {
          setDragActive(false);
          const scale = window.devicePixelRatio || 1;
          const { paths, position } = event.payload;
          setNativeDrop({
            seq: Date.now(),
            paths,
            x: position.x / scale,
            y: position.y / scale,
          });
        }
      })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const navItems: { id: AppTab; label: string; desc: string; icon: typeof Binary }[] = [
    { id: "hide", label: "藏入文件", desc: "加密并写进图片", icon: Binary },
    { id: "extract", label: "从图取回", desc: "分片重组与还原", icon: Unlock },
    { id: "guide", label: "原理与安全", desc: "调研、容量与边界", icon: BookOpen },
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-block">
          <div className="brand-mark-wrap"><PixelMark size={38} /></div>
          <div>
            <div className="brand-title">像素密匣</div>
            <div className="brand-subtitle">PIXELVAULT</div>
          </div>
        </div>

        <div className="sidebar-label">工作台</div>
        <nav className="sidebar-nav" aria-label="主导航">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                type="button"
                key={item.id}
                className={`nav-item ${tab === item.id ? "active" : ""}`}
                onClick={() => setTab(item.id)}
                data-testid={`nav-${item.id}`}
              >
                <span className="nav-icon"><Icon size={19} /></span>
                <span className="nav-copy">
                  <strong>{item.label}</strong>
                  <small>{item.desc}</small>
                </span>
                {tab === item.id && <span className="nav-active-dot" />}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-spacer" />

        <div className="privacy-card">
          <div className="privacy-card-head">
            <ShieldCheck size={17} />
            <strong>本地优先</strong>
          </div>
          <p>不联网、不建云端、不存密码。所有读写都发生在这台电脑上。</p>
          <div className="privacy-status"><span />LOCAL ENGINE READY</div>
        </div>

        <div className="sidebar-footer">
          <HardDrive size={13} />
          <span>Tauri 2 · Rust · v{packageInfo.version}</span>
        </div>
      </aside>

      <main className="app-main">
        <div className="top-chrome" data-tauri-drag-region>
          <span data-tauri-drag-region>{tab === "hide" ? "藏图室" : tab === "extract" ? "像素还原台" : "原理与安全边界"}</span>
          <div className="top-chrome-right">
            <span className="engine-dot" />
            <span>{isTauriRuntime ? "本机离线" : "网页界面预览"}</span>
          </div>
        </div>
        <div className="main-scroll">
          <div className="panel-view" hidden={tab !== "hide"}>
            <HidePanel nativeDrop={nativeDrop} active={tab === "hide"} />
          </div>
          <div className="panel-view" hidden={tab !== "extract"}>
            <ExtractPanel nativeDrop={nativeDrop} active={tab === "extract"} />
          </div>
          {tab === "guide" && <GuidePanel />}
        </div>
      </main>

      {dragActive && (
        <div className="drag-veil" aria-hidden="true">
          <div className="drag-veil-card">
            <UploadCloud size={38} />
            <strong>松开鼠标即可导入</strong>
            <span>当前页面：{tabRef.current === "extract" ? "自动识别藏图并分组" : "自动识别源文件与载体图片"}</span>
          </div>
        </div>
      )}
    </div>
  );
}
