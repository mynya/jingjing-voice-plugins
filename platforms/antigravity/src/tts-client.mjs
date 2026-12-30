import { spawn, execSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, STYLES, ensureDataDir, detectStyleFromText } from "./config.mjs";

const SERVER_LOG = path.join(DATA_DIR, "breeze-server.log");
let synthQueue = Promise.resolve();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isBreezeProcessRunning() {
  try {
    const out = execSync('tasklist /FI "IMAGENAME eq breeze-server.exe" /NH', {
      encoding: "utf8",
      windowsHide: true,
    });
    return out.toLowerCase().includes("breeze-server.exe");
  } catch {
    return false;
  }
}

export function cleanTextForSpeech(raw, maxChars = 240) {
  if (!raw || typeof raw !== "string") return "";
  let text = raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/~~~[\s\S]*?~~~/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>]+/g, "")
    .replace(/^\s*[-+•]\s+/gm, "")
    .replace(/\r?\n+/g, "。")
    .replace(/[ \t]+/g, " ")
    .replace(/。{2,}/g, "。")
    .replace(/([。！？!?])\s*。+/g, "$1")
    .trim();

  if (text.length > maxChars) {
    const slice = text.slice(0, maxChars);
    const lastPunct = Math.max(
      slice.lastIndexOf("。"),
      slice.lastIndexOf("！"),
      slice.lastIndexOf("？"),
      slice.lastIndexOf("!"),
      slice.lastIndexOf("?")
    );
    text = lastPunct > maxChars * 0.4 ? slice.slice(0, lastPunct + 1) : slice + "……";
  }
  return text;
}

function splitChunks(text, limit = 100) {
  const chunks = [];
  let rest = text.trim();
  while (rest.length > limit) {
    const head = rest.slice(0, limit);
    let cut = -1;
    const re = /[。！？!?；，、, ]/g;
    let m;
    while ((m = re.exec(head)) !== null) {
      cut = m.index + 1;
    }
    if (cut < 30) cut = limit;
    chunks.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

function extractWavPcm(buf) {
  // Find 'data' chunk in WAV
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
  const silence = Buffer.alloc(7200); // 150ms silence at 24kHz 16-bit mono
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
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

function runCliOnce(cliExe, args, cwd, timeoutMs = 180000) {
  return new Promise((resolve, reject) => {
    const child = spawn(cliExe, args, {
      cwd,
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
        reject(new Error(`breeze-cli 退出码 ${code}: ${stderr.trim().slice(-300)}`));
      } else {
        resolve();
      }
    });
  });
}

async function synthesizeViaCli(clean, styleKey, preset, settings) {
  const cliExe =
    settings.breezeCliExe ||
    path.join(path.dirname(settings.breezeServerExe), "breeze-cli.exe");
  if (!fs.existsSync(cliExe)) {
    throw new Error(`找不到 breeze-cli.exe：${cliExe}`);
  }
  if (!fs.existsSync(settings.modelPath)) {
    throw new Error(`找不到模型文件：${settings.modelPath}`);
  }

  ensureDataDir();
  const baseDir = path.dirname(settings.modelPath);
  const dir = settings.voicesDir || path.join(baseDir, "voices");
  const expressive = !settings.automatic && ["tease","cling","shy","sad"].includes(styleKey);
  const voice = expressive && (!settings.voiceId || settings.voiceId === "jing")
    && fs.existsSync(path.join(dir, "jing-xie.breeze")) ? "jing-xie" : settings.voiceId || "jing";
  const voiceFile = path.join(dir, voice + ".breeze");
  const chunks = splitChunks(clean, 100);
  const pcmParts = [];

  for (const chunk of chunks) {
    const tmpWav = path.join(DATA_DIR, `tmp_${crypto.randomBytes(6).toString("hex")}.wav`);
    const args = [
      settings.modelPath,
      "--te-cpu",
      "--text",
      chunk,
      "--seed",
      String(settings.seed ?? 42),
      "--output",
      tmpWav,
    ];
    if (fs.existsSync(voiceFile)) {
      args.push("--voice", voice);
    }
    if (preset.instruction) {
      args.push("--instruction", preset.instruction, "--cfg-scale", String(settings.automatic ? 1.5 : preset.cfgScale || 2.0));
    }

    try {
      await runCliOnce(cliExe, args, baseDir);
      if (!fs.existsSync(tmpWav)) {
        throw new Error("breeze-cli 未生成音频文件");
      }
      const wavBuf = fs.readFileSync(tmpWav);
      pcmParts.push(extractWavPcm(wavBuf));
    } finally {
      try {
        if (fs.existsSync(tmpWav)) fs.unlinkSync(tmpWav);
      } catch {}
    }
  }

  const finalWav = buildWavFromPcm(pcmParts, 24000);
  return {
    buffer: finalWav,
    contentType: "audio/wav",
    style: styleKey,
    text: clean,
  };
}

export async function checkServerHealth(serverUrl) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(`${serverUrl}/health`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return { running: false };
    const data = await res.json();
    return {
      running: data?.status === "ok",
      sampleRate: data?.sample_rate ?? 24000,
      wsPort: data?.ws_port ?? 0,
    };
  } catch {
    return { running: false };
  }
}

export async function startBreezeServer(settings) {
  const health = await checkServerHealth(settings.serverUrl);
  if (health.running) {
    return { started: false, alreadyRunning: true, health };
  }

  const alreadyHasProcess = isBreezeProcessRunning();

  if (!alreadyHasProcess) {
    if (!fs.existsSync(settings.breezeServerExe)) {
      throw new Error(`找不到 breeze-server.exe：${settings.breezeServerExe}`);
    }
    if (!fs.existsSync(settings.modelPath)) {
      throw new Error(`找不到模型文件：${settings.modelPath}`);
    }

    ensureDataDir();
    const parsed = new URL(settings.serverUrl);
    const host = parsed.hostname || "127.0.0.1";
    const port = parsed.port || "8772";

    const args = [
      settings.modelPath,
      "--host",
      host,
      "--port",
      String(port),
      "--te-cpu",
      "--ws-port",
      "-1",
      "--cors",
    ];
    if (settings.voicesDir && fs.existsSync(settings.voicesDir)) {
      args.push("--voices-dir", settings.voicesDir);
    }

    const outFd = fs.openSync(SERVER_LOG, "a");
    const child = spawn(settings.breezeServerExe, args, {
      cwd: path.dirname(settings.modelPath),
      detached: true,
      stdio: ["ignore", outFd, outFd],
      windowsHide: true,
    });
    child.unref();
    fs.closeSync(outFd);
  }

  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    await sleep(600);
    const h = await checkServerHealth(settings.serverUrl);
    if (h.running) {
      return { started: !alreadyHasProcess, alreadyRunning: alreadyHasProcess, health: h };
    }
  }
  throw new Error(
    `breeze-server 启动超时（90秒内未就绪），请查看日志：${SERVER_LOG}`
  );
}

