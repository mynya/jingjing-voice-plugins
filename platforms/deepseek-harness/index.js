/* Host half of dsh-jingjing-voice (upgraded to match Codex & Antigravity jingjing-voice).
 *
 * 1. Uses offline breeze-cli.exe --te-cpu (same as Codex say.py) — zero port 8772 conflict,
 *    releases VRAM immediately after synthesis.
 * 2. Runs a tiny caching proxy on 127.0.0.1:8774 with CORS, auto emotion detection,
 *    style presets, and instant replays from the on-disk WAV cache.
 * 3. Syncs playMode with D:\Codex\JingVoice\playback.txt (shared with Desktop 鲸鲸语音设置.lnk,
 *    Codex, and Antigravity).
 *
 * Voice model: https://github.com/mynya/jingjing-voice by 萌音nya (non-commercial).
 */
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import z from "@deepseek-ai/schemastery";

const HERE = path.dirname(fileURLToPath(import.meta.url));

const JINGVOICE_DIR = process.env.DSH_JINGVOICE_DIR || "D:\\Codex\\JingVoice";
const MODEL = process.env.DSH_JINGVOICE_MODEL || path.join(JINGVOICE_DIR, "model.gguf");
const BREEZE_CLI =
  process.env.DSH_JINGVOICE_CLI ||
  path.join(
    JINGVOICE_DIR,
    "bin",
    "breeze-tts-2-v0.1.7-windows-x64-vulkan",
    "breeze-cli.exe"
  );
const VOICES_DIR = process.env.DSH_JINGVOICE_VOICES || path.join(JINGVOICE_DIR, "voices");
function stopId() {
  try { return readFileSync(path.join(JINGVOICE_DIR, "stop.id"), "utf8").trim(); }
  catch { return ""; }
}
const SHARED_PLAYBACK_FILE = path.join(JINGVOICE_DIR, "playback.txt");
const PROXY_PORT = Number(process.env.DSH_JINGVOICE_PROXY_PORT || 8774);
const CACHE_DIR = process.env.DSH_JINGVOICE_CACHE || path.join(HERE, ".cache");
const SEED = Number(process.env.DSH_JINGVOICE_SEED || 42);

/** style key -> Breeze presets (aligned with Codex say.py + jingjing-voice/breeze.py) */
const STYLE_DEFS = {
  natural: { label: "自然", voice: "jing", cfg: 1.0, instruction: "" },
  happy: {
    label: "开心",
    voice: "jing",
    cfg: 2.0,
    instruction: "轻快开心，笑意自然，吐字清楚。",
  },
  soft: {
    label: "轻柔",
    voice: "jing",
    cfg: 2.0,
    instruction: "轻柔亲切，语速舒缓，停顿自然。",
  },
  tease: {
    label: "慵懒",
    voice: "jing-xie",
    cfg: 2.0,
    instruction: "慵懒俏皮，带一点笑意，句尾轻轻上扬。",
  },
  shy: {
    label: "害羞",
    voice: "jing-xie",
    cfg: 2.0,
    instruction:
      "原本想保持慵懒傲娇、带点屑感的嘴硬，中间稍微有点害羞卡顿，最后又软下来轻轻撒娇，保留原音色。",
  },
  cling: {
    label: "撒娇",
    voice: "jing-xie",
    cfg: 2.0,
    instruction: "有点舍不得对方走，慵懒亲昵地轻轻撒娇，语气柔软，尾音自然放松。",
  },
  sad: {
    label: "委屈",
    voice: "jing-xie",
    cfg: 2.0,
    instruction:
      "先轻声松口气，接着带着委屈、犹豫和轻微哽咽的哭腔，停顿自然有呼吸感，尾音柔软。",
  },
};

function detectStyleFromText(text) {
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

function readSharedPlayMode() {
  try {
    if (existsSync(SHARED_PLAYBACK_FILE)) {
      const v = readFileSync(SHARED_PLAYBACK_FILE, "utf8").trim();
      if (v === "auto" || v === "click") return v;
    }
  } catch {}
  return "click";
}

function writeSharedPlayMode(mode) {
  if (mode !== "auto" && mode !== "click") return;
  try {
    if (existsSync(JINGVOICE_DIR)) {
      const tmp = path.join(JINGVOICE_DIR, randomBytes(6).toString("hex") + ".tmp");
      writeFileSync(tmp, mode, "utf8");
      renameSync(tmp, SHARED_PLAYBACK_FILE);
    }
  } catch {}
}

/** Settings row in Settings -> General. */
export const Config = z.object({
  playMode: z.union(["auto", "click"]).default("click").volatile(),
});

function log(...args) {
  try {
    console.warn("[jingjing-voice]", ...args);
  } catch {}
}

function sendJson(response, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  });
  response.end(body);
}

