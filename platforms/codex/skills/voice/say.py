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
RULES=[
    (r'\[叹气\]|对不起|抱歉|遗憾|可惜|难过|委屈|哽咽|哭|失败了|出错了|没成功','sad'),
    ('害羞|脸红|不好意思|才不是|别夸|傲娇|讨厌啦','shy'),
    ('撒娇|抱抱|舍不得|别走|想你','cling'),
    ('陪你|辛苦了|早点休息|歇一会儿|晚安|摸摸','soft'),
    (r'\[笑\]|哟[，,！! ]|大忙人|终于想起|哼[，,！! ]|得意|嘴硬|调侃|屑|居然|哈哈|嘿嘿','tease'),
    ('太好了|搞定|成功啦|成功了|恭喜|太棒|太赞|开心|惊喜|好耶|哇[，,！! ]|完美','happy'),
]

def detect_style(text):
    return next((style for pattern,style in RULES if re.search(pattern,text)), 'natural')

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
    if style=='auto':
        style=detect_style(''.join(chunks))
    voice='jing-xie' if style in {'tease','shy','cling','sad'} and (BASE/'voices/jing-xie.breeze').exists() else 'jing'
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
                if STYLES[style]:cmd+=['--instruction',STYLES[style],'--cfg-scale','2']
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
