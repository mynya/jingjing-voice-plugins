import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import {
  PLUGIN_ROOT,
  loadSettings,
  readLastSpoken,
  writeLastSpoken,
  detectStyleFromText,
} from "../src/config.mjs";
import { cleanTextForSpeech } from "../src/tts-client.mjs";

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function extractLastAssistantText(transcriptPath) {
  if (!transcriptPath || !fs.existsSync(transcriptPath)) return "";
  try {
    const raw = fs.readFileSync(transcriptPath, "utf8");
    const lines = raw.trim().split(/\r?\n/);
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i].trim();
      if (!line) continue;
      try {
        const obj = JSON.parse(line);
        // Handle common Antigravity transcript formats
        const candidate =
          obj?.plannerResponse?.response ||
          obj?.plannerResponse?.modifiedResponse ||
          obj?.response ||
          obj?.content ||
          (obj?.role === "assistant" && typeof obj?.text === "string" ? obj.text : "");
        if (typeof candidate === "string" && candidate.trim()) {
          return candidate.trim();
        }
      } catch {
        // ignore malformed line
      }
    }
  } catch {
    // ignore
  }
  return "";
}

async function main() {
  let payload = {};
  try {
    const raw = await readStdin();
    if (raw.trim()) payload = JSON.parse(raw);
  } catch {
    // ignore
  }

  const settings = loadSettings();
  if (settings.playMode !== "auto") {
    process.stdout.write("{}");
    return;
  }

  // Only auto-speak on normal completion
  if (
    payload.terminationReason &&
    payload.terminationReason !== "NO_TOOL_CALL"
  ) {
    process.stdout.write("{}");
    return;
  }

  let textToSpeak = "";
  let styleToUse = settings.style || "tease";

  const lastSpoken = readLastSpoken();
  if (
    lastSpoken &&
    lastSpoken.text &&
    !lastSpoken.autoPlayed &&
    Date.now() - (lastSpoken.timestamp || 0) < 90000
  ) {
    textToSpeak = lastSpoken.text;
    styleToUse = lastSpoken.style || styleToUse;
    writeLastSpoken({ ...lastSpoken, autoPlayed: true });
  } else {
    const extracted = extractLastAssistantText(payload.transcriptPath);
    textToSpeak = cleanTextForSpeech(extracted, settings.maxChars ?? 300);
  }

  if (textToSpeak) {
    if (!styleToUse || styleToUse === "auto") {
      styleToUse = detectStyleFromText(textToSpeak);
    }
    const bgScript = path.join(PLUGIN_ROOT, "hooks", "speak-bg.mjs");
    const child = spawn(process.execPath, [bgScript, textToSpeak, styleToUse], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.unref();
  }

  process.stdout.write("{}");
}

main().catch(() => {
  process.stdout.write("{}");
});