function sendAudio(response, file) {
  const data = readFileSync(file);
  response.writeHead(200, {
    "Content-Type": "audio/wav",
    "Content-Length": data.length,
    "Cache-Control": "public, max-age=31536000, immutable",
    "Access-Control-Allow-Origin": "*",
  });
  response.end(data);
}

function splitChunks(text, limit = 100) {
  const chunks = [];
  let rest = text.trim();
  while (rest.length > limit) {
    const head = rest.slice(0, limit);
    let cut = -1;
    const re = /[。！？!?；，、, ]/g;
    let m;
    while ((m = re.exec(head)) !== null) cut = m.index + 1;
    if (cut < 30) cut = limit;
    chunks.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

function extractWavPcm(buf) {
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF") {
    throw new Error("无效的 WAV 音频数据");
  }
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    if (id === "data") {
      return buf.subarray(offset + 8, Math.min(buf.length, offset + 8 + size));
    }
    offset += 8 + size + (size % 2);
  }
  return buf.subarray(44);
}

function buildWavFromPcm(pcmBuffers, sampleRate = 24000) {
  const silence = Buffer.alloc(7200);
  const parts = [];
  pcmBuffers.forEach((pcm, idx) => {
    if (idx > 0) parts.push(silence);
    parts.push(pcm);
  });
  const data = Buffer.concat(parts);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

function runCliOnce(args, signal, timeoutMs = 420000) {
  return new Promise((resolve, reject) => {
    const child = spawn(BREEZE_CLI, args, {
      signal,
      cwd: JINGVOICE_DIR,
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (d) => {
      stderr += d.toString("utf8");
      if (stderr.length > 2000) stderr = stderr.slice(-2000);
    });
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {}
      reject(new Error("breeze-cli 合成超时"));
    }, timeoutMs);
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`breeze-cli 退出码 ${code}: ${stderr.trim().slice(-250)}`));
      } else {
        resolve();
      }
    });
  });
}

/** Serialize CLI runs so we never double-allocate VRAM. */
let synthQueue = Promise.resolve();
function queueSynth(task) {
  const run = synthQueue.then(task, task);
  synthQueue = run.catch(() => {});
  return run;
}

async function synthesize(text, requestedStyle, signal) {
  const resolvedStyle =
    requestedStyle === "auto" || !STYLE_DEFS[requestedStyle]
      ? detectStyleFromText(text)
      : requestedStyle;
  const def = STYLE_DEFS[resolvedStyle] || STYLE_DEFS.natural;
  const voiceName = existsSync(path.join(VOICES_DIR, def.voice + ".breeze"))
    ? def.voice
    : "jing";

  const key = createHash("sha256")
    .update(`full-v1\n${statSync(MODEL).size}\n${resolvedStyle}\n${voiceName}\n${def.instruction}\n${text}`)
    .digest("hex");
  const file = path.join(CACHE_DIR, key + ".wav");
  if (existsSync(file) && statSync(file).size > 44) return file;

  return queueSynth(async () => {
    if (existsSync(file) && statSync(file).size > 44) return file;
    if (!existsSync(BREEZE_CLI)) throw new Error("找不到 breeze-cli.exe: " + BREEZE_CLI);
    if (!existsSync(MODEL)) throw new Error("找不到 model.gguf: " + MODEL);

    mkdirSync(CACHE_DIR, { recursive: true });
    const chunks = splitChunks(text, 160);
    const pcmParts = [];

    for (const chunk of chunks) {
      signal.throwIfAborted();
      const partFile = path.join(CACHE_DIR, `part_${randomBytes(6).toString("hex")}.wav`);
      const args = [
        MODEL,
        "--te-cpu",
        "--text",
        chunk,
        "--seed",
        String(SEED),
        "--output",
        partFile,
      ];
      if (existsSync(path.join(VOICES_DIR, voiceName + ".breeze"))) {
        args.push("--voice", voiceName);
      }
      if (def.instruction) {
        args.push("--instruction", def.instruction, "--cfg-scale", String(def.cfg || 2.0));
      }
      try {
        await runCliOnce(args, signal);
        if (!existsSync(partFile)) throw new Error("breeze-cli 未输出音频");
        pcmParts.push(extractWavPcm(readFileSync(partFile)));
      } finally {
        try {
          if (existsSync(partFile)) unlinkSync(partFile);
        } catch {}
      }
    }

    const finalWav = buildWavFromPcm(pcmParts, 24000);
    const tmp = file + "." + randomBytes(4).toString("hex") + ".tmp";
    writeFileSync(tmp, finalWav);
    renameSync(tmp, file);
    return file;
  });
}