export async function stopBreezeServer() {
  return new Promise((resolve) => {
    const child = spawn("taskkill", ["/F", "/IM", "breeze-server.exe"], {
      windowsHide: true,
      stdio: "ignore",
    });
    child.on("close", () => resolve({ stopped: true }));
    child.on("error", () => resolve({ stopped: false }));
  });
}

export function synthesizeSpeech(text, styleName, settings, format = "wav") {
  const run = () => synthesizeSpeechInternal(text, styleName, settings, format);
  const next = synthQueue.then(run, run);
  synthQueue = next.catch(() => {});
  return next;
}

async function synthesizeSpeechInternal(text, styleName, settings, format = "wav") {
  const clean = cleanTextForSpeech(text, settings.maxChars ?? 240);
  if (!clean) {
    throw new Error("没有可合成的文本内容");
  }

  let styleKey =
    styleName && styleName !== "auto" && Object.prototype.hasOwnProperty.call(STYLES, styleName)
      ? styleName
      : settings.style && settings.style !== "auto" && Object.prototype.hasOwnProperty.call(STYLES, settings.style)
      ? settings.style
      : detectStyleFromText(clean);
  settings = { ...settings, automatic: settings.automatic ?? ((!styleName || styleName === "auto") && (!settings.style || settings.style === "auto")) };
  const preset = STYLES[styleKey] || STYLES.natural;

  // Default: breeze-cli --te-cpu (conflict-free with DeepSeek Harness on port 8772)
  if ((settings.engine || "cli") === "cli") {
    return await synthesizeViaCli(clean, styleKey, preset, settings);
  }

  // Optional HTTP server mode (with automatic fallback to CLI if 409 busy)
  let health = await checkServerHealth(settings.serverUrl);
  if (!health.running) {
    if (settings.autoStartServer) {
      await startBreezeServer(settings);
    } else {
      return await synthesizeViaCli(clean, styleKey, preset, settings);
    }
  }

  const payload = {
    model: "breeze-tts-2",
    input: clean,
    voice: settings.voiceId || "jing",
    cfg_scale: preset.cfgScale,
    seed: settings.seed ?? 42,
    response_format: format,
  };
  if (preset.instruction) {
    payload.instructions = preset.instruction;
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${settings.serverUrl}/v1/audio/speech`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.status === 409) {
      await sleep(1000);
      continue;
    }

    if (res.ok) {
      const arrayBuf = await res.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const contentType =
        res.headers.get("content-type") ||
        (format === "mp3" ? "audio/mpeg" : "audio/wav");
      if (buffer.length >= 64) {
        return { buffer, contentType, style: styleKey, text: clean };
      }
    }
    break;
  }

  // Fallback to breeze-cli if server is busy/occupied
  return await synthesizeViaCli(clean, styleKey, preset, settings);
}
