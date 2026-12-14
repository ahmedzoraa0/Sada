const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const read=n=>fs.readFileSync('Sada/'+n+'.js','utf8')
const event={addListener(){}},noop=async()=>{},url='https://example.org/watch'
function harness(){
 const state={},list=[1,2,3].map(id=>({id,url,active:id===1,title:'Tab '+id,mutedInfo:{muted:id===3},audible:true,groupId:9}))
 const storage={get:async k=>k?{[k]:state[k]}:state,set:async v=>Object.assign(state,v),remove:async k=>delete state[k]}
 const chrome={
 storage:{local:storage,session:storage,onChanged:event},
 action:{setBadgeText:noop,setBadgeBackgroundColor:noop},
 tabs:{get:async id=>list[id-1],update:async(id,o)=>{list[id-1].mutedInfo={muted:o.muted,extensionId:'sada'}},query:async()=>list,onUpdated:event,onRemoved:event,onActivated:event},
 alarms:{onAlarm:event,clear:noop,create:noop},runtime:{id:'sada',getURL:()=>'',onMessage:event,onInstalled:event,onStartup:event,getContexts:async()=>[],sendMessage:async()=>({value:'Active'})},
 scripting:{executeScript:async args=>{
 if(args.files)return []
 if(args.func.name==='matchOutput')return [{documentId:'x',frameId:0,result:await args.func(args.args[0],[])}]
 return [{result:{ok:1,bad:0}}]}},
 tabCapture:{getCapturedTabs:async()=>[],getMediaStreamId:async()=>{throw Error('Permission denied')}},
 commands:{onCommand:event,getAll:async()=>[]}}
 const vmc=vm.createContext({chrome,URL,importScripts(){},console})
 const api=vm.runInContext(read('core')+';'+read('worker')+';({dispatch,navigate})',vmc)
 return {chrome,state,list,power:off=>api.dispatch({op:"power",off},{}),call:(op,id=1,c)=>api.dispatch({op,id,c},{}),nav:api.navigate}
}
test('direct route persists, reset removes it',async()=>{
 const h=harness();assert.equal((await h.call('route',1,{mode:'Direct'})).status,'Active')
 await h.call('reset');assert.equal(h.state.tab_1,undefined)
})
test('denied capture never shows Active',async()=>{
 const h=harness();assert.equal((await h.call('route',1,{volume:110})).status,'Failed')
})
test('missing site permission protects private output',async()=>{
 const h=harness();const result=await h.call('route',1,{mode:'Direct',private:true,outputs:[{id:'usb',name:'usb'}]})
 assert.equal(result.status,'Permission');assert.ok(h.list[0].mutedInfo.muted)
 await h.call('reset');assert.equal(h.list[0].mutedInfo.muted,false)
})
test('solo restores only previously unmuted tabs',async()=>{
 const h=harness();await h.call('solo');assert.equal(h.list[1].mutedInfo.muted,true)
 await h.call('solo');assert.deepEqual(h.list.map(t=>t.mutedInfo.muted),[false,false,true])
})
test('new origin cancels old route',async()=>{
 const h=harness();await h.call('route',1,{mode:'Direct'});h.list[0].url='https://other.example.org';await h.nav(1);assert.ok(!h.state.tab_1)
})
test('group application',async()=>{
 const h=harness();await h.call('group',1,{mode:'Direct'});assert.equal(h.state.tab_2.status,'Active')
})
for(const page of ['popup','panel','settings'])test('render '+page+' in Arabic and English',async()=>{
 for(const lang of ['ar','en']){
 const h=harness();h.state.lang=lang
 class Element {
 constructor(){this.style={removeProperty(){},setProperty(){}};this.dataset={};this.children=[]}
 append(e){this.children.push(e);this.lastChild=e;this.firstChild=this.children[0]}
 add(){}replaceChildren(){this.children=[]}querySelector(){return null}
 }
 const nodes={main:new Element(),aside:new Element(),nav:new Element()}
 const doc={documentElement:new Element(),body:{className:page},createElement:()=>new Element(),querySelector:s=>nodes[s]}
 const vmc=vm.createContext({chrome:h.chrome,document:doc,URL,matchMedia:()=>({matches:false}),navigator:{mediaDevices:{...event,addEventListener(){},enumerateDevices:async()=>[]}},Option:class{},setInterval(){}})
 await vm.runInContext(read('core')+';'+read('ui')+';draw()',vmc)
 assert.equal(doc.documentElement.lang,lang);assert.ok(nodes.main.children.length)
 assert.ok(!nodes.aside.textContent)
 }
})
test('audio graph with two virtual outputs, loss, privacy, reconnect and cleanup',async()=>{
 class Param{setTargetAtTime(v){this.value=v}}
 class Node{
 constructor(){for(const k of ['gain','threshold','knee','attack','release','ratio','frequency','Q','delayTime'])this[k]=new Param()}
 connect(n){return n}disconnect(){}get stream(){return {getTracks:()=>[]}}
 }
 const track={stop(){this.stopped=true}},stream={getTracks:()=>[track],getAudioTracks:()=>[track]}
 class AudioContext{resume(){}close(){this.closed=true}}
 for(const k of ['Gain','Delay','BiquadFilter','DynamicsCompressor','Analyser','MediaStreamDestination','MediaStreamSource','ChannelMerger','ChannelSplitter','WaveShaper'])AudioContext.prototype['create'+k]=()=>new Node()
 let outputs=['a','b']
 const ctx={AudioContext,Audio:class{setSinkId(id){this.sinkId=id}play(){}pause(){}},setInterval(){},clearInterval(){},chrome:{runtime:{onMessage:event}},navigator:{mediaDevices:{addEventListener(){},getUserMedia:async()=>stream,enumerateDevices:async()=>outputs.map(deviceId=>({kind:'audiooutput',deviceId}))}}}
 const a=vm.runInNewContext(read('core')+';'+read('audio')+';({start,update,close,config})',ctx)
 const s=await a.start(1,'test'),c=a.config({outputs:[{id:'a',delay:200},{id:'b',gain:50}],private:true,swap:true})
 assert.equal(await a.update(1,s,c),'Active');assert.equal(s.branches.size,2)
 assert.equal(s.branches.get('a').delay.delayTime.value,.2);assert.equal(s.branches.get('b').gain.gain.value,.5)
 outputs=['b'];assert.equal(await a.update(1,s,c),'Disconnected');assert.equal(s.branches.size,0)
 outputs=['a','b'];await a.update(1,s,c);assert.equal(s.branches.size,2)
 await a.close(1);assert.ok(track.stopped&&s.ac.closed)
})

