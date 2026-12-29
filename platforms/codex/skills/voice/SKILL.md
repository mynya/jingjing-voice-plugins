---
name: voice
description: 用鲸鲸的声音朗读 Codex 回复。用户已开启默认朗读时也用于新对话的首条回复、简短问候及恢复后的回复。禁止工具或要求纯文本时跳过。支持中文对话及本地播放器。
---

在回复定稿后调用本目录的 say.py。用实际绝对路径替换下面的路径，使用 PowerShell 7，保持单引号 here-string，正文中如有单独的结束标记则改用安全的文本文件输入。只传要朗读的回复正文，略去代码块、网址、密钥，保留自然标点。默认自动判断语气，也可用 --style 指定 natural、happy、tease、soft、shy、cling 或 sad。用户说静音时跳过。

~~~powershell
@'
这里放回复正文。
'@ | python -I -X utf8 "本目录/say.py"
~~~

把成功返回的播放器 Markdown 单独放在最终回复末尾。失败时报告原因，不要编造文件。仅供个人非商用。
