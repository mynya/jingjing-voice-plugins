import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import {
  PLUGIN_ROOT,
  DATA_DIR,
  STYLES,
  JING_BASE,
  SHARED_AUDIO_DIR,
  SHARED_PLAYBACK_ID_FILE,
  SHARED_PLAYBACK_PY,
  loadSettings,
  saveSettings,
  ensureDataDir,
  detectStyleFromText,
} from "../src/config.mjs";
import {
  checkServerHealth,
  startBreezeServer,
  stopBreezeServer,
  synthesizeSpeech,
  cleanTextForSpeech,
} from "../src/tts-client.mjs";

const PLAYER_URI = "ui://jingjing-voice/player.html";
const SETTINGS_URI = "ui://jingjing-voice/settings.html";
const PLAYER_HTML_PATH = path.join(PLUGIN_ROOT, "ui", "dist", "player.html");
const SETTINGS_HTML_PATH = path.join(PLUGIN_ROOT, "ui", "dist", "settings.html");

const STYLE_ENUM = z.enum([
  "auto",
  "natural",
  "happy",
  "soft",
  "tease",
  "shy",
  "cling",
  "sad",
]);

// In-memory LRU cache: key -> { wavPath, dataUrl, contentType, bytes, style }
const audioCache = new Map();
function cacheGet(key) {
  if (!audioCache.has(key)) return null;
  const val = audioCache.get(key);
  audioCache.delete(key);
  audioCache.set(key, val);
  return val;
}
function cacheSet(key, val) {
  if (audioCache.has(key)) audioCache.delete(key);
  audioCache.set(key, val);
  if (audioCache.size > 20) {
    const oldest = audioCache.keys().next().value;
    audioCache.delete(oldest);
  }
}

function saveWavToAudioDir(wavBuffer) {
  const dir = fs.existsSync(JING_BASE) ? SHARED_AUDIO_DIR : DATA_DIR;
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, `Jing-${crypto.randomBytes(8).toString("hex")}.wav`);
  fs.writeFileSync(filePath, wavBuffer);
  return filePath;
}