test('power drains routes and solo, preserves user mute and blocks until resumed',async()=>{
 const h=harness()
 h.state.rules={'https://example.org':{mode:'Direct'}}
 await h.call('group',1,{mode:'Direct'})
 await h.call('solo')
 await h.power(true)
 assert.equal(h.state.paused,true)
 assert.equal(h.state.solo,undefined)
 assert.deepEqual(h.list.map(t=>t.mutedInfo.muted),[false,false,true])
 await h.nav(1)
 assert.ok(!Object.keys(h.state).some(k=>k.startsWith('tab_')))
 await assert.rejects(h.call('route',1,{}),/off/)
 await h.power(false)
 await h.call('route',1,{mode:'Direct'})
 assert.equal(h.state.tab_1.status,'Active')
})
test('system reset bypasses a saved rule on reload, without deleting it',async()=>{
 const h=harness()
 h.state.rules={'https://example.org':{mode:'Direct'}}
 await h.nav(1);assert.ok(h.state.tab_1)
 await h.call('reset');await h.nav(1);assert.equal(h.state.tab_1,undefined)
 h.list[0].url='https://another.example';await h.nav(1)
 h.list[0].url=url;await h.nav(1);assert.ok(h.state.tab_1)
})
test('power releases extension-only mute without an active route',async()=>{
 const h=harness()
 await h.call('mute',2)
 await h.power(true)
 assert.deepEqual(h.list.map(t=>t.mutedInfo.muted),[false,false,true])
})
test('manual automatic output supports a radio page without DOM media or injection',async()=>{
 const h=harness(),ops=[]
 h.chrome.tabCapture.getMediaStreamId=async()=> 'token'
 h.chrome.runtime.getContexts=async()=>[{}]
 h.chrome.runtime.sendMessage=async m=>{ops.push(m.op);return {value:'Active'}}
 let injections=0
 h.chrome.scripting.executeScript=async()=>{injections++;throw Error('forbidden')}
 const r=await h.call('route',1,{outputs:[{id:'usb'}]})
 assert.equal(r.engine,'Advanced');assert.equal(r.status,'Active')
 assert.equal(injections,0)
 await h.call('reset');assert.ok(ops.includes('close'));assert.ok(!h.state.tab_1)
})
test('global stop queues behind a pending capture and releases it',async()=>{
 const h=harness(),ops=[]
 let resume,started
 const ready=new Promise(r=>started=r)
 h.chrome.tabCapture.getMediaStreamId=()=>new Promise(r=>{resume=r;started()})
 h.chrome.runtime.getContexts=async()=>[{}]
 h.chrome.runtime.sendMessage=async m=>{ops.push(m.op);return {value:'Active'}}
 const pending=h.call('route',1,{volume:150})
 await ready
 const off=h.power(true)
 resume('token')
 await Promise.all([pending,off])
 assert.ok(ops.indexOf('close')>ops.indexOf('route'));assert.ok(ops.includes('stopAll'))
 assert.equal(h.state.tab_1,undefined)
})
test('power closes idle audio document and lets an export finish',async()=>{
 for(const idle of [true,false]){
   const h=harness()
   let closed=false
   h.chrome.runtime.getContexts=async()=>[{}]
   h.chrome.runtime.sendMessage=async()=>({value:idle})
   h.chrome.offscreen={closeDocument:async()=>{closed=true}}
   await h.power(true)
   assert.equal(closed,idle)
 }
})
