# Quiddre Browser

基于 Chromium 的浏览器外壳，为 Quiddre OS 设计。视觉语言沿用 Quiddre 的轨道体系：标签是挂在轨道上的节点，窗口控制是一枚舱口环，没有沿用苹果或 Windows 的任何控件形态。

## 运行

```bash
npm install
npm start
```

首次运行如果 Electron 二进制没下载下来（国内网络常见），手动补一次：

```bash
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ node node_modules/electron/install.js
```

## 结构

```
main.js              主进程：窗口、标签管理、会话、下载、快捷键
preload.js           白名单 IPC 桥，只暴露工具栏需要的接口
src/index.html       工具栏界面
src/style.css        全部视觉，纯 CSS 绘制，无图片依赖
src/app.js           工具栏交互逻辑
scripts/gen-icon.sh  用 ImageMagick 生成图标，仓库不存二进制图标
electron-builder.yml 打包配置
```

图标不是随仓库发布的文件，克隆后先跑一次：

```bash
bash scripts/gen-icon.sh    # 需要 imagemagick
```

## Linux

已在 Ubuntu 22.04（glibc 2.35）实机验证：启动、必应首页加载、Ctrl+T 新建标签、两个标签并存均正常。构建机 glibc 低于目标系统才安全，所以在 22.04 上打出来的包可以直接装进 Linux Mint 22.3（glibc 2.39）。

无桌面环境时用 Xvfb 跑：

```bash
Xvfb :99 -screen 0 1920x1080x24 &
DISPLAY=:99 npm start -- --no-sandbox
```

容器里以 root 运行、或有 AppArmor 限制的环境，才需要 `--no-sandbox`；正常桌面安装后用 deb 自带的 chrome-sandbox（SUID 4755）即可。

## 实现要点

- **进程模型**：`BaseWindow` + 每标签一个 `WebContentsView`，标签之间进程隔离。
- **安全**：标签页 `sandbox: true`、`contextIsolation: true`、`nodeIntegration: false`，网页无法触达主进程；工具栏走 preload 白名单。
- **会话隔离**：普通模式 `persist:main`，无痕模式用内存 partition，关掉即清。
- **权限**：默认拒绝摄像头、麦克风、定位等敏感权限，只放行全屏。需要时在 `bindSession` 里加白名单。
- **地址栏**：识别协议头、域名、IP、localhost，其余按搜索词交给 Bing。
- **下载**：接管 `will-download`，进度在工具栏的下载面板里显示。

## 快捷键

| 组合 | 动作 |
| --- | --- |
| Ctrl+T | 新建标签页 |
| Ctrl+Shift+T | 恢复关闭的标签页 |
| Ctrl+W | 关闭当前标签页 |
| Ctrl+N | 无痕标签页 |
| Ctrl+L | 聚焦地址栏 |
| Ctrl+R / F5 | 刷新 |
| Ctrl+Tab | 切换标签页 |
| Ctrl+= / Ctrl+- / Ctrl+0 | 缩放 |
| F12 | 开发者工具 |

## 打包

```bash
npm i -D electron-builder
bash scripts/gen-icon.sh   # 先出图标，否则 electron-builder 报缺图标
npm run dist:win           # Windows：NSIS 安装版 + portable 绿色版
npm run dist:linux         # Linux：AppImage + deb
```

Linux 包必须在 glibc 不低于目标系统的机器上构建，Linux Mint 22.3 对应 glibc 2.39，在 Ubuntu 22.04 上构建出来的包向上兼容。deb 装到 `/opt/quiddre-browser/`，同时写入 `/usr/share/applications/quiddre-browser.desktop` 与 hicolor 图标。

## 已知限制

- 还没有书签、历史记录、密码管理、扩展。
- 页面加载失败时是空白页，没有错误页。
- 工具栏的下拉面板靠临时扩大视图区域实现，不是独立窗口。
- 中文界面硬编码在 HTML 里，还没做多语言。
- 没有单实例锁，重复启动会开两个进程共用一个配置目录。

## 在 Quiddre OS 里的位置

作为系统第一方应用随 ISO 预装，默认浏览器。AppImage 不适合放进只读 squashfs 的 Live 环境，发行版里用 deb。

## 许可

本项目代码采用 MIT 许可，全文见 [LICENSE](LICENSE)。可自由使用、修改、商用与闭源分发，只需保留版权与许可声明；作者不对使用后果承担责任。

Electron、Chromium 及其依赖不适用 MIT：它们分别为 MIT、BSD 等各自许可，分发安装包时需随包附带 Electron 与 Chromium 的 LICENSE 文件（electron-builder 默认会汇入 licenses）；ImageMagick（仅用于生成图标）遵循其 ImageMagick 许可。
