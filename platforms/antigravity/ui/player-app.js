import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "Jingjing Voice Player", version: "1.0.0" }, {});

const state = {
  text: "",
  style: "tease",
  playMode: "click",
  styles: {
    tease: "调侃屑感",
    natural: "日常自然",
    happy: "开心撒娇",
    shy: "傲娇害羞",
    cling: "慵懒撒娇",
    sad: "委屈哭腔",
  },
  loading: false,
  playing: false,
  error: "",
  audioUrl: "",
  audioStyle: "",
  progress: 0,
  duration: 0,
};

const audio = new Audio();
const root = document.getElementById("root");

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

audio.addEventListener("timeupdate", () => {
  if (audio.duration > 0) {
    state.progress = (audio.currentTime / audio.duration) * 100;
    state.duration = audio.duration;
    updateProgressDom();
  }
});

audio.addEventListener("ended", () => {
  state.playing = false;
  state.progress = 0;
  render();
});

audio.addEventListener("pause", () => {
  state.playing = false;
  render();
});

audio.addEventListener("play", () => {
  state.playing = true;
  render();
});

function updateProgressDom() {
  const fill = document.getElementById("prog-fill");
  const timeEl = document.getElementById("time-label");
  if (fill) fill.style.width = `${state.progress}%`;
  if (timeEl) {
    timeEl.textContent = `${fmtTime(audio.currentTime)} / ${fmtTime(audio.duration)}`;
  }
}

async function handlePlayToggle() {
  if (state.loading) return;
  state.error = "";

  if (state.playing) {
    audio.pause();
    return;
  }

  // If already synthesized for current style, play/resume
  if (state.audioUrl && state.audioStyle === state.style) {
    try {
      await audio.play();
    } catch {
      await fallbackHostPlay();
    }
    return;
  }

  if (!state.text) return;
  state.loading = true;
  render();

  try {
    const res = await app.callServerTool({
      name: "jingjing_synthesize",
      arguments: { text: state.text, style: state.style },
    });
    if (res?.isError) {
      throw new Error(res.content?.[0]?.text || "合成失败");
    }
    if (res?.structuredContent?.playedOnHost) {
      state.loading = false;
      render();
      return;
    }
    const dataUrl = res?.structuredContent?.dataUrl;
    if (!dataUrl) throw new Error("未返回音频数据");

    state.audioUrl = dataUrl;
    state.audioStyle = state.style;
    audio.src = dataUrl;
    state.loading = false;
    render();
    try {
      await audio.play();
    } catch {
      // Browser autoplay/media blocked -> fallback to host speaker
      await fallbackHostPlay();
    }
  } catch (err) {
    state.loading = false;
    state.error = err?.message || String(err);
    render();
  }
}

async function fallbackHostPlay() {
  state.loading = true;
  state.error = "";
  render();
  try {
    await app.callServerTool({
      name: "jingjing_play_host",
      arguments: { text: state.text, style: state.style },
    });
  } catch (err) {
    state.error = err?.message || String(err);
  } finally {
    state.loading = false;
    render();
  }
}

async function handleModeSwitch(nextMode) {
  state.playMode = nextMode;
  render();
  try {
    await app.callServerTool({
      name: "jingjing_update_settings",
      arguments: { playMode: nextMode },
    });
  } catch (err) {
    state.error = "保存模式失败: " + (err?.message || err);
    render();
  }
}

function handleStyleChange(nextStyle) {
  state.style = nextStyle;
  if (state.playing) audio.pause();
  state.audioUrl = "";
  state.audioStyle = "";
  state.progress = 0;
  render();
}

function render() {
  const modeLabel =
    state.playMode === "auto"
      ? "自动播放"
      : state.playMode === "off"
      ? "已关闭"
      : "点击播放";

  const playIcon = state.loading
    ? `<span class="spin"></span>`
    : state.playing
    ? `<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor"><rect x="3" y="2.5" width="3.5" height="11" rx="1"/><rect x="9.5" y="2.5" width="3.5" height="11" rx="1"/></svg>`
    : `<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor"><path d="M4.2 2.6a.8.8 0 0 1 1.2-.68l8.4 5.4a.8.8 0 0 1 0 1.36l-8.4 5.4A.8.8 0 0 1 4.2 13.4V2.6z"/></svg>`;

  const styleOptions = Object.entries(state.styles)
    .map(
      ([k, label]) =>
        `<option value="${k}" ${k === state.style ? "selected" : ""}>${label}</option>`
    )
    .join("");

  root.innerHTML = `
    <div class="bar">
      <button id="play-btn" class="play-btn ${state.playing ? "active" : ""}" ${
        state.loading ? "disabled" : ""
      } title="${state.playing ? "暂停" : "播放鲸鱼娘语音"}">
        ${playIcon}
        <span>${state.loading ? "合成中" : state.playing ? "暂停" : "播放"}</span>
      </button>

      <div class="mid">
        <div class="prog-track" id="prog-track">
          <div class="prog-fill" id="prog-fill" style="width:${state.progress}%"></div>
        </div>
        <div class="meta-row">
          <span class="badge-text">${
            state.error
              ? `<span class="err">${escapeHtml(state.error)}</span>`
              : state.loading
              ? "正在本地合成语音，请稍候..."
              : state.playMode === "auto"
              ? "鲸鱼娘 · 已启用自动朗读（点左侧可重播）"
              : "鲸鱼娘语音"
          }</span>
          <span id="time-label" class="time-label">${
            state.duration > 0 ? `${fmtTime(audio.currentTime)} / ${fmtTime(state.duration)}` : ""
          }</span>
        </div>
      </div>

      <div class="controls">
        <select id="style-select" class="select" title="切换语气风格">
          ${styleOptions}
        </select>

        <div class="mode-toggle" title="切换点击播放 / 自动播放">
          <button class="mode-btn ${state.playMode === "click" ? "on" : ""}" data-mode="click">点击</button>
          <button class="mode-btn ${state.playMode === "auto" ? "on" : ""}" data-mode="auto">自动</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById("play-btn")?.addEventListener("click", handlePlayToggle);
  document.getElementById("style-select")?.addEventListener("change", (e) => {
    handleStyleChange(e.target.value);
  });
  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => handleModeSwitch(btn.dataset.mode));
  });
  document.getElementById("prog-track")?.addEventListener("click", (e) => {
    if (!audio.duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * audio.duration;
  });
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Register handlers BEFORE connect()
app.ontoolinput = ({ arguments: args }) => {
  if (args?.text) state.text = args.text;
  if (args?.style) state.style = args.style;
  render();
};

app.ontoolresult = (result) => {
  const sc = result?.structuredContent;
  if (sc) {
    if (sc.text) state.text = sc.text;
    if (sc.style) state.style = sc.style;
    if (sc.playMode) state.playMode = sc.playMode;
    if (sc.styles) state.styles = sc.styles;
  }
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
