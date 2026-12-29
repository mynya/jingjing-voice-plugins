/* dsh-jingjing-voice — per-sentence play buttons under completed assistant turns.
 *
 * Voice model: https://github.com/mynya/jingjing-voice by 萌音nya (Bilibili)
 * Non-commercial use only. Audio comes from the local Breeze-TTS-2.cpp proxy (port 8774).
 */
window.__ModuleLoader__.load({
  id: "dsh-jingjing-voice",
  factory(require) {
    var React = require("react");
    var h = React.createElement;

    var DEFAULT_BASE = "http://127.0.0.1:8774";
    var STYLES = [
      ["auto", "自动情绪"],
      ["natural", "自然"],
      ["happy", "开心"],
      ["soft", "轻柔"],
      ["tease", "慵懒"],
      ["shy", "害羞"],
      ["cling", "撒娇"],
      ["sad", "委屈"],
    ];
    var AUTO_PLAYED = new Set();

    function ttsBase() {
      try {
        if (typeof window !== "undefined" && window.__JINGJING_TTS_BASE__) {
          return String(window.__JINGJING_TTS_BASE__).replace(/\/+$/, "");
        }
        var stored = window.localStorage.getItem("dsh.jingjing.ttsBase");
        if (stored) return stored.replace(/\/+$/, "");
      } catch (e) {}
      return DEFAULT_BASE;
    }

    function storedStyle() {
      try {
        return window.localStorage.getItem("dsh.jingjing.style") || "auto";
      } catch (e) {
        return "auto";
      }
    }

    function storedPlayMode() {
      try {
        return window.localStorage.getItem("dsh.jingjing.playMode") || "click";
      } catch (e) {
        return "click";
      }
    }

    function storePlayMode(value) {
      try {
        window.localStorage.setItem("dsh.jingjing.playMode", value);
      } catch (e) {}
    }

    function createStore(initial) {
      var value = initial;
      var listeners = new Set();
      return {
        getSnapshot: function () {
          return value;
        },
        subscribe: function (listener) {
          listeners.add(listener);
          return function () {
            listeners.delete(listener);
          };
        },
        set: function (next) {
          if (next === value) return;
          value = next;
          listeners.forEach(function (listener) {
            try {
              listener();
            } catch (e) {}
          });
        },
      };
    }

    function cleanMarkdown(raw) {
      var text = String(raw || "");
      text = text.replace(/```[\s\S]*?```/g, "\n");
      text = text.replace(/~~~[\s\S]*?~~~/g, "\n");
      text = text.replace(/`([^`\n]*)`/g, "$1");
      text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1");
      text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
      text = text.replace(/<https?:\/\/[^>]+>/g, " ");
      text = text.replace(/https?:\/\/\S+/g, " ");
      text = text.replace(/^[ \t]{0,3}#{1,6}[ \t]*/gm, "");
      text = text.replace(/^[ \t]{0,3}>[ \t]?/gm, "");
      text = text.replace(/^[ \t]*[-*+][ \t]+/gm, "");
      text = text.replace(/^[ \t]*\d+[.)][ \t]+/gm, "");
      text = text.replace(/[*_]{1,3}([^*_\n]+)[*_]{1,3}/g, "$1");
      text = text.replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, " ");
      text = text.replace(/\|/g, " ");
      text = text.replace(/\u200b|\u200c|\u200d|\ufeff/g, "");
      return text;
    }

    function splitLong(sentence) {
      if (sentence.length <= 80) return [sentence];
      var parts = sentence.split(/(?<=[，、,])/);
      var out = [];
      var current = "";
      for (var i = 0; i < parts.length; i++) {
        var part = parts[i];
        if (current && (current + part).length > 80) {
          out.push(current);
          current = part;
        } else {
          current += part;
        }
      }
      if (current) out.push(current);
      return out;
    }

    function splitSentences(raw) {
      var text = cleanMarkdown(raw).replace(/\r\n?/g, "\n");
      var sentences = [];
      var lines = text.split(/\n+/);
      for (var li = 0; li < lines.length; li++) {
        var line = lines[li].replace(/[ \t]+/g, " ").trim();
        if (!line) continue;
        var pieces = line.split(/(?<=[。！？!?…；;])/);
        for (var pi = 0; pi < pieces.length; pi++) {
          var piece = pieces[pi].trim();
          if (!piece) continue;
          var english = /[A-Za-z]/.test(piece) ? piece.split(/(?<=[.!?])\s+/) : [piece];
          for (var ei = 0; ei < english.length; ei++) {
            var sub = english[ei].trim();
            if (!sub) continue;
            var longParts = splitLong(sub);
            for (var xi = 0; xi < longParts.length; xi++) {
              var s = longParts[xi].trim();
              if (s) sentences.push(s);
            }
          }
        }
      }
      var merged = [];
      for (var i = 0; i < sentences.length; i++) {
        var s2 = sentences[i];
        if (merged.length > 0 && (s2.length < 3 || /^[。！？!?…；;，、.,:：~～"”’）)]+$/.test(s2))) {
          merged[merged.length - 1] += s2;
        } else {
          merged.push(s2);
        }
      }
      return merged;
    }

    /** Chain selector for conversation.chat.turnTail (new DSH TurnTailOwnerProps API). */
    function selectTurnVoice(owner) {
      try {
        var turnLoc = owner && owner.turn;
        if (!turnLoc || !turnLoc.data || typeof turnLoc.data.get !== "function") return null;
        var tail = turnLoc.data.get("turn-tail");
        var closing = tail && tail.closing;
        if (!closing || !Array.isArray(closing.blocks)) return null;
        var text = closing.blocks
          .filter(function (block) {
            return block && block.kind === "text";
          })
          .map(function (block) {
            return block.text || "";
          })
          .join("\n")
          .trim();
        if (!text) return null;
        var time = closing.time !== undefined ? closing.time : tail.time;
        var turnNum = tail.turn !== undefined ? tail.turn : owner.seq;
        return { text: text, time: time, turnNum: turnNum };
      } catch (e) {
        return null;
      }
    }

    function isTimeFresh(time) {
      if (time === undefined || time === null) return false;
      var ms = typeof time === "number" ? time : new Date(time).getTime();
      if (!isFinite(ms)) return false;
      var age = Date.now() - ms;
      return age >= -5000 && age < 30000;
    }

    function sleep(ms, signal) {
      return new Promise(function (resolve, reject) {
        var timer = setTimeout(resolve, ms);
        if (signal) {
          signal.addEventListener(
            "abort",
            function () {
              clearTimeout(timer);
              var error = new Error("aborted");
              error.name = "AbortError";
              reject(error);
            },
            { once: true }
          );
        }
      });
    }

    async function requestAudio(text, style, signal) {
      var base = ttsBase();
      for (var attempt = 0; attempt < 150; attempt++) {
        var response;
        try {
          response = await fetch(
            base + "/tts?text=" + encodeURIComponent(text) + "&style=" + encodeURIComponent(style),
            { signal: signal, cache: "force-cache" }
          );
        } catch (error) {
          if (error && error.name === "AbortError") throw error;
          throw new Error("TTS 服务未启动（" + base + "）");
        }
        if (response.ok) return await response.blob();
        var payload = null;
        try {
          payload = await response.json();
        } catch (e) {}
        if (response.status === 503 && payload && payload.loading) {
          await sleep(2000, signal);
          continue;
        }
        throw new Error(
          payload && payload.error ? payload.error : "TTS 服务返回 HTTP " + response.status
        );
      }
      throw new Error("语音模型加载超时");
    }

    function truncate(text, max) {
      return text.length > max ? text.slice(0, max) + "…" : text;
    }

    var CHIP_STYLE = {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      maxWidth: "300px",
      padding: "2px 9px",
      borderRadius: "999px",
      border: "1px solid rgba(128,128,128,0.32)",
      background: "rgba(128,128,128,0.08)",
      color: "inherit",
      font: "inherit",
      fontSize: "12px",
      lineHeight: "18px",
      cursor: "pointer",
      textAlign: "left",
    };
    var HEADER_BUTTON_STYLE = {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      padding: "2px 9px",
      borderRadius: "999px",
      border: "1px solid rgba(128,128,128,0.32)",
      background: "rgba(128,128,128,0.08)",
      color: "inherit",
      font: "inherit",
      fontSize: "12px",
      lineHeight: "18px",
      cursor: "pointer",
    };
    var SELECT_STYLE = {
      font: "inherit",
      fontSize: "12px",
      lineHeight: "18px",
      color: "inherit",
      background: "transparent",
      border: "1px solid rgba(128,128,128,0.32)",
      borderRadius: "999px",
      padding: "1px 6px",
      cursor: "pointer",
    };

    function JingjingVoice(props) {
      var usePlayMode = props.usePlayMode;
      var setPlayMode = props.setPlayMode;
      var matched = props.matched || selectTurnVoice(props);
      var sessionId = props.sessionId || "";

      var text = matched && matched.text ? matched.text : "";
      var fresh = matched ? isTimeFresh(matched.time) : false;
      var turn = matched && matched.turnNum !== undefined ? matched.turnNum : props.seq;
      var sentences = React.useMemo(
        function () {
          return splitSentences(text || "");
        },
        [text]
      );

      var mode = typeof usePlayMode === "function" ? usePlayMode(function (value) { return value; }) : "click";
      var styleState = React.useState(storedStyle);
      var style = styleState[0];
      var setStyle = styleState[1];
      var playingState = React.useState(-1);
      var playing = playingState[0];
      var setPlaying = playingState[1];
      var loadingState = React.useState(-1);
      var loading = loadingState[0];
      var setLoading = loadingState[1];
      var chainState = React.useState(false);
      var chaining = chainState[0];
      var setChaining = chainState[1];
      var errorState = React.useState("");
      var error = errorState[0];
      var setError = errorState[1];

      var audioRef = React.useRef(null);
      var abortRef = React.useRef(null);
      var urlRef = React.useRef(null);
      var runRef = React.useRef(0);
      var chainRef = React.useRef(false);
      var sentencesRef = React.useRef(sentences);
      var styleRef = React.useRef(style);
      var modeRef = React.useRef(mode);
      var freshRef = React.useRef(fresh);
      var autoDecisionRef = React.useRef(false);
      sentencesRef.current = sentences;
      styleRef.current = style;
      modeRef.current = mode;
      freshRef.current = fresh;

      React.useEffect(function () {
        var audio = new Audio();
        audio.preload = "auto";
        audioRef.current = audio;
        window.addEventListener("jingjing-stop", cancelCurrent);
        return function () {
          runRef.current += 1;
          chainRef.current = false;
          if (abortRef.current) abortRef.current.abort();
          audio.pause();
          audio.src = "";
          if (urlRef.current) URL.revokeObjectURL(urlRef.current);
          window.removeEventListener("jingjing-stop", cancelCurrent);
          audioRef.current = null;
        };
      }, []);

      function cancelCurrent() {
        runRef.current += 1;
        chainRef.current = false;
        setChaining(false);
        if (abortRef.current) {
          abortRef.current.abort();
          abortRef.current = null;
        }
        var audio = audioRef.current;
        if (audio) {
          audio.onended = null;
          audio.onerror = null;
          audio.pause();
        }
        setPlaying(-1);
        setLoading(-1);
      }

      async function playIndex(index, chainMode) {
        cancelCurrent();
        var run = runRef.current;
        var all = sentencesRef.current;
        if (index < 0 || index >= all.length) {
          chainRef.current = false;
          setChaining(false);
          return;
        }
        chainRef.current = chainMode;
        setChaining(chainMode);
        setError("");
        setLoading(index);
        var controller = new AbortController();
        abortRef.current = controller;
        try {
          var blob = await requestAudio(all[index], styleRef.current, controller.signal);
          if (run !== runRef.current) return;
          var audio = audioRef.current;
          if (!audio) return;
          if (urlRef.current) URL.revokeObjectURL(urlRef.current);
          var url = URL.createObjectURL(blob);
          urlRef.current = url;
          audio.onended = function () {
            if (run !== runRef.current) return;
            if (chainRef.current && index + 1 < sentencesRef.current.length) {
              playIndex(index + 1, true);
            } else {
              chainRef.current = false;
              setChaining(false);
              setPlaying(-1);
              setLoading(-1);
            }
          };
          audio.onerror = function () {
            if (run !== runRef.current) return;
            chainRef.current = false;
            setChaining(false);
            setPlaying(-1);
            setLoading(-1);
            setError("音频播放失败");
          };
          audio.src = url;
          await audio.play();
          if (run !== runRef.current) {
            audio.pause();
            return;
          }
          setLoading(-1);
          setPlaying(index);
        } catch (err) {
          if (err && err.name === "AbortError") return;
          if (run !== runRef.current) return;
          chainRef.current = false;
          setChaining(false);
          setPlaying(-1);
          setLoading(-1);
          setError(err && err.message ? err.message : String(err));
        }
      }

      function toggleIndex(index) {
        if (loading === index || playing === index) {
          cancelCurrent();
          return;
        }
        playIndex(index, false);
      }

      function toggleAll() {
        if (chainRef.current) {
          cancelCurrent();
          return;
        }
        playIndex(0, true);
      }

      function changeStyle(event) {
        var next = event.target.value;
        setStyle(next);
        try {
          window.localStorage.setItem("dsh.jingjing.style", next);
        } catch (e) {}
        if (chainRef.current || playing >= 0 || loading >= 0) cancelCurrent();
      }

      // Auto-play only the freshly completed final reply, once per turn.
      React.useEffect(
        function () {
          if (autoDecisionRef.current) return;
          if (!sentences.length) return;
          autoDecisionRef.current = true;
          if (modeRef.current !== "auto" || !freshRef.current) return;
          var key = String(sessionId) + ":" + String(turn);
          if (AUTO_PLAYED.has(key)) return;
          AUTO_PLAYED.add(key);
          playIndex(0, true);
        },
        [sentences]
      );

      if (!sentences.length) return null;

      var chips = sentences.map(function (sentence, index) {
        var active = playing === index || loading === index;
        var chipStyle = active
          ? Object.assign({}, CHIP_STYLE, {
              borderColor: "rgba(79,140,255,0.75)",
              background: "rgba(79,140,255,0.15)",
            })
          : CHIP_STYLE;
        return h(
          "button",
          {
            key: index,
            type: "button",
            title: sentence,
            "aria-label": "播放第 " + (index + 1) + " 句：" + sentence,
            onClick: function () {
              toggleIndex(index);
            },
            style: chipStyle,
          },
          h(
            "span",
            { style: { flex: "none", width: "12px", textAlign: "center", opacity: 0.85 } },
            loading === index ? "…" : playing === index ? "⏸" : "▶"
          ),
          h(
            "span",
            {
              style: {
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                maxWidth: "262px",
              },
            },
            truncate(sentence, 24)
          )
        );
      });

      var options = STYLES.map(function (pair) {
        return h("option", { key: pair[0], value: pair[0] }, pair[1]);
      });

      var auto = mode === "auto";
      var modeStyle = auto
        ? Object.assign({}, HEADER_BUTTON_STYLE, {
            borderColor: "rgba(79,140,255,0.75)",
            background: "rgba(79,140,255,0.15)",
          })
        : HEADER_BUTTON_STYLE;

      return h(
        "div",
        {
          style: {
            display: "flex",
            flexDirection: "column",
            gap: "6px",
            marginTop: "2px",
            fontSize: "12px",
            lineHeight: "18px",
          },
          "data-jingjing-voice": true,
          "data-play-mode": mode,
        },
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
            },
          },
          h(
            "span",
            { style: { fontWeight: 600, opacity: 0.8, whiteSpace: "nowrap" } },
            "鲸鲸朗读"
          ),
          h(
            "button",
            {
              type: "button",
              onClick: toggleAll,
              style: HEADER_BUTTON_STYLE,
              title: "从第一句开始连续朗读",
            },
            chaining ? "■ 停止" : "▶ 全部连播"
          ),
          h(
            "button",
            {
              type: "button",
              onClick: function () {
                setPlayMode(auto ? "click" : "auto");
              },
              style: modeStyle,
              title: auto
                ? "自动播放已开启，点击切换为点击播放"
                : "点击播放已开启，点击切换为自动播放",
            },
            auto ? "自动播放" : "点击播放"
          ),
          h(
            "label",
            { style: { display: "inline-flex", alignItems: "center", gap: "5px", opacity: 0.8 } },
            "语气",
            h(
              "select",
              {
                value: style,
                onChange: changeStyle,
                style: SELECT_STYLE,
                "aria-label": "朗读语气",
              },
              options
            )
          ),
          h("span", { style: { opacity: 0.55, whiteSpace: "nowrap" } }, sentences.length + " 句")
        ),
        h("div", { style: { display: "flex", flexWrap: "wrap", gap: "6px" } }, chips),
        error
          ? h(
              "div",
              { style: { color: "#ef4444", wordBreak: "break-word" } },
              error
            )
          : null
      );
    }

    function PlayModeRow(props) {
      var usePlayMode = props.usePlayMode;
      var setPlayMode = props.setPlayMode;
      var mode = usePlayMode(function (value) {
        return value;
      });
      return h(
        "div",
        {
          style: {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "16px",
            padding: "10px 0",
          },
        },
        h(
          "div",
          { style: { minWidth: 0 } },
          h("div", { style: { fontWeight: 500 } }, "鲸鲸朗读"),
          h(
            "div",
            { style: { opacity: 0.6, fontSize: "0.9em", marginTop: "2px" } },
            "助手回复完成后自动播放，或只在你点击句子时播放。"
          )
        ),
        h(
          "select",
          {
            value: mode,
            onChange: function (event) {
              setPlayMode(event.target.value);
            },
            style: Object.assign({}, SELECT_STYLE, { padding: "4px 10px", borderRadius: "8px" }),
            "aria-label": "鲸鲸朗读播放方式",
          },
          h("option", { value: "click" }, "点击播放"),
          h("option", { value: "auto" }, "自动播放")
        )
      );
    }

    function VoiceDock(props) {
      var usePlayMode = props.usePlayMode;
      var setPlayMode = props.setPlayMode;
      var mode = typeof usePlayMode === "function" ? usePlayMode(function (v) { return v; }) : "click";
      var auto = mode === "auto";
      return h(
        "div",
        {
          style: {
            display: "flex",
            justifyContent: "center",
            width: "100%",
          },
        },
        h(
          "button",
          {
            type: "button",
            onClick: function () {
              setPlayMode(auto ? "click" : "auto");
            },
            title: auto
              ? "鲸鲸语音：自动播放已开启（与桌面设置同步），点击切换为点击播放"
              : "鲸鲸语音：点击播放已开启（与桌面设置同步），点击切换为自动播放",
            style: {
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              padding: "3px 10px",
              borderRadius: "6px",
              border: auto
                ? "1px solid rgba(56, 189, 248, 0.55)"
                : "1px solid rgba(128, 128, 128, 0.35)",
              background: auto
                ? "rgba(56, 189, 248, 0.14)"
                : "rgba(128, 128, 128, 0.08)",
              color: "inherit",
              fontSize: "11px",
              lineHeight: "16px",
              fontFamily: "inherit",
              cursor: "pointer",
              userSelect: "none",
              whiteSpace: "nowrap",
            },
          },
          h("span", {
            style: {
              width: "6px",
              height: "6px",
              borderRadius: "50%",
              background: auto ? "#38bdf8" : "#6366f1",
              flex: "none",
            },
          }),
          h("span", null, auto ? "鲸鲸语音 · 自动播放" : "鲸鲸语音 · 点击播放")
        )
      );
    }

    var inject = ["slots", "configForms"];

    return {
      inject: inject,
      apply(ctx) {
        var playMode = createStore(storedPlayMode());
        var form = null;
        try {
          form = ctx.configForms.get("jingjing-voice");
        } catch (e) {
          form = null;
        }

        if (form) {
          ctx.effect(function () {
            function sync() {
              try {
                var snapshot = form.getSnapshot();
                var value = snapshot && snapshot.value;
                var mode = value && value.playMode;
                if (mode === "auto" || mode === "click") {
                  playMode.set(mode);
                  storePlayMode(mode);
                }
              } catch (e) {}
            }
            sync();
            return form.subscribe(sync);
          }, "jingjing-voice: play mode setting");
        }

        function setPlayMode(value) {
          if (value !== "auto" && value !== "click") return;
          playMode.set(value);
          storePlayMode(value);
          try {
            fetch(ttsBase() + "/mode?value=" + encodeURIComponent(value), { method: "POST" }).catch(function () {});
          } catch (e) {}
          if (form) {
            try {
              var result = form.set("playMode", value);
              if (result && typeof result.catch === "function") result.catch(function () {});
            } catch (e) {}
          }
        }

        // Sync initial playMode from shared D:\Codex\JingVoice\playback.txt via local proxy
        ctx.effect(function () {
          var active = true;
          var lastStop;
          function pollMode() {
            fetch(ttsBase() + "/mode", { cache: "no-store" })
              .then(function (r) { return r.ok ? r.json() : null; })
              .then(function (data) {
                if (!active || !data) return;
                if (lastStop !== undefined && data.stopId && lastStop !== data.stopId) {
                  window.dispatchEvent(new Event("jingjing-stop"));
                }
                lastStop = data.stopId;
                if (data.playMode === "auto" || data.playMode === "click") {
                  playMode.set(data.playMode);
                  storePlayMode(data.playMode);
                }
              })
              .catch(function () {});
          }
          pollMode();
          var timer = setInterval(pollMode, 4000);
          return function () {
            active = false;
            clearInterval(timer);
          };
        }, "jingjing-voice: sync shared playback.txt");

        ctx.slots.inject("conversation.input.dock", function () {
          return ctx.slots.register(
            {
              name: "conversation.input.dock",
              id: "jingjing-voice-dock",
              order: 25,
              label: "鲸鲸语音状态",
              inject: function () {
                return {
                  hooks: { playMode: playMode },
                  setPlayMode: setPlayMode,
                };
              },
            },
            VoiceDock
          );
        });

        ctx.slots.inject("conversation.chat.turnTail", function () {
          return ctx.slots.register(
            {
              name: "conversation.chat.turnTail",
              id: "jingjing-voice",
              select: selectTurnVoice,
              order: 50,
              label: "鲸鲸朗读",
              inject: function () {
                return {
                  hooks: { playMode: playMode },
                  setPlayMode: setPlayMode,
                };
              },
            },
            JingjingVoice
          );
        });

        ctx.slots.inject("settings.general.item", function () {
          return ctx.slots.register(
            {
              name: "settings.general.item",
              id: "jingjing-voice",
              order: 41,
              label: "鲸鲸朗读",
              inject: function () {
                return {
                  hooks: { playMode: playMode },
                  setPlayMode: setPlayMode,
                };
              },
            },
            PlayModeRow
          );
        });
      },
    };
  },
});