function playWavViaCodexHelper(wavPath, manual = true) {
  if (fs.existsSync(SHARED_PLAYBACK_PY)) {
    const token = crypto.randomBytes(16).toString("hex");
    try {
      fs.writeFileSync(SHARED_PLAYBACK_ID_FILE, token, "utf8");
    } catch {}
    const exe = "pythonw.exe";
    const child = spawn(exe, ["-I", SHARED_PLAYBACK_PY, manual ? "--manual" : "--play", wavPath, token], {
      cwd: JING_BASE,
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.on("error", (err) => console.error("无法启动播放器", err.message));
    child.unref();
    return;
  }

  // Fallback to PowerShell SoundPlayer
  const psScript = path.join(PLUGIN_ROOT, "hooks", "play-wav.ps1");
  const child = spawn(
    "powershell.exe",
    [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-WindowStyle",
      "Hidden",
      "-File",
      psScript,
      "-Path",
      wavPath,
    ],
    { detached: true, stdio: "ignore", windowsHide: true }
  );
  child.unref();
}

function stopPlayback() {
  try {
    if (fs.existsSync(JING_BASE)) {
      fs.writeFileSync(SHARED_PLAYBACK_ID_FILE, "stop", "utf8");
    }
  } catch {}
}

async function synthesizeAndCache(text, styleName, settings) {
  const chosenStyle =
    styleName && styleName !== "auto" && Object.prototype.hasOwnProperty.call(STYLES, styleName)
      ? styleName
      : settings.style && settings.style !== "auto" && Object.prototype.hasOwnProperty.call(STYLES, settings.style)
      ? settings.style
      : detectStyleFromText(text);

  const automatic = (!styleName || styleName === "auto") && (!settings.style || settings.style === "auto");
  const key = `${automatic}|${settings.modelPath}|${fs.statSync(settings.modelPath, {throwIfNoEntry:false})?.size}|${settings.voiceId}|${chosenStyle}|${settings.seed}|${text}`;
  const cached = cacheGet(key);
  if (cached && cached.wavPath && fs.existsSync(cached.wavPath)) {
    return { ...cached, cached: true };
  }

  const result = await synthesizeSpeech(text, chosenStyle, { ...settings, automatic }, "wav");
  const wavPath = saveWavToAudioDir(result.buffer);

  let dataUrl = "";
  if (result.buffer.length <= 680 * 1024) {
    dataUrl = `data:${result.contentType};base64,${result.buffer.toString("base64")}`;
  }

  const entry = {
    wavPath,
    dataUrl,
    contentType: result.contentType,
    bytes: result.buffer.length,
    style: result.style,
  };
  cacheSet(key, entry);
  return { ...entry, cached: false };
}

const server = new McpServer({
  name: "jingjing-voice",
  version: "1.1.0",
});

server.registerResource(
  "jingjing-player-ui",
  PLAYER_URI,
  {
    title: "鲸鱼娘内嵌语音播放条",
    description: "聊天内嵌的紧凑型语音播放条",
    mimeType: "text/html;profile=mcp-app",
    _meta: {
      ui: { prefersBorder: false },
      "com.google.antigravity/ui": { scrollable: false },
    },
  },
  async () => ({
    contents: [
      {
        uri: PLAYER_URI,
        mimeType: "text/html;profile=mcp-app",
        text: fs.readFileSync(PLAYER_HTML_PATH, "utf8"),
      },
    ],
  })
);

server.registerResource(
  "jingjing-settings-ui",
  SETTINGS_URI,
  {
    title: "鲸鱼娘语音设置",
    description: "与桌面「鲸鲸语音设置」同步，管理点击播放/自动播放模式与语气风格",
    mimeType: "text/html;profile=mcp-app",
    _meta: { ui: { prefersBorder: true } },
  },
  async () => ({
    contents: [
      {
        uri: SETTINGS_URI,
        mimeType: "text/html;profile=mcp-app",
        text: fs.readFileSync(SETTINGS_HTML_PATH, "utf8"),
      },
    ],
  })
);

// Tool 1: Inline voice player (mirrors Codex say.py + playback.py)
server.registerTool(
  "jingjing_speak",
  {
    title: "鲸鱼娘语音播报条",
    description:
      "为当前回复在聊天中嵌入鲸鱼娘语音播放按钮条。自动播放模式下会在后台离线合成并用 Windows winsound 自动朗读一次；点击播放模式下按需合成。",
    inputSchema: {
      text: z.string().min(1).describe("待朗读的自然口语中文文本（不含代码块和 Markdown）"),
      style: STYLE_ENUM.optional().describe("可选语气预设；传 auto 或留空则按文本情绪自动识别"),
    },
    _meta: { ui: { resourceUri: PLAYER_URI } },
  },
  async ({ text, style }) => {
    const settings = loadSettings();
    const cleaned = cleanTextForSpeech(text, settings.maxChars ?? 240);
    const chosenStyle =
      style && style !== "auto" && Object.prototype.hasOwnProperty.call(STYLES, style)
        ? style
        : settings.style && settings.style !== "auto" && Object.prototype.hasOwnProperty.call(STYLES, settings.style)
        ? settings.style
        : detectStyleFromText(cleaned);

    // If auto mode is enabled (synced with D:\Codex\JingVoice\playback.txt), synthesize & autoplay via playback.py in background
    if (settings.playMode === "auto" && cleaned) {
      synthesizeAndCache(cleaned, style, settings)
        .then((entry) => {
          // Re-check playMode before playing
          if (loadSettings().playMode === "auto") {
            playWavViaCodexHelper(entry.wavPath, false);
          }
        })
        .catch(() => {});
    }

    const styleMeta = STYLES[chosenStyle] || STYLES.natural;
    return {
      content: [
        {
          type: "text",
          text:
            settings.playMode === "off"
              ? "鲸鱼娘语音当前已关闭（可在播放条或设置中重新开启）。"
              : `已生成鲸鱼娘语音播放条（模式：${settings.playMode === "auto" ? "自动播放" : "点击播放"}，语气：${styleMeta.shortLabel}）。`,
        },
      ],
      structuredContent: {
        text: cleaned,
        style: style && style !== "auto" ? style : settings.style || "auto",
        playMode: settings.playMode,
        styles: Object.fromEntries(
          [["auto","自动语气"], ...Object.entries(STYLES).map(([k, v]) => [k, v.shortLabel])]
        ),
      },
    };
  }
);

// Tool 2: Settings panel
server.registerTool(
  "jingjing_settings",
  {
    title: "鲸鱼娘语音设置",
    description:
      "打开鲸鱼娘语音设置面板，或直接修改播放模式（click=点击播放 / auto=自动播放 / off=关闭）与默认语气风格。与桌面「鲸鲸语音设置」共用 playback.txt。",
    inputSchema: {
      playMode: z.enum(["click", "auto", "off"]).optional(),
      style: STYLE_ENUM.optional(),
    },
    _meta: {
      ui: { resourceUri: SETTINGS_URI },
      "com.google.antigravity/ui": {
        entrypoints: [
          { type: "aux_pane", title: "鲸鱼娘语音设置" },
          { type: "global", title: "鲸鱼娘语音" },
        ],
      },
    },
  },
  async ({ playMode, style } = {}) => {
    let settings = loadSettings();
    if (playMode || style) {
      settings = saveSettings({
        ...(playMode ? { playMode } : {}),
        ...(style ? { style } : {}),
      });
    }
    const health = await checkServerHealth(settings.serverUrl);
    return {
      content: [
        {
          type: "text",
          text: `鲸鱼娘语音当前设置：播放模式=${settings.playMode}（与桌面鲸鲸语音设置同步），默认语气=${settings.style}，引擎=${settings.engine}。`,
        },
      ],
      structuredContent: {
        settings,
        health,
        styles: {
          auto: "自动识别情绪 (auto)",
          ...Object.fromEntries(
            Object.entries(STYLES).map(([k, v]) => [k, v.label])
          ),
        },
      },
    };
  }
);

// App-only Tool 3: Synthesize on click
server.registerTool(
  "jingjing_synthesize",
  {
    title: "Synthesize speech",
    description: "App-only: synthesize speech via breeze-cli --te-cpu and return dataUrl or play on host.",
    inputSchema: {
      text: z.string().min(1),
      style: STYLE_ENUM.optional(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ text, style }) => {
    const settings = loadSettings();
    const entry = await synthesizeAndCache(text, style, settings);
    if (!entry.dataUrl) {
      playWavViaCodexHelper(entry.wavPath);
      return {
        content: [{ type: "text", text: "playing_on_host" }],
        structuredContent: {
          playedOnHost: true,
          bytes: entry.bytes,
          style: entry.style,
        },
      };
    }
    return {
      content: [{ type: "text", text: "ok" }],
      structuredContent: {
        dataUrl: entry.dataUrl,
        contentType: entry.contentType,
        bytes: entry.bytes,
        style: entry.style,
        cached: entry.cached,
      },
    };
  }
);

// App-only Tool 4: Play on host via playback.py winsound
server.registerTool(
  "jingjing_play_host",
  {
    title: "Play speech on host",
    description: "App-only: synthesize WAV and play directly via Windows winsound.",
    inputSchema: {
      text: z.string().min(1),
      style: STYLE_ENUM.optional(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ text, style }) => {
    const settings = loadSettings();
    const entry = await synthesizeAndCache(text, style, settings);
    playWavViaCodexHelper(entry.wavPath);
    return {
      content: [{ type: "text", text: "playing" }],
      structuredContent: { ok: true, bytes: entry.bytes },
    };
  }
);

// App-only Tool 5: Get settings
server.registerTool(
  "jingjing_get_settings",
  {
    title: "Get settings",
    description: "App-only: read current settings (synced with D:\\Codex\\JingVoice\\playback.txt).",
    inputSchema: {},
    _meta: { ui: { visibility: ["app"] } },
  },
  async () => {
    const settings = loadSettings();
    const health = await checkServerHealth(settings.serverUrl);
    return {
      content: [{ type: "text", text: "ok" }],
      structuredContent: {
        settings,
        health,
        styles: {
          auto: "自动识别情绪 (auto)",
          ...Object.fromEntries(
            Object.entries(STYLES).map(([k, v]) => [k, v.label])
          ),
        },
      },
    };
  }
);

// App-only Tool 6: Update settings
server.registerTool(
  "jingjing_update_settings",
  {
    title: "Update settings",
    description: "App-only: save settings and sync playback.txt.",
    inputSchema: {
      playMode: z.enum(["click", "auto", "off"]).optional(),
      engine: z.enum(["cli", "server"]).optional(),
      style: STYLE_ENUM.optional(),
      voiceId: z.string().optional(),
      modelPath: z.string().optional(),
      breezeCliExe: z.string().optional(),
      breezeServerExe: z.string().optional(),
      voicesDir: z.string().optional(),
      serverUrl: z.string().optional(),
      autoStartServer: z.boolean().optional(),
      seed: z.number().optional(),
      maxChars: z.number().optional(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async (patch) => {
    const settings = saveSettings(patch);
    const health = await checkServerHealth(settings.serverUrl);
    return {
      content: [{ type: "text", text: "saved" }],
      structuredContent: { settings, health },
    };
  }
);

// App-only Tool 7: Control server / stop playback
server.registerTool(
  "jingjing_server_control",
  {
    title: "Control server or stop playback",
    description: "App-only: start/stop breeze-server or stop active winsound playback.",
    inputSchema: {
      action: z.enum(["status", "start", "stop", "stop_audio"]),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ action }) => {
    const settings = loadSettings();
    if (action === "stop_audio") {
      stopPlayback();
      return {
        content: [{ type: "text", text: "stopped_audio" }],
        structuredContent: { ok: true, action },
      };
    }
    if (action === "start") {
      const res = await startBreezeServer(settings);
      return {
        content: [{ type: "text", text: "started" }],
        structuredContent: { health: res.health, action },
      };
    }
    if (action === "stop") {
      await stopBreezeServer();
      const health = await checkServerHealth(settings.serverUrl);
      return {
        content: [{ type: "text", text: "stopped" }],
        structuredContent: { health, action },
      };
    }
    const health = await checkServerHealth(settings.serverUrl);
    return {
      content: [{ type: "text", text: "status" }],
      structuredContent: { health, action },
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