export const name = "dsh-jingjing-voice";
export const inject = [];

export function apply(ctx) {
  ctx.inject(["settings"], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber));
  });

  ctx.effect(() => {
    let disposed = false;
    let server = null;

    try {
      mkdirSync(CACHE_DIR, { recursive: true });
    } catch {}

    try {
      server = http.createServer(async (request, response) => {
        try {
          if (request.method === "OPTIONS") {
            response.writeHead(204, {
              "Access-Control-Allow-Origin": "*",
              "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
              "Access-Control-Allow-Headers": "Content-Type",
              "Content-Length": "0",
            });
            response.end();
            return;
          }
          const url = new URL(request.url || "/", "http://127.0.0.1");
          if (url.pathname === "/health") {
            return sendJson(response, 200, {
              ok: true,
              server: "jingjing-voice-node/2.1-full",
              engine: "breeze-cli --te-cpu",
              model: MODEL,
              playMode: readSharedPlayMode(),
              styles: ["auto", ...Object.keys(STYLE_DEFS)],
            });
          }
          if (url.pathname === "/mode") {
            if (request.method === "GET") {
              return sendJson(response, 200, { ok: true, playMode: readSharedPlayMode(), stopId: stopId() });
            }
            if (request.method === "POST") {
              const modeParam = url.searchParams.get("value");
              let nextMode = modeParam;
              if (!nextMode) {
                const chunks = [];
                for await (const c of request) chunks.push(c);
                try {
                  const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
                  nextMode = body.playMode || body.mode;
                } catch {}
              }
              if (nextMode === "auto" || nextMode === "click") {
                writeSharedPlayMode(nextMode);
              }
              return sendJson(response, 200, { ok: true, playMode: readSharedPlayMode(), stopId: stopId() });
            }
          }
          if (url.pathname !== "/tts") {
            return sendJson(response, 404, { ok: false, error: "not found" });
          }
          let body;
          if (request.method === "POST") {
            const parts = [];
            let size = 0;
            for await (const part of request) {
              size += part.length;
              if (size > 65536) return sendJson(response, 413, {error:"请求过长"});
              parts.push(part);
            }
            try { body = JSON.parse(Buffer.concat(parts).toString("utf8")); }
            catch { return sendJson(response, 400, {error:"无效的朗读请求"}); }
          } else if (request.method === "GET") {
            body = Object.fromEntries(url.searchParams);
          } else return sendJson(response, 405, {error:"use POST or GET"});
          const text = typeof body?.text === "string" ? body.text.trim() : "";
          const style = body?.style || "auto";
          if (!text) return sendJson(response, 400, {error:"没有可朗读的文字"});
          if (text.length > 8000) return sendJson(response, 413, {error:"正文超过 8000 字，请缩短后再试"});
          if (typeof style !== "string" || (style !== "auto" && !Object.hasOwn(STYLE_DEFS, style))) {
            return sendJson(response, 400, { ok: false, error: "unknown style " + style });
          }
          const controller = new AbortController();
          response.once("close", () => controller.abort());
          const file = await synthesize(text, style, controller.signal);
          if (response.destroyed) return;
          if (disposed) return sendJson(response, 503, { ok: false, error: "shutting down" });
          return sendAudio(response, file);
        } catch (error) {
          if (response.destroyed) return;
          log("tts request failed:", error);
          if (!response.headersSent) {
            return sendJson(response, 502, {
              ok: false,
              error: error && error.message ? error.message : String(error),
            });
          }
          try {
            response.end();
          } catch {}
        }
      });
      server.on("error", (error) => {
        log("proxy listen failed:", error && error.code ? error.code : error);
      });
      server.listen(PROXY_PORT, "127.0.0.1", () =>
        log("offline breeze-cli proxy ready on port", PROXY_PORT));
    } catch (error) {
      log("proxy setup failed:", error);
    }

    return () => {
      disposed = true;
      if (server) {
        try {
          server.close();
        } catch {}
      }
    };
  }, "jingjing-voice: offline breeze-cli cache proxy");
}
