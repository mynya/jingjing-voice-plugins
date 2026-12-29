# 鲸鲸语音 (Jingjing Voice) — 三端开箱即用整合插件

一套面向 **Antigravity**、**Codex**、**DeepSeek Harness (DSH)** 的本地鲸鱼娘（Breeze TTS 2）语音播报整合项目。

**一句话发给 AI 就能全自动装好**：安装脚本会自动配齐 **Breeze-TTS-2.cpp Vulkan 引擎** + **Breeze 轻量版 `Q4_K` 模型（约 2.4 GB，支持镜像与断点续传）** + **官方鲸鱼娘 10s 音色母带（调用自 [mynya/jingjing-voice](https://github.com/mynya/jingjing-voice)）并自动预编码**，全程零手动配置。

---

## 核心特性

- **真正开箱即用**：自动拉取 Breeze 轻量版 `Q4_K` 模型与 [mynya/jingjing-voice](https://github.com/mynya/jingjing-voice) 官方参考音色，预编码为 `jing.breeze` / `jing-xie.breeze` 后即装即播。
- **三端同款离线引擎**：统一采用 `breeze-cli.exe --te-cpu` 按需合成 24kHz WAV，零端口冲突、用完即释放显存，NVIDIA / AMD / Intel 显卡通用。
- **自动情绪识别**：支持 `auto`（自动识别情绪）、`natural`（自然）、`happy`（开心）、`soft`（轻柔）、`tease`（慵懒调侃）、`shy`（傲娇害羞）、`cling`（撒娇）、`sad`（委屈哭腔）。
- **三端共享播放设置**：通过 `playback.txt` 与桌面 **`鲸鲸语音设置.lnk`** 实时同步「点击播放 / 自动播放」模式，并支持一键停止当前朗读。

---

## 发给 AI 一句话安装

无论你在 **Antigravity**、**Codex** 还是 **DeepSeek Harness** 中，直接把下面这句话发给 AI：

> 帮我安装 https://github.com/mynya/jingjing-voice-plugins （按仓库里的 `INSTALL_FOR_AI.md` 全自动配置轻量版模型、官方音色和当前平台插件）。

---

## 手动一键安装（Windows PowerShell）

```powershell
git clone https://github.com/mynya/jingjing-voice-plugins.git jingjing-voice-plugins
cd jingjing-voice-plugins

# 全自动安装：下载轻量版 Q4_K 模型 + 调用 mynya/jingjing-voice 官方音色 + 自动检测并安装三端插件
powershell -ExecutionPolicy Bypass -File .\install.ps1

# 国内网络可加镜像加速；也可选 q4_k-dd2（短句更快）或 q8_0（高精度）
powershell -ExecutionPolicy Bypass -File .\install.ps1 -ModelVariant q4_k -HfMirror "https://hf-mirror.com"
```

> 注：因 GitHub 单文件上限为 100 MB，2.4 GB 的 `Q4_K` GGUF 模型与 60 MB+ 的 Vulkan 引擎包无法直接存放在 Git 仓库内，而是由 `install.ps1` 在安装时**全自动拉取、断点续传、解压并预编码**（若本地已存在则自动跳过）。

---

## 仓库结构

```text
├── README.md                    # 项目说明与一句话安装指引
├── INSTALL_FOR_AI.md            # 给三端 AI 助手读取的全自动安装剧本
├── install.ps1                  # 全自动安装脚本（引擎 + 轻量版模型 + 官方音色预编码 + 三端插件）
├── shared/
│   └── playback.py              # 三端共享的 Windows 播放与桌面设置窗口
└── platforms/
    ├── antigravity/             # Antigravity 插件（MCP App 聊天播放条 + 设置面板 + 规则）
    ├── codex/                   # Codex 插件（skills/voice + UserPromptSubmit Hook）
    └── deepseek-harness/        # DeepSeek Harness 插件（输入框常驻开关 + 逐句播放条 + 磁盘缓存代理）
```

---

## 音色来源、致谢与非商用声明

- **鲸鱼娘声音模型与参考音色来源**：本项目所有参考音色均直接调用自原仓库 **[https://github.com/mynya/jingjing-voice](https://github.com/mynya/jingjing-voice)**（原作者：B站 [@萌音nya](https://space.bilibili.com/548945918)）。
- **轻量版模型与推理引擎上游**：[HoppouAI/Breeze-TTS-2.cpp](https://github.com/HoppouAI/Breeze-TTS-2.cpp)（GGUF 权重：[Hugging Face](https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp)） ｜ [BreezeBlue/Breeze-TTS-2](https://huggingface.co/BreezeBlue/Breeze-TTS-2)。
- 本整合插件、官方参考音色及上游模型权重**仅限个人学习与非商业用途**，转载或二次分发请务必保留原作者（B站 `@萌音nya`）及原仓库地址（https://github.com/mynya/jingjing-voice）。
