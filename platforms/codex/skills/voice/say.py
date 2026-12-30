"""One-shot offline speech for the Jingjing Codex plugin."""
import argparse,sys,re,subprocess,tempfile,wave,uuid,shutil
from pathlib import Path

BASE=Path('D:/Codex/JingVoice')
CLI=BASE/'bin/breeze-tts-2-v0.1.7-windows-x64-vulkan/breeze-cli.exe'
REF='好想你能天天陪着我。现在真来了，你又不乐意了？我又不是故意偷看的。怎么能想这么危险的事呢？'
STYLES={'natural':'','happy':'轻快开心，笑意自然，吐字清楚。','soft':'轻柔亲切，语速舒缓，停顿自然。','tease':'慵懒俏皮，带一点笑意，句尾轻轻上扬。'}

STYLES.update({
    'shy':'原本想保持慵懒傲娇、带点屑感的嘴硬，中间稍微有点害羞卡顿，最后又软下来轻轻撒娇，保留原音色。',
    'cling':'有点舍不得对方走，慵懒亲昵地轻轻撒娇，语气柔软，尾音自然放松。',
    'sad':'先轻声松口气，接着带着委屈、犹豫和轻微哽咽的哭腔，停顿自然有呼吸感，尾音柔软。',
})
RULES={'happy': ['太好了|太棒了|好耶|恭喜|好开心|真开心|成功啦|成功了|搞定啦|搞定了|太赞了|真高兴|太开心了', '开心|高兴|惊喜|搞定|完美'], 'sad': ['我很难过|我好难过|好委屈|很委屈|我想哭|好伤心|真伤心|心里难受|忍不住哭|我很抱歉|真的很抱歉', '难过|委屈|伤心|对不起|抱歉|哽咽|遗憾|叹气'], 'soft': ['晚安|早点休息|辛苦了|慢慢来|歇一会儿|我陪你|别着急|别难过|别担心|好好休息|没关系|别哭', '陪你|摸摸|放轻松|休息一下'], 'cling': ['好想你|想你了|抱抱|别走嘛|再陪我|舍不得你|想抱你|抱一下', '撒娇|舍不得|想你|别走'], 'shy': ['好害羞|我害羞|脸红了|别夸我|怪不好意思|讨厌啦|有点害羞', '害羞|脸红|才不是|不好意思'], 'tease': ['\\[笑\\]|哈哈+|嘿嘿+|^哟$|大忙人|终于想起我|还嘴硬|哼哼', '调侃|嘴硬|得意|坏笑']}

def detect_style(text):
    clean=re.sub(r'\x60{3}[\s\S]*?\x60{3}|\x60[^\x60]*\x60|https?://\S+|“[^”]*”|「[^」]*」|"[^"]*"',' ',text)
    clauses=[x.strip() for x in re.split(r'[，,。！？!?；;：:\n]+|(?=但是|不过|然而|现在|终于)',clean) if x.strip()]
    scores={k:0 for k in RULES}
    for j,c in enumerate(clauses):
        if re.search(r'关键词|示例|举例|这个词|语气|情绪|台词|正则|字符串|误判|模式|怎么读|意思是',c):continue
        c=re.sub(r'(?:并不|不是|没有|不再|不要|没|不)(?:怎么|那么|太|很|再|觉得)?(?:成功|开心|难过|委屈|伤心|高兴|害羞|想你|搞定|好笑|抱抱|脸红|想哭|好开心|好难过|真的很抱歉)',' ',c)
        weight=1.25 if j==len(clauses)-1 else 1
        if re.match(r'但是|不过|然而|现在|终于',c):weight*=1.3
        if re.search(r'之前|原来|当时|曾经|如果|假如|比如',c):weight*=.3
        if re.search(r'脚本|日志|错误|报错|代码|配置|接口|文件|测试|命令|失败|插件|系统|安装|服务器|模型',c):weight*=.25
        for style,(strong,weak) in RULES.items():
            points=4 if re.search(strong,c) else 1.5 if re.search(weak,c) else 0
            if points and c in ('委屈','难过','脸红','害羞','想你','开心'):points=4
            scores[style]+=weight*points
    winner,second=sorted(scores,key=scores.get,reverse=True)[:2]
    best=scores[winner]
    if best<3.5 or best<1.4*scores[second] or best<1.05*len(clauses):return 'natural'
    return winner

