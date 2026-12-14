const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const read=n=>fs.readFileSync('Sada/'+n,'utf8')
const {config,origin,attenuation,matchOutput,needsDSP,presets,serial}=vm.runInNewContext(read('core.js')+';({config,origin,attenuation,matchOutput,needsDSP,presets,serial})',{URL})
test('manifest files and icons',()=>{
 const m=JSON.parse(read('manifest.json'))
 for(const file of [...Object.values(m.icons),m.background.service_worker,m.action.default_popup,m.side_panel.default_path,m.options_ui.page])assert.ok(read(file))
 for(const [n,path] of Object.entries(m.icons))assert.equal(fs.readFileSync('Sada/'+path).readUInt32BE(16),+n)
})
test('volume limit',()=>assert.equal(config({volume:600}).volume,300))
test('delay no negative',()=>assert.equal(config({delay:-4}).delay,0))
test('deduplicate',()=>assert.equal(config({outputs:[{id:'x'},{id:'x'}]}).outputs.length,1))
test('EQ presets',()=>Object.values(presets).forEach(p=>assert.equal(p.length,10)))
test('default direct',()=>assert.ok(!needsDSP(config())))
test('boost uses capture',()=>assert.ok(needsDSP(config({volume:125}))))
test('mono capture',()=>assert.ok(needsDSP(config({mono:true}))))
test('adaptive attenuation',()=>assert.equal(attenuation(config({background:50,duck:20}),false,true),.1))
test('priority',()=>assert.equal(attenuation(config({priority:true}),true,true),1))
test('restricted URLs',()=>assert.equal(origin('chrome://settings'),''))
test('exact site',()=>assert.equal(origin('https://example.org:8080/clip'),'https://example.org:8080'))
const usb={id:'a',name:'USB'},devices=['one','two'].map(deviceId=>({kind:'audiooutput',label:'USB',deviceId}))
test('duplicates rejected',async()=>assert.equal((await matchOutput(usb,devices)).error,'Ambiguous'))
test('hidden labels',async()=>assert.equal((await matchOutput(usb,[])).error,'Permission'))
test('mapped id',async()=>assert.equal((await matchOutput(usb,devices.slice(0,1))).sink,'one'))
test('serialized and recovers from failures',async()=>{
 const q=serial(),calls=[]
 await Promise.allSettled([q(1,async()=>{await new Promise(r=>setTimeout(r,20));calls.push(1)}),q(1,()=>{throw Error()}),q(1,()=>calls.push(2))])
 assert.deepEqual(calls,[1,2])
})
test('direct play waits, no double counting, reset removes hooks',async()=>{
 class Media{sinkId='';play(){return this.sinkId}async setSinkId(id){await Promise.resolve();this.sinkId=id}addEventListener(){}}
 const media=new Media(),play=Media.prototype.play,window={}
 vm.runInNewContext(read('direct.js'),{window,HTMLMediaElement:Media,Element:class{},document:{querySelectorAll:()=>[media]},MutationObserver:class{observe(){} disconnect(){}},AbortController})
 assert.equal((await window.__sada2('usb')).ok,1)
 media.sinkId='';assert.equal(await media.play(),'usb')
 await window.__sada2(null);assert.equal(media.sinkId,'');assert.equal(Media.prototype.play,play);assert.ok(!window.__sada2)
})


for(const fail of ['denied','pending'])test('radio playback recovers when sink is '+fail,async()=>{
 class Media{
   sinkId=''
   play(){return 'playing'}
   setSinkId(){return fail==='pending'?new Promise(()=>{}):Promise.reject(Error('Denied'))}
   addEventListener(){}
 }
 const media=new Media(),window={}
 vm.runInNewContext(read('direct.js'),{window,HTMLMediaElement:Media,Element:class{},document:{querySelectorAll:()=>[]},MutationObserver:class{observe(){} disconnect(){}},AbortController,setTimeout:f=>setTimeout(f,5),clearTimeout})
 await window.__sada2('usb')
 assert.equal(await media.play(),'playing')
 await window.__sada2('usb',true)
 await assert.rejects(media.play())
 await window.__sada2(null)
 assert.equal(media.play(),'playing')
})
test('late capture is disposed after timeout',async()=>{
 const deadline=vm.runInNewContext(read('core.js')+';deadline',{setTimeout,clearTimeout})
 let finish,stopped=false
 await assert.rejects(deadline(new Promise(r=>finish=r),5,s=>s.stop()),/timeout/)
 finish({stop(){stopped=true}})
 await new Promise(r=>setImmediate(r))
 assert.ok(stopped)
})
