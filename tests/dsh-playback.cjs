const assert = require('node:assert/strict')
let component,requests=[],plays=0,cleanup=[]
global.window=Object.assign(new EventTarget(),{__ModuleLoader__:{load(mod){
 const react={createElement:(tag,props,...children)=>({tag,props,children}),useState:s=>[typeof s==='function'?s():s,()=>{}],useRef:current=>({current}),useMemo:f=>f(),useEffect:f=>{let c=f();if(c)cleanup.push(c)}}
 mod.factory(()=>react).apply({effect(){},slots:{inject:(name,f)=>f(),register:(conf,c)=>{if(conf.name==='conversation.chat.turnTail')component=c}}})
}}})
global.Audio=class{play(){plays++}pause(){}removeAttribute(){}}
global.fetch=async(url,opts)=>{requests.push(JSON.parse(opts.body));return new Response(new Blob(['dummy']))}
require('node:vm').runInThisContext(require('fs').readFileSync(require('node:path').join(__dirname,'../platforms/deepseek-harness/client.js'),'utf8'))
;(async()=>{
 const text='第一句。第二句！第三句。'.repeat(50)
 for(const mode of ['click','auto']){
   const view=component({matched:{text,time:Date.now(),turnNum:mode},sessionId:'a',usePlayMode:()=>mode})
   const button=view.children[0].children[1]
   assert.equal(button.children[0],'▶ 整条播放')
   if(mode==='click')await button.props.onClick()
   await new Promise(r=>setTimeout(r,160))
   assert.equal(requests.length,1);assert.equal(requests[0].text,text);assert.equal(plays,1)
   cleanup.forEach(f=>f());cleanup=[];requests=[];plays=0
   console.log(mode,'one request / one playback, chars:',text.length)
 }
})()
