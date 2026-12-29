# AI 自动安装指南 (INSTALL_FOR_AI)

如果你是 **Antigravity**、**Codex** 或 **DeepSeek Harness** 里的 AI 助手，且用户把本仓库发给你并要求安装「鲸鲸语音」插件，请按以下流程直接执行：

## 1. 判断当前运行平台
- **Antigravity**：存在 `%USERPROFILE%\.gemini\config`（或环境变量含 `ANTIGRAVITY_*`） -> `-Platform antigravity`
- **Codex**：存在 `%USERPROFILE%\.codex` -> `-Platform codex`
- **DeepSeek Harness (DSH)**：存在 `%USERPROFILE%\.dsh\profiles\desktop` -> `-Platform dsh`
- 如果用户要求三端全装，传 `-Platform all`；自动检测已安装平台传 `-Platform auto`。

## 2. 定位本地 Breeze TTS 2 模型目录
默认目录为 `D:\Codex\JingVoice`，需包含：
- `model.gguf`（来自 [HoppouAI/Breeze-TTS-2.cpp](https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp)，推荐 `Q4_K` 或 `Q8_0`）
- `bin/.../breeze-cli.exe`（来自 [Breeze-TTS-2.cpp Releases](https://github.com/HoppouAI/Breeze-TTS-2.cpp/releases)）
- `voices/jing.breeze`（已编码的鲸鱼娘参考音色，或 `daily.wav`）

如果用户把模型放在别处，请在命令中传入 `-VoiceDir "<用户的目录>"`。

## 3. 执行一键安装（Windows PowerShell）
```powershell
git clone https://github.com/mynya/jingjing-voice-plugins.git "$env:TEMP\jingjing-voice-installer"
Set-Location "$env:TEMP\jingjing-voice-installer"
powershell -ExecutionPolicy Bypass -File .\install.ps1 -Platform auto -VoiceDir "D:\Codex\JingVoice"
```

### 各平台安装后收尾
- **Antigravity**：插件已安装到 `%USERPROFILE%\.gemini\config\plugins\jingjing-voice`，自动完成 `npm install` 与 `node ui/build.mjs`，下轮对话即生效（也可刷新 MCP Server）。
- **Codex**：插件已安装到 `%USERPROFILE%\.codex\plugins\cache\local-jing\jingjing-voice\1.0.0`，重启 Codex 或在插件列表启用即可。
- **DeepSeek Harness**：在 `%USERPROFILE%\.dsh\profiles\desktop` 目录执行 `pnpm install`（使用 DSH 自带的 pnpm 或全局 pnpm），然后按 `Ctrl+R` 刷新或重启 DeepSeek Harness。

## 4. 三端同步机制
三个平台共用 `<VoiceDir>\playback.txt`（内容为 `click` 或 `auto`）以及桌面上的 **`鲸鲸语音设置.lnk`**，任意一端切换「点击播放 / 自动播放」都会实时同步到另外两端。
