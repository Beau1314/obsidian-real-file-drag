const { Plugin, PluginSettingTab, Setting, Notice } = require("obsidian");

const DEFAULT_SETTINGS = {
  modifier: "alt", // "alt" | "ctrl" | "shift"
  useThumbnails: true, // image files drag with a real thumbnail
  alsoCopyToClipboard: false, // additionally copy file to system clipboard (Windows)
  dragFolders: true, // also allow dragging folders out
};

const IMAGE_EXTS = ["png", "jpg", "jpeg", "gif", "bmp", "webp", "ico"];

module.exports = class RealFileDragPlugin extends Plugin {
  async onload() {
    await this.loadSettings();
    this.addSettingTab(new RealFileDragSettingTab(this.app, this));

    let pending = null; // { path, isFolder, x, y }

    // Arm a potential real-file drag on modifier+mousedown over a
    // file-explorer item (file or folder).
    this._onMouseDown = (evt) => {
      if (evt.button !== 0 || !this.modifierDown(evt)) return;
      const hit = this.hitExplorerItem(evt.target);
      if (!hit) return;
      pending = { path: hit.path, isFolder: hit.isFolder, x: evt.clientX, y: evt.clientY };
    };

    // Once the pointer travels enough with the button held, hand the drag
    // to the OS as a real file drag.
    this._onMouseMove = (evt) => {
      if (!pending) return;
      if (!(evt.buttons & 1)) { pending = null; return; }
      const dx = evt.clientX - pending.x;
      const dy = evt.clientY - pending.y;
      if (dx * dx + dy * dy < 36) return; // 6px threshold

      const { path } = pending;
      pending = null;
      this.startOsDrag(path);
    };

    this._onMouseUp = () => { pending = null; };

    // Suppress Obsidian's own HTML5 reference-drag while the modifier is held.
    this._onDragStart = (evt) => {
      if (!this.modifierDown(evt)) return;
      if (!this.hitExplorerItem(evt.target)) return;
      evt.preventDefault();
      evt.stopPropagation();
    };

    document.addEventListener("mousedown", this._onMouseDown, true);
    document.addEventListener("mousemove", this._onMouseMove, true);
    document.addEventListener("mouseup", this._onMouseUp, true);
    document.addEventListener("dragstart", this._onDragStart, true);
  }

  onunload() {
    document.removeEventListener("mousedown", this._onMouseDown, true);
    document.removeEventListener("mousemove", this._onMouseMove, true);
    document.removeEventListener("mouseup", this._onMouseUp, true);
    document.removeEventListener("dragstart", this._onDragStart, true);
  }

  modifierDown(evt) {
    switch (this.settings.modifier) {
      case "ctrl": return evt.ctrlKey && !evt.altKey && !evt.shiftKey && !evt.metaKey;
      case "shift": return evt.shiftKey && !evt.altKey && !evt.ctrlKey && !evt.metaKey;
      default: return evt.altKey && !evt.ctrlKey && !evt.shiftKey && !evt.metaKey;
    }
  }

  hitExplorerItem(target) {
    if (!target || !target.closest) return null;
    const fileEl = target.closest(".nav-file-title");
    if (fileEl) {
      const path = fileEl.getAttribute("data-path");
      return path ? { path, isFolder: false } : null;
    }
    if (this.settings.dragFolders) {
      const folderEl = target.closest(".nav-folder-title");
      if (folderEl) {
        const path = folderEl.getAttribute("data-path");
        return path ? { path, isFolder: true } : null;
      }
    }
    return null;
  }

  getAbsolutePath(vaultPath) {
    const base = this.app.vault.adapter.getBasePath();
    const joined = base.replace(/[\\/]+$/, "") + "/" + vaultPath;
    return joined.replace(/\//g, "\\");
  }

  startOsDrag(vaultPath) {
    const absPath = this.getAbsolutePath(vaultPath);

    if (this.settings.alsoCopyToClipboard) {
      this.copyFileToClipboard(absPath).catch((e) =>
        console.error("[real-file-drag] clipboard copy failed:", e)
      );
    }

    try {
      const { remote, nativeImage } = require("electron");
      const wc = remote.getCurrentWebContents();
      const icon = this.makeIcon(nativeImage, absPath, vaultPath);
      wc.startDrag({ file: absPath, icon });
    } catch (e) {
      new Notice("Real File Drag 失败: " + e.message, 6000);
      console.error("[real-file-drag] startDrag failed:", e);
    }
  }

  // Drag image: real thumbnail for image files, extension badge otherwise.
  makeIcon(nativeImage, absPath, vaultPath) {
    const ext = (vaultPath.split(".").pop() || "").toLowerCase();

    if (this.settings.useThumbnails && IMAGE_EXTS.includes(ext)) {
      try {
        let img = nativeImage.createFromPath(absPath);
        if (!img.isEmpty()) {
          const size = img.getSize();
          const scale = Math.min(128 / size.width, 128 / size.height, 1);
          if (scale < 1) {
            img = img.resize({
              width: Math.max(1, Math.round(size.width * scale)),
              height: Math.max(1, Math.round(size.height * scale)),
            });
          }
          return img;
        }
      } catch (e) {
        console.warn("[real-file-drag] thumbnail failed, using badge:", e);
      }
    }

    try {
      const label = (ext || "file").toUpperCase().slice(0, 5);
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#4a4a4a";
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 18px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, 32, 32);
      return nativeImage.createFromDataURL(canvas.toDataURL("image/png"));
    } catch (e) {
      return nativeImage.createEmpty();
    }
  }

  // Copy a real file to the Windows clipboard (like Ctrl+C in Explorer).
  copyFileToClipboard(absPath) {
    return new Promise((resolve, reject) => {
      if (process.platform !== "win32") {
        reject(new Error("clipboard copy is only implemented on Windows"));
        return;
      }
      const { execFile } = require("child_process");
      const escaped = absPath.replace(/'/g, "''");
      execFile(
        "powershell",
        ["-NoProfile", "-Command", `Set-Clipboard -Path '${escaped}'`],
        { windowsHide: true, timeout: 10000 },
        (err, stdout, stderr) => {
          if (err) reject(new Error(stderr || err.message));
          else resolve();
        }
      );
    });
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
};

class RealFileDragSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "Real File Drag" });

    new Setting(containerEl)
      .setName("触发修饰键")
      .setDesc(
        "按住该键拖拽文件列表中的文件 = 真实文件拖拽；不按 = Obsidian 默认的引用拖拽。" +
        "注意：Ctrl 与文件列表多选冲突，Shift 与范围选择冲突，推荐 Alt。"
      )
      .addDropdown((d) =>
        d
          .addOption("alt", "Alt")
          .addOption("ctrl", "Ctrl")
          .addOption("shift", "Shift")
          .setValue(this.plugin.settings.modifier)
          .onChange(async (v) => {
            this.plugin.settings.modifier = v;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("图片使用真实缩略图")
      .setDesc("拖拽图片时跟随鼠标显示图片缩略图；关闭则显示扩展名角标。")
      .addToggle((t) =>
        t.setValue(this.plugin.settings.useThumbnails).onChange(async (v) => {
          this.plugin.settings.useThumbnails = v;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("支持拖拽文件夹")
      .setDesc("允许用修饰键把文件列表中的文件夹整个拖出。")
      .addToggle((t) =>
        t.setValue(this.plugin.settings.dragFolders).onChange(async (v) => {
          this.plugin.settings.dragFolders = v;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("同时复制到剪贴板（Windows）")
      .setDesc(
        "拖拽时额外把文件复制进系统剪贴板，作为不支持拖拽页面的兜底：" +
        "到页面里 Ctrl+V 即可上传。注意会覆盖你当前的剪贴板内容。"
      )
      .addToggle((t) =>
        t.setValue(this.plugin.settings.alsoCopyToClipboard).onChange(async (v) => {
          this.plugin.settings.alsoCopyToClipboard = v;
          await this.plugin.saveSettings();
        })
      );
  }
}
