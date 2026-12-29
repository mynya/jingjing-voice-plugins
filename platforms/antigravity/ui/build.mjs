import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, "dist");
fs.mkdirSync(distDir, { recursive: true });

async function bundleApp(entryFile, outHtmlFile, title, css) {
  const result = await esbuild.build({
    entryPoints: [path.join(__dirname, entryFile)],
    bundle: true,
    format: "esm",
    minify: true,
    write: false,
    platform: "browser",
    target: ["es2022"],
  });
  const js = result.outputFiles[0].text.replace(/<\/script>/gi, "<\\/script>");
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script type="module">${js}</script>
</body>
</html>`;
  fs.writeFileSync(path.join(distDir, outHtmlFile), html, "utf8");
  console.log(`Built ${outHtmlFile} (${(html.length / 1024).toFixed(1)} KB)`);
}

const playerCss = `
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: transparent;
  color: var(--color-text-primary, #1f2937);
  font-family: var(--font-sans, system-ui, -apple-system, sans-serif);
  font-size: 13px;
}
.bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--color-background-secondary, rgba(127,127,127,0.08));
  border: 1px solid var(--color-border-primary, rgba(127,127,127,0.22));
}
.play-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 12px;
  border-radius: 999px;
  border: none;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  color: #ffffff;
  background: #4f46e5;
  flex-shrink: 0;
  transition: opacity .15s, transform .1s;
}
.play-btn:hover { opacity: 0.92; }
.play-btn:active { transform: scale(0.97); }
.play-btn:disabled { opacity: 0.6; cursor: wait; }
.play-btn.active { background: #0284c7; }
.spin {
  width: 12px; height: 12px;
  border: 2px solid rgba(255,255,255,0.35);
  border-top-color: #fff;
  border-radius: 50%;
  animation: sp .7s linear infinite;
}
@keyframes sp { to { transform: rotate(360deg); } }
.mid {
  flex: 1;
  min-width: 80px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.prog-track {
  height: 5px;
  border-radius: 999px;
  background: var(--color-border-primary, rgba(127,127,127,0.25));
  overflow: hidden;
  cursor: pointer;
}
.prog-fill {
  height: 100%;
  background: linear-gradient(90deg, #38bdf8, #6366f1);
  width: 0%;
  transition: width .12s linear;
}
.meta-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--color-text-secondary, #6b7280);
}
.badge-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.err { color: var(--color-text-danger, #ef4444); }
.time-label { font-variant-numeric: tabular-nums; flex-shrink: 0; }
.controls {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.select {
  font-size: 11.5px;
  padding: 4px 6px;
  border-radius: 6px;
  border: 1px solid var(--color-border-primary, rgba(127,127,127,0.28));
  background: var(--color-background-primary, transparent);
  color: var(--color-text-primary, inherit);
  cursor: pointer;
}
.mode-toggle {
  display: inline-flex;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid var(--color-border-primary, rgba(127,127,127,0.28));
}
.mode-btn {
  border: none;
  padding: 4px 7px;
  font-size: 11.5px;
  cursor: pointer;
  background: transparent;
  color: var(--color-text-secondary, #6b7280);
}
.mode-btn.on {
  background: #4f46e5;
  color: #ffffff;
  font-weight: 600;
}
@media (max-width: 480px) {
  .bar { flex-wrap: wrap; }
  .controls { width: 100%; justify-content: flex-end; }
}
`;

const settingsCss = `
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--color-background-primary, #ffffff);
  color: var(--color-text-primary, #1f2937);
  font-family: var(--font-sans, system-ui, -apple-system, sans-serif);
  font-size: 13px;
}
.wrap {
  max-width: 680px;
  margin: 0 auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}
h1 { margin: 0; font-size: 17px; font-weight: 700; }
h2 { margin: 0 0 10px 0; font-size: 13px; font-weight: 600; color: var(--color-text-secondary, #6b7280); }
.sub { margin: 3px 0 0 0; font-size: 12px; color: var(--color-text-secondary, #6b7280); }
.pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
}
.pill.ok { background: rgba(16,185,129,0.14); color: #10b981; }
.pill.off { background: rgba(156,163,175,0.18); color: var(--color-text-secondary, #6b7280); }
.dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
.banner {
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 12.5px;
}
.banner.ok { background: rgba(56,189,248,0.14); color: var(--color-text-info, #0284c7); }
.banner.err { background: rgba(239,68,68,0.14); color: var(--color-text-danger, #ef4444); }
.card {
  padding: 14px;
  border-radius: 10px;
  background: var(--color-background-secondary, rgba(127,127,127,0.06));
  border: 1px solid var(--color-border-primary, rgba(127,127,127,0.2));
}
.mode-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 8px;
}
.mode-card {
  text-align: left;
  padding: 10px 12px;
  border-radius: 8px;
  cursor: pointer;
  border: 1.5px solid var(--color-border-primary, rgba(127,127,127,0.25));
  background: var(--color-background-primary, transparent);
  color: inherit;
  transition: border-color .15s, background .15s;
}
.mode-card.selected {
  border-color: #6366f1;
  background: rgba(99,102,241,0.1);
}
.mode-title { font-weight: 600; font-size: 13px; margin-bottom: 4px; }
.mode-desc { font-size: 11.5px; color: var(--color-text-secondary, #6b7280); line-height: 1.4; }
.grid2 {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
}
.stack { display: flex; flex-direction: column; gap: 10px; }
.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--color-text-secondary, #6b7280);
}
.field input[type="text"], .field input[type="number"], .field select {
  padding: 7px 9px;
  border-radius: 7px;
  border: 1px solid var(--color-border-primary, rgba(127,127,127,0.28));
  background: var(--color-background-primary, transparent);
  color: var(--color-text-primary, inherit);
  font-size: 12.5px;
  width: 100%;
}
.checkbox-field {
  flex-direction: row;
  align-items: center;
  gap: 8px;
  padding-top: 18px;
  color: var(--color-text-primary, inherit);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.btn {
  padding: 8px 14px;
  border-radius: 8px;
  border: 1px solid var(--color-border-primary, rgba(127,127,127,0.28));
  background: var(--color-background-secondary, rgba(127,127,127,0.08));
  color: var(--color-text-primary, inherit);
  cursor: pointer;
  font-size: 12.5px;
  font-weight: 600;
}
.btn:disabled { opacity: 0.5; cursor: wait; }
.btn.primary { background: #4f46e5; border-color: #4f46e5; color: #fff; }
.btn.danger { color: #ef4444; }
`;

await bundleApp("player-app.js", "player.html", "鲸鱼娘语音播放条", playerCss);
await bundleApp("settings-app.js", "settings.html", "鲸鱼娘语音设置", settingsCss);
