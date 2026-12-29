from pathlib import Path
import os,json,sys
event = json.loads(sys.stdin.buffer.read() or b"{}").get("hook_event_name","UserPromptSubmit")
if event not in ("SessionStart", "UserPromptSubmit"):
    sys.exit(0)
script=(Path(os.environ['PLUGIN_ROOT'])/'skills/voice/say.py').as_posix()
message=f"""用户启用了鲸鲸语音。包括新对话第一条、简短问候和中断后恢复的回复，默认每条最终文字回复附一段本地合成语音。同一条回复只合成一次。定稿后在 PowerShell 7 用单引号 here-string 将朗读正文通过标准输入传给 python -I -X utf8 "{script}" ，成功时把输出的 Markdown 播放器原样放在末尾。只读面向用户的回复正文，略去代码、链接和敏感数据。无需朗读进度消息。用户要求静音、严格输出格式、禁止工具或不适合朗读时跳过。失败时照常给文字，不要伪造音频。"""
print(json.dumps(dict(hookSpecificOutput=dict(hookEventName=event,additionalContext=message))))
