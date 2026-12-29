# 鲸鲸语音 (Jingjing Voice) — 三端整合插件 v1.1.0

一套面向 **Antigravity**、**Codex**、**DeepSeek Harness (DSH)** 的本地鲸鱼娘（Breeze TTS 2）语音播报整合项目。

**可让 AI 运行安装脚本**：安装脚本会自动配齐 **Breeze-TTS-2.cpp Vulkan 引擎** + **Breeze 轻量版 `Q4_K` 模型（约 2.4 GB，支持镜像与断点续传）** + **官方鲸鱼娘 10s 音色母带（调用自 [mynya/jingjing-voice](https://github.com/mynya/jingjing-voice)）并自动预编码**，首次启用请完成下方平台步骤。

---

## 核心特性

- **自动准备资源**：自动拉取 Breeze 轻量版 `Q4_K` 模型与 [mynya/jingjing-voice](https://github.com/mynya/jingjing-voice) 官方参考音色，预编码为 `jing.breeze` / `jing-xie.breeze` 后即装即播。
- **三端同款离线引擎**：统一采用 `breeze-cli.exe --te-cpu` 按需合成 24kHz WAV，模型无需常驻服务、用完即释放显存，NVIDIA / AMD / Intel 显卡通用。
- **自动情绪识别**：支持 `auto`（自动识别情绪）、`natural`（自然）、`happy`（开心）、`soft`（轻柔）、`tease`（慵懒调侃）、`shy`（傲娇害羞）、`cling`（撒娇）、`sad`（委屈哭腔）。
- **三端共享播放设置**：通过 `playback.txt` 与桌面 **`鲸鲸语音设置.lnk`** 同步「点击播放 / 自动播放」模式，DSH 每 4 秒轮询一次。桌面停止按钮控制系统朗读和 DSH 播放，内嵌播放器请用自身的暂停键。

---

## 发给 AI 一句话安装

无论你在 **Antigravity**、**Codex** 还是 **DeepSeek Harness** 中，直接把下面这句话发给 AI：

> 帮我安装 https://github.com/mynya/jingjing-voice-plugins （按仓库里的 `INSTALL_FOR_AI.md` 全自动配置轻量版模型、官方音色和当前平台插件）。

---

## 安装与升级须知

支持 Windows x64，需 Python 3（含 Tk 和 pythonw）、Git。Antigravity 需要 Node.js 和 npm，Codex 需要支持 plugin 命令的 CLI。新版安装器校验下载文件的 SHA256，修复旧版引擎重复目录。已有已知型号时保留当前模型，显式指定 -ModelVariant 才会切换，旧模型保留在同目录供切回。未知模型不会被覆盖。

- **Codex** 使用 local-jing 本地市场。旧版同名的独立鲸鲸市场会迁移到语音目录下的 codex-market，原目录保留。首次安装或提示需要审阅时，打开设置 → Hooks，检查并信任鲸鲸语音 UserPromptSubmit，随后新开会话。插件通过提示请求生成音频，不能保证每条消息都有按钮。
- **Antigravity** 安装完成后刷新鲸鲸语音 MCP 服务或重启客户端。已修复自定义目录、配置文件编码与手动播放回退。
- **DeepSeek Harness** 在用户目录下的 .dsh/profiles/desktop 运行 pnpm install 后重启。客户端使用本机 127.0.0.1:8774 缓存代理，可通过 -DshPort 18774 同时修改前后端端口。代理随插件运行，合成引擎按需启动。

## 手动一键安装（Windows PowerShell）

```powershell
git clone https://github.com/mynya/jingjing-voice-plugins.git jingjing-voice-plugins
cd jingjing-voice-plugins

# 全自动安装：下载轻量版 Q4_K 模型 + 调用 mynya/jingjing-voice 官方音色 + 自动检测并安装三端插件
powershell -ExecutionPolicy Bypass -File .\install.ps1

# 国内网络可加镜像加速；也可选 q4_k-dd2（短句更快）或 q8_0（高精度）
powershell -ExecutionPolicy Bypass -File .\install.ps1 -ModelVariant q4_k -HfMirror "https://hf-mirror.com"
```

> 注：因 GitHub 单文件上限为 100 MB，2.4 GB 的 `Q4_K` GGUF 模型与 60 MB+ 的 Vulkan 引擎包无法直接存放在 Git 仓库内，而是由 `install.ps1` 在安装时**全自动拉取、断点续传、解压并预编码**。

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
