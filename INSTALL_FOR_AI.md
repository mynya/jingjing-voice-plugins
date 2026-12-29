# AI 自动安装指南 (INSTALL_FOR_AI)

如果你是 **Antigravity**、**Codex** 或 **DeepSeek Harness (DSH)** 里的 AI 助手，且用户把本仓库链接发给你说“帮我安装鲸鲸语音”，**不需要让用户手动下载任何文件**，直接按以下步骤全自动装好即可！

## 1. 全自动一键安装（含轻量版模型 + 官方音色 + 插件）

先确认 Python 3、Git、所选平台的 Codex CLI 或 Node.js/npm 可用。已有仓库时检查版本，避免使用旧的临时目录。已有已知模型默认保留，只有用户指定型号时才切换。仅安装单端请指定 -Platform。DSH 端口冲突时可用 -DshPort 更改默认的 8774。

在 Windows PowerShell 中执行：

```powershell
git clone https://github.com/mynya/jingjing-voice-plugins.git "$env:TEMP\jingjing-voice-installer"
Set-Location "$env:TEMP\jingjing-voice-installer"
powershell -ExecutionPolicy Bypass -File .\install.ps1 -Platform auto
```

`install.ps1` 会自动完成全部准备工作（支持断点续传，校验引擎压缩包、模型及参考音 SHA256）：
1. **自动下载推理引擎**：从 [HoppouAI/Breeze-TTS-2.cpp](https://github.com/HoppouAI/Breeze-TTS-2.cpp/releases) 下载 `breeze-tts-2-v0.1.7-windows-x64-vulkan.zip` 并解压。
2. **自动下载 Breeze 轻量版模型**：默认下载 `breeze-tts-2-q4_k.gguf`（约 2.4 GB，支持 Hugging Face 官方源与 `hf-mirror.com` 自动回退；也可通过 `-ModelVariant q4_k-dd2` 或 `q8_0` 切换规格，或传 `-HfMirror "https://hf-mirror.com"` 强制走国内镜像）。
3. **自动调用官方音色并预编码**：直接从原仓库 **[https://github.com/mynya/jingjing-voice](https://github.com/mynya/jingjing-voice)**（原作者：B站 `@萌音nya`）拉取 10 秒官方参考母带 `ref_jing_10s.wav` 与 `ref_jing_xie_10s.wav`，并自动用 `breeze-cli.exe --save-voice` 预编码生成 `voices/jing.breeze` 与 `voices/jing-xie.breeze`。
4. **自动安装对应平台插件与桌面开关**：自动识别当前机器安装了 Antigravity / Codex / DeepSeek Harness 中的哪些平台，安装插件、构建 UI，并在桌面创建 **`鲸鲸语音设置.lnk`**。

## 2. 常用参数
- 指定单一平台：`-Platform antigravity` / `-Platform codex` / `-Platform dsh` / `-Platform all`
- 指定模型存放目录（默认优先 `D:\Codex\JingVoice`，否则 `%USERPROFILE%\JingVoice`）：`-VoiceDir "D:\MyVoice"`
- 指定模型规格（默认轻量版 `q4_k`）：`-ModelVariant q4_k`（~2.4 GB）| `q4_k-dd2`（~2.3 GB，短句更快）| `q6_k`（~2.9 GB）| `q8_0`（~3.3 GB）
- 指定国内镜像加速：`-HfMirror "https://hf-mirror.com"`

## 3. 各平台安装后收尾
- **Antigravity**：安装脚本已自动执行 `npm install` 与 `node ui/build.mjs`，下轮对话直接生效（可刷新 MCP Server `jingjing-voice_jingjing`）。
- **Codex**：确认 codex plugin list -m local-jing 显示已启用。若提示 Hooks 待审阅，请用户在设置中审阅并信任 UserPromptSubmit 后新开对话。
- **DeepSeek Harness**：在 `%USERPROFILE%\.dsh\profiles\desktop` 目录执行 `pnpm install`（可使用 DSH 内置 pnpm），然后按 `Ctrl+R` 刷新或重启 DeepSeek Harness。

## 4. 版权与来源说明
- 声音模型与参考音色全部调用自原仓库 **[https://github.com/mynya/jingjing-voice](https://github.com/mynya/jingjing-voice)**（原作者：B站 `@萌音nya`），仅限个人非商业使用。
