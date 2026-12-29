# 鲸鲸语音 (Jingjing Voice) — 三端整合插件

一套面向 **Antigravity**、**Codex**、**DeepSeek Harness (DSH)** 的本地鲸鱼娘（Breeze TTS 2）语音播报插件集合。

- **三端同款离线引擎**：统一采用 `breeze-cli.exe --te-cpu` 按需合成 24kHz WAV，零端口冲突、用完即释放显存。
- **自动情绪识别**：支持 `auto`（自动情绪）、`natural`（自然）、`happy`（开心）、`soft`（轻柔）、`tease`（慵懒调侃）、`shy`（傲娇害羞）、`cling`（撒娇）、`sad`（委屈哭腔）。
- **三端共享播放设置**：通过 `playback.txt` 与桌面 **`鲸鲸语音设置.lnk`** 实时同步「点击播放 / 自动播放」模式，并支持一键停止当前朗读。

---

## 发给 AI 一键安装

无论你在 **Antigravity**、**Codex** 还是 **DeepSeek Harness** 中，直接把本仓库的 GitHub 链接发给 AI，并说：

> 帮我阅读这个仓库的 `INSTALL_FOR_AI.md` 并为当前平台安装「鲸鲸语音」插件（我的模型目录在 `D:\Codex\JingVoice`）。

AI 会自动克隆仓库、执行 `install.ps1` 并完成依赖构建与配置。

---

## 手动一键安装（Windows PowerShell）

```powershell
git clone https://github.com/mynya/jingjing-voice-plugins.git jingjing-voice-plugins
cd jingjing-voice-plugins

# 自动检测本机已安装的平台（Antigravity / Codex / DSH）并全部安装
powershell -ExecutionPolicy Bypass -File .\install.ps1 -Platform auto -VoiceDir "D:\Codex\JingVoice"

# 或指定单个平台：antigravity | codex | dsh | all
powershell -ExecutionPolicy Bypass -File .\install.ps1 -Platform antigravity -VoiceDir "D:\Codex\JingVoice"
```

---

## 仓库结构

```text
├── README.md                    # 项目说明
├── INSTALL_FOR_AI.md            # 给 AI 助手读取的自动化安装剧本
├── install.ps1                  # 三端统一一键安装脚本
├── shared/
│   └── playback.py              # 三端共享的 Windows 播放与桌面设置窗口
└── platforms/
    ├── antigravity/             # Antigravity 插件（MCP App 聊天播放条 + 设置面板 + 规则）
    ├── codex/                   # Codex 插件（skills/voice + UserPromptSubmit Hook）
    └── deepseek-harness/        # DeepSeek Harness 插件（输入框常驻开关 + 逐句播放条 + 磁盘缓存代理）
```

---

## 本地模型准备（需自行下载，本仓库不含权重文件）

在 `D:\Codex\JingVoice`（或你自定义的 `-VoiceDir`）下放置：
1. **推理引擎**：从 [HoppouAI/Breeze-TTS-2.cpp Releases](https://github.com/HoppouAI/Breeze-TTS-2.cpp/releases) 下载对应平台的 `breeze-cli.exe`（Windows Vulkan 版支持 NVIDIA / AMD / Intel 显卡）。
2. **GGUF 模型**：从 [HoppouAI/Breeze-TTS-2.cpp (Hugging Face)](https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp) 下载模型并命名为 `model.gguf`（8GB 显存推荐 `Q4_K` 或 `Q8_0`）。
3. **鲸鱼娘参考音色**：从原项目 [mynya/jingjing-voice](https://github.com/mynya/jingjing-voice) 获取参考音并编码保存为 `voices/jing.breeze`（或放入 `daily.wav`）。

---

## 致谢与非商用声明

- **鲸鱼娘声音模型原作者**：B站 [@萌音nya](https://space.bilibili.com/548945918) ｜ 原 GitHub 仓库：[https://github.com/mynya/jingjing-voice](https://github.com/mynya/jingjing-voice)
- **推理引擎上游**：[HoppouAI/Breeze-TTS-2.cpp](https://github.com/HoppouAI/Breeze-TTS-2.cpp) ｜ [BreezeBlue/Breeze-TTS-2](https://huggingface.co/BreezeBlue/Breeze-TTS-2)
- 本整合插件及上游模型权重**仅限个人学习与非商业用途**，转载或二次分发请保留以上原作者及仓库信息。
