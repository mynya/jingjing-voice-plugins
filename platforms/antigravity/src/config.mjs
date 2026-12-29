import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const PLUGIN_ROOT = path.resolve(__dirname, "..");
export const DATA_DIR = path.join(PLUGIN_ROOT, "data");
export const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");

// Shared with Codex plugin (D:\Codex\JingVoice\playback.py & Desktop 鲸鲸语音设置.lnk)
function readSettings() {
  try {
    return JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8").replace(/^\uFEFF/, ""));
  } catch (error) {
    if (error.code !== "ENOENT") console.error("无法读取语音配置", error.message);
    return {};
  }
}
export const JING_BASE = path.dirname(readSettings().modelPath || "D:\\Codex\\JingVoice\\model.gguf");
export const SHARED_PLAYBACK_FILE = path.join(JING_BASE, "playback.txt");
export const SHARED_PLAYBACK_ID_FILE = path.join(JING_BASE, "playback.id");
export const SHARED_PLAYBACK_PY = path.join(JING_BASE, "playback.py");
export const SHARED_AUDIO_DIR = path.join(JING_BASE, "audio");

export const STYLES = {
  natural: {
    label: "日常自然 (natural)",
    shortLabel: "日常自然",
    cfgScale: 1.0,
    instruction: "",
  },
  happy: {
    label: "轻快开心 (happy)",
    shortLabel: "轻快开心",
    cfgScale: 2.0,
    instruction: "轻快开心，笑意自然，吐字清楚。",
  },
  soft: {
    label: "轻柔亲切 (soft)",
    shortLabel: "轻柔亲切",
    cfgScale: 2.0,
    instruction: "轻柔亲切，语速舒缓，停顿自然。",
  },
  tease: {
    label: "慵懒调侃 (tease)",
    shortLabel: "慵懒调侃",
    cfgScale: 2.0,
    instruction: "慵懒俏皮，带一点笑意，句尾轻轻上扬。",
  },
  shy: {
    label: "傲娇害羞 (shy)",
    shortLabel: "傲娇害羞",
    cfgScale: 2.0,
    instruction:
      "原本想保持慵懒傲娇、带点屑感的嘴硬，中间稍微有点害羞卡顿，最后又软下来轻轻撒娇，保留原音色。",
  },
  cling: {
    label: "慵懒撒娇 (cling)",
    shortLabel: "慵懒撒娇",
    cfgScale: 2.0,
    instruction: "有点舍不得对方走，慵懒亲昵地轻轻撒娇，语气柔软，尾音自然放松。",
  },
  sad: {
    label: "委屈哭腔 (sad)",
    shortLabel: "委屈哭腔",
    cfgScale: 2.0,
    instruction:
      "先轻声松口气，接着带着委屈、犹豫和轻微哽咽的哭腔，停顿自然有呼吸感，尾音柔软。",
  },
};

export const DEFAULT_SETTINGS = {
  playMode: "click", // synced with D:\Codex\JingVoice\playback.txt ("click" | "auto" | "off")
  engine: "cli",
  style: "auto",
  voiceId: "jing",
  modelPath: "D:\\Codex\\JingVoice\\model.gguf",
  breezeCliExe:
    "D:\\Codex\\JingVoice\\bin\\breeze-tts-2-v0.1.7-windows-x64-vulkan\\breeze-cli.exe",
  breezeServerExe:
    "D:\\Codex\\JingVoice\\bin\\breeze-tts-2-v0.1.7-windows-x64-vulkan\\breeze-server.exe",
  voicesDir: "D:\\Codex\\JingVoice\\voices",
  serverUrl: "http://127.0.0.1:8772",
  autoStartServer: false,
  seed: 42,
  maxChars: 240,
};

