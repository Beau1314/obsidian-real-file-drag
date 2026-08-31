# Real File Drag

一个 Obsidian 桌面端插件：按住修饰键从文件列表拖出**真实文件**，而不是 Obsidian 的引用链接。

效果和从 Windows 资源管理器 / macOS Finder 拖文件完全一样——可以直接拖到：

- Chrome / Firefox 等外部浏览器里的网页（AI 画布、上传控件、邮箱附件……）
- Obsidian 官方 Web Viewer 核心插件打开的网页
- 桌面、其他任意支持文件拖放的应用

典型场景：在 updream、libTV 等画布类工具里，把 Obsidian 中的参考图、视频、`.md` / `.txt` 提示词直接拖进去变成节点。

## 用法

| 操作 | 效果 |
|------|------|
| 正常拖拽 | Obsidian 默认行为（引用/路径），不受影响 |
| **Alt + 拖拽**（默认） | 真实文件的系统级拖拽 |

支持文件列表中的任意文件（图片、视频、音频、pdf、md、txt……）以及整个文件夹。

拖拽图片时，跟随鼠标显示真实缩略图；其他文件显示扩展名角标。

## 安装（BRAT）

1. 安装社区插件 [BRAT](https://github.com/TfTHacker/obsidian42-brat)
2. BRAT → Add Beta Plugin → 填入本仓库地址：
   `https://github.com/Beau1314/obsidian-real-file-drag`
3. 在设置 → 第三方插件中启用 **Real File Drag**

## 设置项

| 选项 | 说明 |
|------|------|
| 触发修饰键 | Alt（默认）/ Ctrl / Shift。推荐 Alt：Ctrl 与文件列表多选冲突，Shift 与范围选择冲突 |
| 图片使用真实缩略图 | 拖拽时显示图片缩略图，关闭则显示扩展名角标 |
| 支持拖拽文件夹 | 允许把整个文件夹拖出 |
| 同时复制到剪贴板（Windows） | 拖拽时额外复制文件到系统剪贴板，对只认粘贴不认拖拽的页面可 Ctrl+V 兜底（会覆盖剪贴板，默认关闭） |

## 已知限制

- 仅桌面端（`isDesktopOnly`），移动端无意义
- 一次拖一个文件（Electron `startDrag` 限制），多文件可用剪贴板模式迂回
- 拖拽起点仅覆盖左侧文件列表，编辑器内链接不支持
- 剪贴板兜底仅实现了 Windows（PowerShell `Set-Clipboard`）

## 技术说明

Obsidian 基于 Electron。插件在按住修饰键拖拽时，通过 `remote.getCurrentWebContents().startDrag()` 发起操作系统级文件拖拽，目标应用收到的就是真实文件；后续如何处理（变节点、上传、复制）完全由目标应用决定。

关键实现细节：拖拽图标必须在**渲染进程**用 `nativeImage` 创建；用 `remote.nativeImage` 在主进程侧创建会导致 `startDrag` 被静默吞掉（拖拽不生效）。

## License

MIT
