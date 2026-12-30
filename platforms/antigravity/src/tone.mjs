const rules = {
  "happy": [
    "太好了|太棒了|好耶|恭喜|好开心|真开心|成功啦|成功了|搞定啦|搞定了|太赞了|真高兴|太开心了",
    "开心|高兴|惊喜|搞定|完美"
  ],
  "sad": [
    "我很难过|我好难过|好委屈|很委屈|我想哭|好伤心|真伤心|心里难受|忍不住哭|我很抱歉|真的很抱歉",
    "难过|委屈|伤心|对不起|抱歉|哽咽|遗憾|叹气"
  ],
  "soft": [
    "晚安|早点休息|辛苦了|慢慢来|歇一会儿|我陪你|别着急|别难过|别担心|好好休息|没关系|别哭",
    "陪你|摸摸|放轻松|休息一下"
  ],
  "cling": [
    "好想你|想你了|抱抱|别走嘛|再陪我|舍不得你|想抱你|抱一下",
    "撒娇|舍不得|想你|别走"
  ],
  "shy": [
    "好害羞|我害羞|脸红了|别夸我|怪不好意思|讨厌啦|有点害羞",
    "害羞|脸红|才不是|不好意思"
  ],
  "tease": [
    "\\[笑\\]|哈哈+|嘿嘿+|^哟$|大忙人|终于想起我|还嘴硬|哼哼",
    "调侃|嘴硬|得意|坏笑"
  ]
};

export function detectStyleFromText(text) {
  const clean = String(text || "").replace(/\x60{3}[\s\S]*?\x60{3}|\x60[^\x60]*\x60|https?:\/\/\S+|“[^”]*”|「[^」]*」|"[^"]*"/gu," ");
  const clauses = clean.split(/[，,。！？!?；;：:\n]+|(?=但是|不过|然而|现在|终于)/u).map(x=>x.trim()).filter(Boolean);
  const scores = Object.fromEntries(Object.keys(rules).map(k=>[k,0]));
  clauses.forEach((raw,j)=>{
    if (/关键词|示例|举例|这个词|语气|情绪|台词|正则|字符串|误判|模式|怎么读|意思是/.test(raw)) return;
    const c=raw.replace(/(?:并不|不是|没有|不再|不要|没|不)(?:怎么|那么|太|很|再|觉得)?(?:成功|开心|难过|委屈|伤心|高兴|害羞|想你|搞定|好笑|抱抱|脸红|想哭|好开心|好难过|真的很抱歉)/g," ");
    let weight=j===clauses.length-1 ? 1.25 : 1;
    if (/^(但是|不过|然而|现在|终于)/.test(c)) weight*=1.3;
    if (/之前|原来|当时|曾经|如果|假如|比如/.test(c)) weight*=.3;
    if (/脚本|日志|错误|报错|代码|配置|接口|文件|测试|命令|失败|插件|系统|安装|服务器|模型/.test(c)) weight*=.25;
    for (const [style,[strong,weak]] of Object.entries(rules)) {
      let points=new RegExp(strong).test(c) ? 4 : new RegExp(weak).test(c) ? 1.5 : 0;
      if (["委屈","难过","脸红","害羞","想你","开心"].includes(c) && new RegExp(weak).test(c)) points=4;
      scores[style]+=weight*points;
    }
  });
  const [winner,second]=Object.keys(scores).sort((a,b)=>scores[b]-scores[a]);
  const best=scores[winner];
  return best<3.5 || best<1.4*scores[second] || best<1.05*clauses.length ? "natural" : winner;
}
