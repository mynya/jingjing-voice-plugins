import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "Jingjing Voice Settings", version: "1.0.0" }, {});

const state = {
  settings: {
    playMode: "click",
    style: "tease",
    voiceId: "jing",
    modelPath: "D:\\Codex\\JingVoice\\model.gguf",
    breezeServerExe:
      "D:\\Codex\\JingVoice\\bin\\breeze-tts-2-v0.1.7-windows-x64-vulkan\\breeze-server.exe",
    voicesDir: "D:\\Codex\\JingVoice\\voices",
    serverUrl: "http://127.0.0.1:8772",
    autoStartServer: true,
    seed: 42,
    maxChars: 300,
  },
  health: { running: false },
  styles: {
    auto: "自动识别情绪 (auto)",
    natural: "日常自然 (natural)",
    tease: "慵懒调侃 (tease)",
    happy: "开心撒娇 (happy)",
    shy: "傲娇害羞 (shy)",
    cling: "慵懒撒娇 (cling)",
    sad: "委屈哭腔 (sad)",
  },
  busy: false,
  statusMsg: "",
  errorMsg: "",
};

const root = document.getElementById("root");
const previewAudio = new Audio();

function escapeAttr(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function refreshFromServer() {
  try {
    const res = await app.callServerTool({
      name: "jingjing_get_settings",
      arguments: {},
    });
    const sc = res?.structuredContent;
    if (sc?.settings) state.settings = sc.settings;
    if (sc?.health) state.health = sc.health;
    if (sc?.styles) state.styles = sc.styles;
    render();
  } catch (err) {
    state.errorMsg = err?.message || String(err);
    render();
  }
}

async function savePatch(patch, silent = false) {
  state.errorMsg = "";
  if (!silent) state.statusMsg = "正在保存...";
  render();
  try {
    const res = await app.callServerTool({
      name: "jingjing_update_settings",
      arguments: patch,
    });
    const sc = res?.structuredContent;
    if (sc?.settings) state.settings = sc.settings;
    if (sc?.health) state.health = sc.health;
    state.statusMsg = "设置已保存";
    render();
  } catch (err) {
    state.errorMsg = "保存失败: " + (err?.message || err);
    state.statusMsg = "";
    render();
  }
}

async function controlServer(action) {
  state.busy = true;
  state.errorMsg = "";
  state.statusMsg =
    action === "start"
      ? "正在启动本地 Breeze TTS 服务（首次加载模型约需 5~15 秒）..."
      : action === "stop"
      ? "正在停止服务..."
      : "正在检查状态...";
  render();
  try {
    const res = await app.callServerTool({
      name: "jingjing_server_control",
      arguments: { action },
    });
    if (res?.isError) {
      throw new Error(res.content?.[0]?.text || "操作失败");
    }
    state.health = res?.structuredContent?.health || { running: false };
    state.statusMsg = state.health.running ? "服务运行正常" : "服务已停止";
  } catch (err) {
    state.errorMsg = err?.message || String(err);
    state.statusMsg = "";
  } finally {
    state.busy = false;
    render();
  }
}

async function handleTestVoice() {
  state.busy = true;
  state.errorMsg = "";
  state.statusMsg = "正在合成试听语音...";
  render();
  try {
    const sampleText =
      "[笑] 哟，设置好啦？以后你让我自动念还是点一下再念，我都听你的嘛。";
    const res = await app.callServerTool({
      name: "jingjing_synthesize",
      arguments: { text: sampleText, style: state.settings.style },
    });
    if (res?.isError) {
      throw new Error(res.content?.[0]?.text || "合成失败");
    }
    const dataUrl = res?.structuredContent?.dataUrl;
    if (dataUrl) {
      previewAudio.src = dataUrl;
      try {
        await previewAudio.play();
      } catch {
        await app.callServerTool({
          name: "jingjing_play_host",
          arguments: { text: sampleText, style: state.settings.style },
        });
      }
      state.statusMsg = "试听播放中";
    }
    await refreshFromServer();
  } catch (err) {
    state.errorMsg = err?.message || String(err);
    state.statusMsg = "";
  } finally {
    state.busy = false;
    render();
  }
}

function render() {
  const s = state.settings;
  const styleOptions = Object.entries(state.styles)
    .map(
      ([k, label]) =>
        `<option value="${k}" ${k === s.style ? "selected" : ""}>${escapeAttr(label)}</option>`
    )
    .join("");

  root.innerHTML = `
    <div class="wrap">
      <div class="header">
        <div>
          <h1>鲸鱼娘语音设置</h1>
          <p class="sub">本地 Breeze TTS 2 · 聊天播放按钮 & 自动朗读 Hook</p>
        </div>
        <span class="pill ${state.health.running ? "ok" : "off"}">
          <span class="dot"></span>
          ${state.health.running ? "服务运行中" : "服务未启动"}
        </span>
      </div>

      ${state.errorMsg ? `<div class="banner err">${escapeAttr(state.errorMsg)}</div>` : ""}
      ${state.statusMsg ? `<div class="banner ok">${escapeAttr(state.statusMsg)}</div>` : ""}

      <section class="card">
        <h2>播放模式</h2>
        <div class="mode-grid">
          <button class="mode-card ${s.playMode === "click" ? "selected" : ""}" data-mode="click">
            <div class="mode-title">🖱️ 点击播放</div>
            <div class="mode-desc">每条回复下方显示播放条，点击才合成播放，安静不打扰。</div>
          </button>
          <button class="mode-card ${s.playMode === "auto" ? "selected" : ""}" data-mode="auto">
            <div class="mode-title">🔊 自动播放</div>
            <div class="mode-desc">每次回复完成自动通过 Hook 朗读，同时保留播放条可重播。</div>
          </button>
          <button class="mode-card ${s.playMode === "off" ? "selected" : ""}" data-mode="off">
            <div class="mode-title">🔇 暂时关闭</div>
            <div class="mode-desc">关闭自动朗读，仅在需要时手动开启。</div>
          </button>
        </div>
      </section>

      <section class="card">
        <h2>声音与语气</h2>
        <div class="grid2">
          <label class="field">
            <span>合成引擎</span>
            <select id="f-engine">
              <option value="cli" ${(s.engine || "cli") === "cli" ? "selected" : ""}>breeze-cli 离线直出（推荐，无端口冲突）</option>
              <option value="server" ${s.engine === "server" ? "selected" : ""}>breeze-server 常驻服务（HTTP 端口）</option>
            </select>
          </label>
          <label class="field">
            <span>默认语气风格</span>
            <select id="f-style">${styleOptions}</select>
          </label>
          <label class="field">
            <span>已保存音色名 (voices/*.breeze)</span>
            <input id="f-voiceId" type="text" value="${escapeAttr(s.voiceId)}" />
          </label>
          <label class="field">
            <span>单次最大朗读字数</span>
            <input id="f-maxChars" type="number" min="40" max="1200" value="${escapeAttr(s.maxChars)}" />
          </label>
          <label class="field checkbox-field">
            <input id="f-autoStart" type="checkbox" ${s.autoStartServer ? "checked" : ""} />
            <span>播放时自动拉起本地 breeze-server</span>
          </label>
        </div>
      </section>

      <section class="card">
        <h2>模型与服务配置</h2>
        <div class="stack">
          <label class="field">
            <span>GGUF 模型路径</span>
            <input id="f-modelPath" type="text" value="${escapeAttr(s.modelPath)}" />
          </label>
          <label class="field">
            <span>breeze-server.exe 路径</span>
            <input id="f-serverExe" type="text" value="${escapeAttr(s.breezeServerExe)}" />
          </label>
          <div class="grid2">
            <label class="field">
              <span>Voices 目录</span>
              <input id="f-voicesDir" type="text" value="${escapeAttr(s.voicesDir)}" />
            </label>
            <label class="field">
              <span>本地服务地址</span>
              <input id="f-serverUrl" type="text" value="${escapeAttr(s.serverUrl)}" />
            </label>
          </div>
        </div>
      </section>

      <div class="actions">
        <button id="btn-save" class="btn primary" ${state.busy ? "disabled" : ""}>保存配置</button>
        <button id="btn-test" class="btn" ${state.busy ? "disabled" : ""}>▶ 试听一句</button>
        <button id="btn-start" class="btn" ${state.busy ? "disabled" : ""}>启动服务</button>
        <button id="btn-stop" class="btn danger" ${state.busy ? "disabled" : ""}>停止服务</button>
      </div>
    </div>
  `;

  document.querySelectorAll(".mode-card").forEach((el) => {
    el.addEventListener("click", () => savePatch({ playMode: el.dataset.mode }));
  });

  document.getElementById("f-style")?.addEventListener("change", (e) => {
    savePatch({ style: e.target.value });
  });

  document.getElementById("btn-save")?.addEventListener("click", () => {
    savePatch({
      engine: document.getElementById("f-engine").value,
      style: document.getElementById("f-style").value,
      voiceId: document.getElementById("f-voiceId").value,
      maxChars: Number(document.getElementById("f-maxChars").value) || 240,
      autoStartServer: document.getElementById("f-autoStart").checked,
      modelPath: document.getElementById("f-modelPath").value,
      breezeServerExe: document.getElementById("f-serverExe").value,
      voicesDir: document.getElementById("f-voicesDir").value,
      serverUrl: document.getElementById("f-serverUrl").value,
    });
  });

  document.getElementById("btn-test")?.addEventListener("click", handleTestVoice);
  document.getElementById("btn-start")?.addEventListener("click", () => controlServer("start"));
  document.getElementById("btn-stop")?.addEventListener("click", () => controlServer("stop"));
}

app.ontoolresult = (result) => {
  const sc = result?.structuredContent;
  if (sc?.settings) state.settings = sc.settings;
  if (sc?.health) state.health = sc.health;
  if (sc?.styles) state.styles = sc.styles;
  render();
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

render();
await app.connect();
const ctx = app.getHostContext();
if (ctx?.theme) applyDocumentTheme(ctx.theme);
if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
await refreshFromServer();
