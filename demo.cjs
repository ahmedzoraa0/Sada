const fs=require('node:fs')
fs.mkdirSync('outputs',{recursive:true})
const read=f=>fs.readFileSync('Sada/'+f,'utf8')
const page=read('popup.html').split('<script')[0]
.replace('<link rel="icon" href="icons/icon48.png">','')
.replace('<link rel="stylesheet" href="ui.css">','<style>'+read('ui.css')+'html{min-height:100%;background:#17253b;padding:4vh 0}.popup{max-width:96vw;border-radius:20px;box-shadow:0 15px 40px #05091970}.demo{font-size:12px;text-align:center;color:var(--dim);padding-top:10px}body{max-width:96vw}</style>')
.replace('src="icons/sada.svg"','src="data:image/svg+xml,'+encodeURIComponent(read('icons/sada.svg'))+'"')
.replace('<header>','<div class="demo">معاينة تفاعلية بأجهزة افتراضية • لا تغيّر الصوت</div><header>')
const mock=`
const demoTab={url:'https://example.org',title:'موسيقى هادئة للدراسة',active:true,audible:true,id:1,groupId:2,mutedInfo:{muted:false}}
const data={tab_1:{c:{outputs:[{id:'usb',name:'USB Headphones'}]},status:'Active'}}
const store={get:async()=>data,set:async v=>Object.assign(data,v)}
const openView=v=>{document.body.className=v;page=v;return draw()}
const chrome={
 storage:{local:store,session:store,onChanged:{addListener(){}}},
 tabs:{query:async()=>[demoTab],create:async()=>{}},
 sidePanel:{open:async()=>openView('panel')},commands:{getAll:async()=>[]},
 permissions:{request:async()=>true,remove:async()=>true},
 runtime:{getManifest:()=>({version:'1.0.0'}),openOptionsPage:async()=>openView('settings'),sendMessage:async m=>{
 if(m.to==='audio')return {}
 const old=data.tab_1
 if(m.op==='power'){data.paused=m.off;delete data.tab_1;delete data.solo;demoTab.mutedInfo.muted=false;return {}}
 if(m.op==='route')data.tab_1={c:m.c,status:'Active',rec:old?.rec}
 if(m.op==='switch')data.tab_1={c:{...old?.c,outputs:[{id:old?.c.outputs[0].id==='usb'?'speakers':'usb'}]},status:'Active'}
 if(m.op==='mute')demoTab.mutedInfo.muted=!demoTab.mutedInfo.muted
 if(m.op==='solo')data.solo=data.solo?null:{id:1}
 if(m.op==='record'){data.tab_1??={status:'Active',c:m.c};data.tab_1.rec=!data.tab_1.rec}
 if(m.op==='timer'&&old)old.until=m.minutes?Date.now()+60000*m.minutes:0
 if(m.op==='reset'||m.op==='resetAll'){delete data.tab_1;demoTab.mutedInfo.muted=false;delete data.solo}
 return {value:m.op==='group'?'Demo':data.tab_1}
 }}}
const navigator={userAgent:'Demo',mediaDevices:{addEventListener(){},getUserMedia:async()=>({getTracks:()=>[]}),enumerateDevices:async()=>[
 ['default','Default - Realtek Audio'],['usb','USB Headphones'],['speakers','Speakers · Realtek Audio'],['bluetooth','Bluetooth Headset'],['hdmi','HDMI Monitor']
 ].map(([deviceId,label])=>({deviceId,label,kind:'audiooutput'}))}}
`
let ui=read('ui.js').replace('const $=','let $=').replace('async function test(o){',"async function test(o){notice('معاينة بدون صوت');return;").replace("if(page==='settings')return settings(main,states)","if(page!=='popup')iconButton(nav,'back',tr('رجوع','Back'),()=>openView('popup'));if(page==='settings')return settings(main,states)")
const code=mock+read('core.js')+'\n'+ui
new Function(code)
fs.writeFileSync('outputs/Sada-UI-1.0.0.html',page+'<script>(()=>{'+code+'\n})()</script></body></html>')
