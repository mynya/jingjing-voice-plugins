"""Local playback preference and short-lived Windows audio helper."""
from pathlib import Path
import sys, subprocess, time, uuid, wave, winsound

BASE = Path('D:/Codex/JingVoice')

def read(name):
    try:
        return (BASE/name).read_text(encoding='utf8').strip()
    except (OSError, UnicodeError):
        return ''

def save(name, value):
    tmp = BASE/(uuid.uuid4().hex+'.tmp')
    tmp.write_text(value, encoding='utf8')
    tmp.replace(BASE/name)

def mode():
    return 'auto' if read('playback.txt') == 'auto' else 'click'

def autoplay(path):
    if mode() != 'auto':
        return
    token = uuid.uuid4().hex
    save('playback.id',token)
    return subprocess.Popen(
        [str(Path(sys.executable).with_name('pythonw.exe')), '-I', __file__, '--play', str(path), token],
        cwd=BASE, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        creationflags=subprocess.CREATE_NO_WINDOW)

def play(path, token, manual=False):
    def active():
        return (manual or mode() == 'auto') and read('playback.id') == token
    with wave.open(path,'rb') as w:
        duration = w.getnframes()/w.getframerate()
    if not active():
        return
    winsound.PlaySound(path, winsound.SND_FILENAME | winsound.SND_ASYNC | winsound.SND_NODEFAULT)
    try:
        end = time.monotonic()+duration+0.35
        while time.monotonic()<end and active():
            time.sleep(.12)
    finally:
        winsound.PlaySound(None,0)

def settings():
    import tkinter as tk
    from tkinter import ttk,messagebox
    root = tk.Tk()
    root.title('鲸鲸语音 · 播放设置')
    root.resizable(False,False)
    root.option_add('*Font', '{Microsoft YaHei UI} 10')
    box = ttk.Frame(root,padding=22)
    box.pack()
    ttk.Label(box,text='收到新回复时',font=('Microsoft YaHei UI',13,'bold')).pack(anchor='w')
    selected = tk.StringVar(value=mode())
    def choose():
        try:
            save('playback.txt',selected.get())
            status.config(text='已保存，所有对话共用此设置。')
        except OSError as exc:
            selected.set(mode())
            messagebox.showerror('保存失败',str(exc))
    for key,label in [('click','点击播放'),('auto','自动播放一次')]:
        ttk.Radiobutton(box,text=label,variable=selected,value=key,command=choose).pack(anchor='w',pady=(12,0))
    ttk.Label(box,text='两种模式都会保留消息里的播放器。\n自动播放由 Windows 单独播放，可在这里停止。',foreground='#505866').pack(anchor='w',pady=14)
    status=ttk.Label(box,text='选择后自动保存，所有对话共用此设置。')
    status.pack(anchor='w')
    def stop():
        save('playback.id','stop')
        save('stop.id',uuid.uuid4().hex)
        status.config(text='已停止自动播放，保留当前设置。')
    ttk.Button(box,text='停止当前播放',command=stop).pack(side='left',pady=(18,0))
    ttk.Button(box,text='完成',command=root.destroy).pack(side='right',pady=(18,0))
    root.bind('<Escape>',lambda e:root.destroy())
    root.mainloop()

if __name__ == '__main__':
    if len(sys.argv)==4 and sys.argv[1] in ('--play','--manual'):
        play(sys.argv[2],sys.argv[3],sys.argv[1]=='--manual')
    else:
        settings()
