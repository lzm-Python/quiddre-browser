# Quiddre Browser

基于 Chromium 的浏览器外壳，为 Quiddre OS 设计。视觉语言沿用 Quiddre 的轨道体系：标签是挂在轨道上的节点，窗口控制是一枚舱口环，没有沿用苹果或 Windows 的任何控件形态。

0.2.0 起视觉层换成中性石墨配色：层次靠填充差和 1px 边框建立，不用霓虹发光；强调色是一支柔和的蓝；标签、地址栏、按钮统一收到 7～12px 的小圆角。支持深色与浅色两套主题，菜单里一键切换，选择存在 `userData/theme.txt`，重启保留。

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
src/style.css        工具栏全部视觉，纯 CSS 绘制，无图片依赖
src/newtab.html      新标签页 Quiddre Search：多引擎、自定义 %s 模板、网址直开
src/app.js           工具栏交互逻辑（含主题切换）
electron-builder.yml 打包配置
```

## 实现要点

- **进程模型**：`BaseWindow` + 每标签一个 `WebContentsView`，标签之间进程隔离。
- **安全**：标签页 `sandbox: true`、`contextIsolation: true`、`nodeIntegration: false`，网页无法触达主进程；工具栏走 preload 白名单。
- **会话隔离**：普通模式 `persist:main`，无痕模式用内存 partition，关掉即清。
- **权限**：默认拒绝摄像头、麦克风、定位等敏感权限，只放行全屏。需要时在 `bindSession` 里加白名单。
- **地址栏**：识别协议头、域名、IP、localhost，其余按搜索词交给 Quiddre Search 页（默认秘塔，可切必应/Brave/Mojeek/百度或自定义模板）。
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
npm run dist:win      # Windows：NSIS 安装版 + portable 绿色版
npm run dist:linux    # Linux：AppImage + deb
```

图标放在 `build/icon.png`，至少 512×512。Linux 包必须在 glibc 不低于目标系统的机器上构建，Linux Mint 22.3 对应 glibc 2.39。

## 已知限制

- 还没有书签、历史记录、密码管理、扩展。
- 页面加载失败时是空白页，没有错误页。
- 工具栏的下拉面板靠临时扩大视图区域实现，不是独立窗口。
- 中文界面硬编码在 HTML 里，还没做多语言。\n- 主题只有深浅两档，不跟随系统。

## 在 Quiddre OS 里的位置

装到 `/opt/quiddre/browser/`，配 `/usr/share/applications/quiddre-browser.desktop`，作为系统第一方应用随 ISO 预装。AppImage 不适合放进只读 squashfs 的 Live 环境，发行版里用 deb。