import { useState, type ReactNode } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Eye,
  EyeOff,
  Lock,
} from "lucide-react";
import type { ProgressEvent } from "../types";
import { passwordStrength } from "../lib/format";

export function PixelMark({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="pixel-mark"
    >
      <rect x="2" y="2" width="36" height="36" rx="10" fill="currentColor" opacity="0.12" />
      <rect x="8" y="8" width="6" height="6" rx="1.5" fill="currentColor" />
      <rect x="17" y="8" width="6" height="6" rx="1.5" fill="currentColor" />
      <rect x="26" y="8" width="6" height="6" rx="1.5" fill="currentColor" />
      <rect x="8" y="17" width="6" height="6" rx="1.5" fill="currentColor" />
      <rect x="26" y="17" width="6" height="6" rx="1.5" fill="currentColor" opacity="0.45" />
      <rect x="8" y="26" width="6" height="6" rx="1.5" fill="currentColor" />
      <rect x="17" y="26" width="6" height="6" rx="1.5" fill="currentColor" />
      <rect x="26" y="26" width="6" height="6" rx="1.5" fill="currentColor" />
    </svg>
  );
}

export function SectionCard({
  step,
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  step?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card section-card ${className}`}>
      <div className="section-card-head">
        <div className="section-title-wrap">
          {step && <span className="step-pill">{step}</span>}
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="section-subtitle">{subtitle}</p>}
          </div>
        </div>
        {action && <div className="section-action">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export function PasswordField({
  value,
  onChange,
  placeholder = "输入加密密码",
  label = "加密密码",
  showStrength = false,
  disabled = false,
  testId,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  showStrength?: boolean;
  disabled?: boolean;
  testId?: string;
}) {
  const [visible, setVisible] = useState(false);
  const strength = passwordStrength(value);
  return (
    <div className="password-field-block">
      <div className="field-label-row">
        <label className="field-label">
          <Lock size={14} />
          {label}
        </label>
        {showStrength && (
          <span className={`strength-label strength-${strength.score}`}>
            {strength.label}
          </span>
        )}
      </div>
      <div className="password-input-wrap">
        <input
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
          data-testid={testId}
        />
        <button
          type="button"
          className="icon-btn password-toggle"
          onClick={() => setVisible((v) => !v)}
          title={visible ? "隐藏密码" : "显示密码"}
          aria-label={visible ? "隐藏密码" : "显示密码"}
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
      {showStrength && (
        <div className="strength-wrap">
          <div className="strength-bars" aria-hidden="true">
            {[1, 2, 3, 4].map((n) => (
              <span key={n} className={strength.score >= n ? `active strength-${n}` : ""} />
            ))}
          </div>
          <p className="field-hint">{strength.hint}</p>
        </div>
      )}
    </div>
  );
}

export function ProgressBox({ progress }: { progress: ProgressEvent | null }) {
  if (!progress || progress.percent >= 100) return null;
  return (
    <div className="progress-box" role="status" aria-live="polite">
      <div className="progress-top">
        <span>{progress.message}</span>
        <strong>{progress.percent}%</strong>
      </div>
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${progress.percent}%` }} />
      </div>
    </div>
  );
}

export function ErrorBanner({
  message,
  onClose,
}: {
  message: string | null;
  onClose?: () => void;
}) {
  if (!message) return null;
  return (
    <div className="error-banner" role="alert">
      <AlertCircle size={18} className="banner-icon" />
      <div className="error-text">{message}</div>
      {onClose && (
        <button type="button" className="text-btn small" onClick={onClose}>
          关闭
        </button>
      )}
    </div>
  );
}

export function CopyButton({ text, label = "复制" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard access can be denied in headless or restricted contexts.
    }
  };
  return (
    <button type="button" className="text-btn small mono-action" onClick={copy}>
      {copied ? <Check size={13} /> : <Copy size={13} />}
      {copied ? "已复制" : label}
    </button>
  );
}