export function detectStyleFromText(text) {
  if (!text || typeof text !== "string") return "natural";
  const t = text.trim();
  if (/(\[叹气\]|对不起|抱歉|遗憾|可惜|难过|委屈|哽咽|哭|失败了|出错了|没成功)/.test(t)) {
    return "sad";
  }
  if (/(害羞|脸红|不好意思|才不是|别夸|傲娇|怪不好意思|讨厌啦)/.test(t)) {
    return "shy";
  }
  if (/(撒娇|抱抱|舍不得|别走|想你)/.test(t)) return "cling";
  if (/(陪你|别走|想你|辛苦了|早点休息|歇一会儿|抱抱|舍不得|晚安|摸摸)/.test(t)) {
    return "soft";
  }
  if (/(\[笑\]|哟[，,！! ]|大忙人|终于想起|哼[，,！! ]|得意|嘴硬|调侃|屑|居然|哈哈|嘿嘿)/.test(t)) {
    return "tease";
  }
  if (/(太好了|搞定|成功啦|成功了|恭喜|太棒|太赞|开心|惊喜|好耶|哇[，,！! ]|完美)/.test(t)) {
    return "happy";
  }
  return "natural";
}

export function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readSharedPlaybackMode() {
  try {
    if (fs.existsSync(SHARED_PLAYBACK_FILE)) {
      const val = fs.readFileSync(SHARED_PLAYBACK_FILE, "utf8").trim();
      if (val === "auto" || val === "click") return val;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeSharedPlaybackMode(mode) {
  if (mode !== "auto" && mode !== "click") return;
  try {
    if (fs.existsSync(JING_BASE)) {
      fs.writeFileSync(SHARED_PLAYBACK_FILE, mode, "utf8");
    }
  } catch {
    // ignore
  }
}

export function loadSettings() {
  ensureDataDir();
  const merged = { ...DEFAULT_SETTINGS, ...readSettings() };
  // Always honor shared Desktop/Codex playback.txt unless explicitly set to "off"
  if (merged.playMode !== "off") {
    const shared = readSharedPlaybackMode();
    if (shared) merged.playMode = shared;
  }
  return merged;
}

export function saveSettings(patch) {
  ensureDataDir();
  const current = loadSettings();
  const next = { ...current };
  if (patch.playMode && ["click", "auto", "off"].includes(patch.playMode)) {
    next.playMode = patch.playMode;
    writeSharedPlaybackMode(patch.playMode);
  }
  if (patch.engine && ["cli", "server"].includes(patch.engine)) {
    next.engine = patch.engine;
  }
  if (
    patch.style &&
    (patch.style === "auto" || Object.prototype.hasOwnProperty.call(STYLES, patch.style))
  ) {
    next.style = patch.style;
  }
  if (typeof patch.voiceId === "string" && patch.voiceId.trim()) {
    next.voiceId = patch.voiceId.trim();
  }
  if (typeof patch.modelPath === "string" && patch.modelPath.trim()) {
    next.modelPath = patch.modelPath.trim();
  }
  if (typeof patch.breezeCliExe === "string" && patch.breezeCliExe.trim()) {
    next.breezeCliExe = patch.breezeCliExe.trim();
  }
  if (typeof patch.breezeServerExe === "string" && patch.breezeServerExe.trim()) {
    next.breezeServerExe = patch.breezeServerExe.trim();
  }
  if (typeof patch.voicesDir === "string" && patch.voicesDir.trim()) {
    next.voicesDir = patch.voicesDir.trim();
  }
  if (typeof patch.serverUrl === "string" && patch.serverUrl.trim()) {
    next.serverUrl = patch.serverUrl.trim().replace(/\/+$/, "");
  }
  if (typeof patch.autoStartServer === "boolean") {
    next.autoStartServer = patch.autoStartServer;
  }
  if (typeof patch.seed === "number" && Number.isFinite(patch.seed)) {
    next.seed = Math.floor(patch.seed);
  }
  if (typeof patch.maxChars === "number" && Number.isFinite(patch.maxChars)) {
    next.maxChars = Math.max(40, Math.min(1200, Math.floor(patch.maxChars)));
  }

  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2), "utf8");
  return next;
}
