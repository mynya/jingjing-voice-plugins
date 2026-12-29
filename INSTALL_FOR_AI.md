# 给 AI 的鲸鲸语音安装指南

目标是安装并验证 Windows 本地语音插件。使用有本机执行权限的 AI。若只有网页聊天能力，请说明无法直接操作电脑，不要把下载仓库当作安装成功。

## 1. 检查环境

- 支持 Windows x64。检查剩余空间，建议至少 10 GiB。模型为 Breeze TTS 2 Q8_0（3,568,844,480 字节），三端只下载一份。已有 Q4 时默认切换到 Q8 并保留旧文件。用户明确要求其他规格时遵从其选择。
- 检查 python、pythonw 和 tkinter。Codex 需要能执行 codex plugin add 的 CLI 以及 PowerShell 7。Antigravity 和 DSH 需要 Node.js 22.13+、npm。缺依赖时在用户授权范围内通过官方安装渠道补齐，若确实需要本人操作，请说明原因。
- 检查用户目录下的 .gemini、.codex、.dsh/profiles/desktop/package.json。确认实际使用的平台。只有 Gemini CLI 配置时不要误判为 Antigravity。用户指定单端就用 -Platform codex、antigravity 或 dsh。尚无配置的客户端先启动一次。已在使用自定义语音目录时复用原来的 -VoiceDir。
- 安装脚本会写入本地插件及配置，迁移同名独立 Codex 市场、备份 DSH profile 并配置插件依赖。先检查旧版是否有本地自定义修改并保留备份。不要关掉正在进行的任务。

## 2. 运行安装

使用全新临时目录，避免重用旧版脚本。下面的 PowerShell 命令不依赖 Git。先检查解压后的安装脚本，遵守当前工具权限。

~~~powershell
$ErrorActionPreference = "Stop"
$stage = Join-Path $env:TEMP ("jing-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $stage | Out-Null
$zip = Join-Path $stage "source.zip"
Invoke-WebRequest -UseBasicParsing "https://codeload.github.com/mynya/jingjing-voice-plugins/zip/refs/heads/main" -OutFile $zip
Expand-Archive -LiteralPath $zip -DestinationPath $stage
Set-Location (Join-Path $stage "jingjing-voice-plugins-main")
Get-Content .\install.ps1 -Encoding UTF8
~~~

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Platform auto -ModelVariant q8_0
if ($LASTEXITCODE -ne 0) { throw "安装未成功，请检查上方错误" }
~~~

如 GitHub 压缩包不可用，也可以 git clone --depth 1 https://github.com/mynya/jingjing-voice-plugins.git 到新目录。安装资源不依赖临时目录。

- 默认使用已有的 D:\Codex\JingVoice，否则使用用户目录下 JingVoice。指定路径含空格时请加引号。模型固定命名为 model.gguf，实际版本记录在 model-variant.txt。
- 模型下载支持 -HfMirror "https://hf-mirror.com"。官方资源或镜像哈希不匹配时不要跳过验证。原模型未知时保留文件，改用新目录。-SkipDownload 仅用于引擎、模型和音色均已备齐的情况，npm 仍可能联网。
- DSH 自动安装依赖，优先本机 pnpm，其次运行中的 DSH 自带 pnpm，再回退到 npx。默认代理监听 127.0.0.1:8774，端口冲突时用 -DshPort 18774。长文一次提交并合并为一个 WAV。
- 其他可选规格为 q4_k、q4_k-dd2 和 q6_k。除非用户要求不同规格，各客户端均用同一语音目录和 q8_0。

## 3. 验证并交付

检查安装日志中本地合成自检通过，确认 audio 目录下的 check-*.wav 是非空的 24 kHz 单声道音频。能提供音频时附上试听。保留用户原有的播放偏好，不强制打开自动播放。

- Codex 执行 codex plugin list -m local-jing --json，确认 jingjing-voice 已安装并启用。请用户在设置 → Hooks 或 CLI 的 /hooks 审阅鲸鲸的 SessionStart 和 UserPromptSubmit。信任后新开对话试一句问候。不能代用户写入信任状态。没有播放器时先检查两项钩子和本地脚本执行结果。
- Antigravity 检查 ui/dist 下的 player.html 和 settings.html，以及 data/settings.json 的 modelPath、engine=cli。刷新 MCP 或重启后验证播放条。工具授权由用户决定。
- DSH 检查 desktop profile 中只有一个 dsh-jingjing-voice。请在方便时完整退出并重新打开 DSH。查询本机 /health，服务标识应为 jingjing-voice-node/2.1-full。验证多句回复只有一个整条播放按钮。
- 告知实际完成的安装、自检与尚未验证的客户端界面，不要承诺所有机器的音频逐字节相同。

参考音来自 [萌音nya](https://space.bilibili.com/548945918) 的 [jingjing-voice](https://github.com/mynya/jingjing-voice)。仅供研究和个人非商业使用，标明合成语音，遵守上游许可证。
