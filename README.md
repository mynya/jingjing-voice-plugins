# 鲸鲸语音 · Windows 三端插件 v1.2.1

把下面这句话发给能访问本机文件和执行命令的 AI 即可开始。

> 请按 https://github.com/mynya/jingjing-voice-plugins/blob/main/INSTALL_FOR_AI.md 为我安装或升级鲸鲸语音，给本机已安装的客户端共用一份本地 Q8 模型，完成后验证播放并告诉我还需哪些授权。

支持 Antigravity、Codex 和 DeepSeek Harness 桌面版。首次安装默认点击播放，可在桌面“鲸鲸语音设置”切换自动播放。三端共用 Breeze TTS 2 Q8_0、两份鲸鲸音色和播放偏好，模型只在合成时加载。自动语气在本地按整条回复的词句加权，降低引用、技术描述和过去情境的影响。情绪冲突或证据不足时用自然语气，默认保持同一音色，不额外调用大模型。也可以指定自然、开心、轻柔、调侃、害羞、撒娇或委屈。

| 客户端 | 播放方式 | 首次启用 |
| --- | --- | --- |
| Codex | 回复末尾附 WAV 播放器 | 在设置 → Hooks 审阅并信任鲸鲸插件的 SessionStart 和 UserPromptSubmit，然后新开对话 |
| Antigravity | MCP 工具显示播放条，手动模式点击后合成 | 刷新插件或重启，按客户端提示授权工具 |
| DeepSeek Harness | 整条回复生成完再播放，能取消、停止和重播 | 完整退出并重新打开 DSH，看到“整条播放”即为新版 |

Codex 的两个钩子会提醒 AI 附上音频。中断、工具权限和严格输出格式仍可能导致回复没有播放器。Antigravity 和 Codex 会略去不适合朗读的代码等内容。DSH 使用本机缓存代理，超过 160 字的长文在内部按段合成，最终只返回一份 WAV，最多 8000 个字符。不同客户端的文本处理、硬件和驱动可能影响成品与耗时。

## 手动安装

Windows x64，建议有至少 10 GiB 可用空间和支持 Vulkan 的显卡。使用 Windows Python 3.9+（带 Tk、pythonw），Antigravity 和 DSH 需要 Node.js 22.13+ 与 npm，Codex 需要支持 plugin 的 CLI。先启动过目标客户端，以便识别配置目录。

~~~powershell
git clone https://github.com/mynya/jingjing-voice-plugins.git
cd jingjing-voice-plugins
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
~~~

默认识别已配置的客户端。首次下载模型约 3.57 GB，安装时检查 SHA256，预编码参考音并生成本地测试音频。重复安装复用已校验的资源。默认升级会把已知的旧规格切到 Q8，并保留旧版模型文件。若用户另选其他规格，请显式使用 -ModelVariant。详细安装步骤、镜像和端口选项见 [AI 安装指南](INSTALL_FOR_AI.md)。

## 音色来源、致谢与非商用声明

- **鲸鱼娘声音模型与参考音色来源**：本项目所有参考音色均直接调用自原仓库 **[https://github.com/mynya/jingjing-voice](https://github.com/mynya/jingjing-voice)**（原作者：B站 [@萌音nya](https://space.bilibili.com/548945918)）。
- **轻量版模型与推理引擎上游**：[HoppouAI/Breeze-TTS-2.cpp](https://github.com/HoppouAI/Breeze-TTS-2.cpp)（GGUF 权重：[Hugging Face](https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp)） ｜ [BreezeBlue/Breeze-TTS-2](https://huggingface.co/BreezeBlue/Breeze-TTS-2)。
- 本整合插件、官方参考音色及上游模型权重**仅限个人学习与非商业用途**，转载或二次分发请务必保留原作者（B站 `@萌音nya`）及原仓库地址（https://github.com/mynya/jingjing-voice）。