def split_text(text):
    text=re.sub(r'~~~.*?~~~|\x60\x60\x60.*?\x60\x60\x60','',text,flags=re.S)
    text=re.sub(r'!?\[([^\]]*)\]\([^)]*\)',r'\1',text)
    text=re.sub(r'https?://[^\s，。！？]+','',text)
    text=re.sub(r'\s+',' ',text.replace('**','').replace(chr(96),'')).strip()
    while len(text)>100:
        i=max((m.end() for m in re.finditer(r'[。！？!?；，、, ]',text[:100])),default=100)
        if i<30:i=100
        yield text[:i]
        text=text[i:].lstrip()
    if text:yield text

def render(text,style,out):
    chunks=list(split_text(text))
    if not chunks:raise ValueError('没有可朗读的文字')
    auto=style=='auto'
    if auto:
        style=detect_style(text)
    voice='jing-xie' if not auto and style in {'tease','shy','cling','sad'} and (BASE/'voices/jing-xie.breeze').exists() else 'jing'
    out.mkdir(exist_ok=True,parents=True)
    dest=out/('Jing-'+uuid.uuid4().hex[:16]+'.wav')
    with tempfile.TemporaryDirectory(dir=BASE) as folder:
        tmp=Path(folder)
        audio=tmp/'part.wav'
        with wave.open(str(tmp/'full.wav'),'wb') as target:
            target.setparams((1,2,24000,0,'NONE','not compressed'))
            for i,chunk in enumerate(chunks):
                cmd=[str(CLI),'model.gguf','--te-cpu','--text',chunk,'--seed','42','--output',str(audio)]
                if (BASE/'voices'/f'{voice}.breeze').exists():
                    cmd+=['--voice',voice]
                else:
                    cmd+=['--ref-audio','daily.wav','--ref-text',REF]
                if STYLES[style]:cmd+=['--instruction',STYLES[style],'--cfg-scale','1.5' if auto else '2']
                result=subprocess.run(cmd,cwd=BASE,creationflags=subprocess.CREATE_NO_WINDOW,
                    capture_output=True,timeout=240,stdin=subprocess.DEVNULL)
                if result.returncode or not audio.exists():
                    raise RuntimeError((result.stdout+result.stderr).decode('utf8','replace')[-550:] or str(result.returncode))
                with wave.open(str(audio),'rb') as w:
                    if w.getparams()[:3]!=(1,2,24000) or w.getnframes()<2400:
                        raise ValueError('音频格式或长度异常')
                    if i:target.writeframes(bytes(7200))
                    target.writeframes(w.readframes(w.getnframes()))
                audio.unlink()
        shutil.move(tmp/'full.wav',dest)
    return dest.resolve()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--style',choices=['auto',*STYLES],default='auto')
    parser.add_argument('--out-dir',type=Path,default=BASE/'audio')
    args=parser.parse_args()
    try:
        path=render(sys.stdin.read(),args.style,args.out_dir)
        try:
            import runpy
            runpy.run_path(str(Path(__file__).with_name('playback.py')))['autoplay'](path)
        except Exception as err:
            print('自动播放不可用，请点击播放。',err,file=sys.stderr)
        print('![鲸鲸 · 合成语音]('+path.as_posix().replace(' ','%20').replace('(','%28').replace(')','%29')+')')
    except Exception as exc:
        sys.exit('鲸鲸语音合成失败 '+str(exc))
