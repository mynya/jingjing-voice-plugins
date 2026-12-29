import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import {
  PLUGIN_ROOT,
  DATA_DIR,
  loadSettings,
  ensureDataDir,
} from "../src/config.mjs";
import { synthesizeSpeech } from "../src/tts-client.mjs";

const textArg = process.argv[2] || "";
const styleArg = process.argv[3] || "";

async function main() {
  if (!textArg.trim()) return;
  const settings = loadSettings();
  if (settings.playMode !== "auto") return;

  const result = await synthesizeSpeech(
    textArg,
    styleArg || settings.style,
    settings,
    "wav"
  );
  ensureDataDir();
  const outWav = path.join(DATA_DIR, "auto_play.wav");
  fs.writeFileSync(outWav, result.buffer);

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
      outWav,
    ],
    { detached: true, stdio: "ignore", windowsHide: true }
  );
  child.unref();
}

main().catch((err) => {
  try {
    ensureDataDir();
    fs.appendFileSync(
      path.join(DATA_DIR, "hook-error.log"),
      `[${new Date().toISOString()}] ${err?.stack || err}\n`,
      "utf8"
    );
  } catch {
    // ignore
  }
});
