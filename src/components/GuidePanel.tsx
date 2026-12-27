import { useState } from "react";
import {
  ArrowRight,
  Binary,
  CheckCircle2,
  Cpu,
  FileArchive,
  Image as ImageIcon,
  Layers,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { formatBytes } from "../lib/format";

export function GuidePanel() {
  const [preset, setPreset] = useState<[number, number]>([1920, 1080]);
  const [bpc, setBpc] = useState<1 | 2>(1);
  const capacity = Math.floor((preset[0] * preset[1] * 3 * bpc) / 8) - 112;
  const rgbaRatio = (capacity / (preset[0] * preset[1] * 4)) * 100;

  return (
    <div className="guide-page" data-testid="guide-panel">
      <div className="page-heading guide-heading">
        <div>
          <span className="eyebrow">RESEARCH & SECURITY · 原理、调研与边界</span>
          <h1>隐写负责“看起来像图片”，加密负责“看不懂内容”</h1>
          <p>把这两者分清，才不会把工具用在错误的场景里。以下是本应用的设计依据与真实边界。</p>
        </div>
        <span className="local-badge"><ShieldCheck size={14} />格式 v1 · 可离线交叉验证</span>
      </div>

      <div className="card pipeline-card">
        <span className="eyebrow">END-TO-END PIPELINE</span>
        <div className="pipeline-flow">
          {[
            { icon: FileArchive, title: "ZIP 目录归档", text: "保留目录层级与执行权限，默认遵循 .gitignore，跳过软链接" },
            { icon: Lock, title: "强密码加密", text: "Argon2id 派生 256-bit 密钥，XChaCha20-Poly1305 逐片认证加密" },
            { icon: Layers, title: "多图分片编号", text: "随机组 ID、序号、总数与盐写入每张图头，AAD 绑定防换片" },
            { icon: Binary, title: "RGB 低位嵌入", text: "只改 R/G/B 最低 1～2 位，不动 Alpha 通道；写为无损 PNG" },
            { icon: ImageIcon, title: "原图传输与重组", text: "PNG 原文件送达后自动分组、按序号重排、验签并安全解压" },
          ].map((step, idx) => {
            const Icon = step.icon;
            return (
              <div className="pipeline-step-wrap" key={step.title}>
                <div className="pipeline-step">
                  <span className="pipeline-icon"><Icon size={20} /></span>
                  <span className="pipeline-index">0{idx + 1}</span>
                  <strong>{step.title}</strong>
                  <p>{step.text}</p>
                </div>
                {idx < 4 && <ArrowRight className="pipeline-arrow" size={18} />}
              </div>
            );
          })}
        </div>
      </div>

      <div className="guide-two-col">
        <div className="card calculator-card">
          <div className="guide-card-title">
            <Cpu size={20} />
            <div><h2>容量实验室</h2><p>RGB 三通道，每通道嵌入 n 个最低有效位</p></div>
          </div>
          <div className="formula-box">
            可用字节 ≈ 宽 × 高 × 3 × n ÷ 8 − 112 B（头与标签）
          </div>
          <div className="field-label-row"><span className="option-label">图片分辨率预设</span></div>
          <div className="chip-row">
            {([
              { label: "1080p · 1920×1080", size: [1920, 1080] as [number, number] },
              { label: "2K · 2560×1440", size: [2560, 1440] as [number, number] },
              { label: "4K · 3840×2160", size: [3840, 2160] as [number, number] },
            ]).map((item) => (
              <button
                type="button"
                key={item.label}
                className={`chip ${preset[0] === item.size[0] ? "active" : ""}`}
                onClick={() => setPreset(item.size)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="field-label-row top-gap"><span className="option-label">嵌入深度</span></div>
          <div className="segmented">
            <button type="button" className={bpc === 1 ? "active" : ""} onClick={() => setBpc(1)}>1-bit · 低痕迹</button>
            <button type="button" className={bpc === 2 ? "active" : ""} onClick={() => setBpc(2)}>2-bit · 高密度</button>
          </div>
          <div className="capacity-result">
            <div>
              <span>单张可藏明文（扣除分片头与认证标签）</span>
              <strong>{formatBytes(capacity)}</strong>
            </div>
            <p>这大约是该分辨率未压缩 RGBA 像素字节数的 {rgbaRatio.toFixed(1)}%。</p>
          </div>
        </div>

        <div className="card format-card">
          <div className="guide-card-title">
            <Binary size={20} />
            <div><h2>自描述分片容器</h2><p>每张图都能独立识别归属，无需额外清单文件</p></div>
          </div>
          <pre className="format-spec">{`0   8  Magic "PXVLT01!"
8   1  格式版本 = 1
9   1  Argon2id 参数档位（1 或 2）
10  1  加密算法 = XChaCha20-Poly1305
11  1  LSB 深度（1 或 2 bit/通道）
12  4  分片序号（从 0 开始）
16  4  分片总数
24  16 随机组 ID group_id
40  16 Argon2id 随机盐 salt
56  24 本片随机 nonce（192-bit）
80  8  完整 ZIP 字节数
88  4  本片密文长度（含 16B tag）
96  …  密文（96B 头部作为 AAD 认证）`}</pre>
          <p className="micro-note">文件名、目录结构、ZIP 注释都在加密载荷内；外部只能看到图片尺寸和一组随机高熵像素块。盐、nonce 与组 ID 不保密。</p>
        </div>
      </div>

      <div className="card research-card">
        <div className="guide-card-title">
          <Layers size={20} />
          <div><h2>同类工具调研结论</h2><p>查阅日期 2026-12-26，完整引用链接见项目 docs/research.md</p></div>
        </div>
        <div className="comparison-table-wrap">
          <table className="comparison-table">
            <thead>
              <tr><th>方案</th><th>核心特点</th><th>优势</th><th>相对本需求的取舍</th></tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>steghide 0.5.1</strong></td>
                <td>JPEG/BMP/WAV/AU，图匹配嵌入、压缩、加密与校验</td>
                <td>支持 JPEG 频域修改、随机化位置降低一阶统计痕迹</td>
                <td>项目年代较早（C++/mcrypt），非为多张仓库级分片与跨端桌面 UX 设计</td>
              </tr>
              <tr>
                <td><strong>OpenStego</strong></td>
                <td>Java 数据隐藏与水印，LSB / RandomLSB 等插件</td>
                <td>数据隐藏与隐写水印概念划分清晰，支持加密密码</td>
                <td>偏通用隐写工具，缺少仓库忽略规则、分片补图、现代 Argon2id/XChaCha20</td>
              </tr>
              <tr>
                <td><strong>频域 F5 / OutGuess 类</strong></td>
                <td>DCT 系数嵌入或矩阵编码，适配 JPEG</td>
                <td>抗视觉失真和抗部分检测能力优于朴素 LSB</td>
                <td>容量更低、算法复杂；输出 JPG 仍怕二次压缩，不适合跨端像素稳定承诺</td>
              </tr>
              <tr className="highlight-row">
                <td><strong>PixelVault（本应用）</strong></td>
                <td>RGBA LSB + ZIP + Argon2id + XChaCha20 多分片</td>
                <td>现代 AEAD、防篡改、仓库规则、补图、自描述分片、安全解压</td>
                <td>不承诺“对抗隐写检测”的隐蔽性；只承诺加密机密性与完整性</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="guide-two-col">
        <div className="card threat-card safe">
          <div className="guide-card-title">
            <ShieldCheck size={20} />
            <h2>它能可靠做到</h2>
          </div>
          <ul className="check-list">
            <li><CheckCircle2 size={15} />强密码下保护文件内容和文件名不被直接读取</li>
            <li><CheckCircle2 size={15} />检测分片损坏、错位、串组或恶意篡改</li>
            <li><CheckCircle2 size={15} />分片乱序导入、混组自动分组、缺片编号提示</li>
            <li><CheckCircle2 size={15} />阻止解压路径逃逸、软链接覆盖和意外同名覆盖</li>
          </ul>
        </div>
        <div className="card threat-card risk">
          <div className="guide-card-title">
            <ShieldAlert size={20} />
            <h2>它不能保证</h2>
          </div>
          <ul className="cross-list">
            <li>连续 LSB 改变像素统计分布，专业隐写分析（如卡方/RS 分析）可能怀疑“藏了数据”</li>
            <li>经过聊天软件压缩、截图、改尺寸、转 JPG/WebP 后仍能恢复</li>
            <li>弱密码能抵抗离线字典爆破；Argon2id 只提高每次猜测成本</li>
            <li>恶意软件已控制收发双方电脑时的端点安全</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
