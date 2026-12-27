# 像素密匣 · PixelVault

> 把文档或整个代码仓库加密藏进一张或多张普通 PNG 图片里。

独立桌面应用，基于 **Tauri 2 + Rust + React 19 + TypeScript + Vite**，全部处理在本机离线完成。它与同级目录下的 `useless-tools` 互不修改、独立构建。

![藏图工作台](docs/screenshots/pixelvault-hide-ready.png)

## 核心功能

- **文档 / 仓库打包**：支持单文件或整个目录；默认遵循 `.gitignore`、排除 `.git`，可切换包含；保留 Unix 执行权限，符号链接安全跳过并计数。
- **现代密码保护**：Argon2id 派生密钥（OWASP 基线 `19 MiB / 2 轮` 或高强度 `64 MiB / 3 轮`），每片独立使用 **XChaCha20-Poly1305** 认证加密。
- **多图分片与自动补图**：1-bit（低痕迹）或 2-bit（高密度）LSB；按所选图片容量自动分配，容量不够时可自动生成 1920×1080 纹理补充图；原图不被修改。
- **智能取回**：支持多选、文件夹导入和系统拖拽；自动忽略普通照片、按随机组 ID 自动分组、提示缺片编号，支持乱序导入。
- **先验明再落盘**：解密到内存后先展示认证状态、文件树和 SHA-256，确认后选择导出位置；防 Zip Slip、防符号链接重定向、同名文件写入前预检。
- **视觉质量与体积可核对**：每张结果图显示实测 PSNR、像素占用率、“藏入载荷大小”和“PNG 磁盘文件大小”；顶部同时给出全部 PNG 文件总大小（与 macOS 访达一致的十进制 MB 口径），便于直接核对。
- **紧凑 PNG 编码与自适应画布**：自动底图使用平滑纹理、不叠加全图随机噪点，按每片载荷大小自动匹配小画布（小文件不再硬套 1920×1080，满片或较大尾片才用大尺寸），输出使用 `Sub` 行滤波与 RGB 优化编码。实测 28 KB 随机文档藏入自动图后，PNG 小于 160 KB 且可完整解密。

## 使用方式

### 藏入

1. 选择单个文档或代码仓库文件夹，确认 `.gitignore` 与 `.git` 选项。
2. 添加一张或多张载体图片，也可以点击 **生成测试图** 快速试用，或完全不选载体直接让程序自动生成。
3. 选择 1-bit / 2-bit 深度与分片上限，设置密码并选择输出位置。
4. 点击 **开始加密藏入**。结果会保存到输出位置下新建的 `名称-pxvault/` 子文件夹中。

### 取回

1. 切到 **从图取回**，选择部分藏图或藏图所在文件夹（乱序、混有普通照片都可以）。
2. 在分组卡片确认“分片齐全”，输入密码点击 **解密并预览**。
3. 核对文件树和 SHA-256，选择导出文件夹并点击 **导出全部文件**。未勾选“允许覆盖同名文件”时遇到同名文件会整体中止。

### 传输铁律

**务必通过“文件 / 原图附件”发送 PNG。** 微信非原图、QQ/网页转 JPG、截图、缩放、加滤镜都会破坏像素最低位，导致分片无法识别或 AEAD 校验失败。

## 开发与构建

环境要求：Node.js 20+、pnpm、Rust 1.85+（本机使用 Rust 1.100.1 验证）。macOS 需要 Xcode Command Line Tools。

```bash
cd pixel-vault
pnpm install

# 启动桌面开发模式
pnpm tauri dev

# 单元测试与前端生产构建
cargo test --manifest-path src-tauri/Cargo.toml
pnpm test
pnpm build

# 浏览器 UI 冒烟与截图（自动启动 Vite 与无头 Chrome）
pnpm test:ui

# 打包当前平台桌面安装包（macOS 示例）
pnpm tauri build
```

直接运行桌面开发模式时，界面按钮会打开原生文件/目录对话框；在普通浏览器运行 `pnpm dev` 时，界面会自动显示“界面预览模式”并允许填充模拟素材，以便纯前端预览。密码与真实文件处理只走 Rust 后端。

### 本机已生成的 macOS 调试版 `.app`

```text
src-tauri/target/debug/bundle/macos/PixelVault.app
```

未使用 Apple Developer 证书签名，首次打开如被 Gatekeeper 拦截，可在 Finder 中右键选择“打开”。正式分发建议运行 `pnpm tauri build` 生成 release 包并配置签名与公证。

## 目录结构

```text
pixel-vault/
├── src/                       # React 界面、预览适配器、格式化与树构建工具
├── scripts/ui-smoke.mjs       # 基于 Chrome DevTools Protocol 的零依赖 UI 冒烟脚本
├── docs/research.md           # 同类工具、算法、格式、威胁模型与边界调研
├── docs/screenshots/          # UI 冒烟测试实际截图
└── src-tauri/src/
    ├── format.rs              # 96B 自描述分片头与 Argon2id 档位
    ├── crypto.rs              # Argon2id + XChaCha20-Poly1305 + Zeroizing
    ├── stego.rs               # RGB LSB 嵌入/提取、Alpha 保护与 PSNR
    ├── archive.rs             # .gitignore 打包、Zip Slip/软链/冲突防护解压
    ├── pipeline.rs            # 容量规划、自动补图、分组扫描、乱序重组与测试
    └── lib.rs                 # Tauri 异步命令、内存预览会话与原生插件
```

## 测试覆盖与边界

- Rust 测试覆盖：1-bit/2-bit LSB 往返与 Alpha 不变、错误密码与 AAD 篡改检测、分片头校验、`.gitignore` 与 `.git` 排除、软链接跳过、Zip Slip 拒绝、同名冲突预检、多图分片 + 自动补图端到端、乱序/重复副本/缺片处理、容量不足拒绝且不写半成品。
- 单批原始输入上限 **512 MiB**（内存内 ZIP），解压未压缩总量上限 **2 GiB**。当前版本未做独立第三方密码学审计。
- 详细设计与引用来源见 [docs/research.md](docs/research.md)。

## License

[MIT](./LICENSE) © 2026 superjunjie
