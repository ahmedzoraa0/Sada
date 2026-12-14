const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),cp=require('node:child_process')
const root=fs.mkdtempSync(path.resolve('test-profile-')),ext=path.join(root,'extension')
fs.cpSync('Sada',ext,{recursive:true})
const write=(file,str)=>fs.writeFileSync(path.join(ext,file),str)
const server=http.createServer((req,res)=>{
 if(req.url==='/result'){
 let msg='';req.on('data',b=>msg+=b);req.on('end',()=>{console.log(msg);res.end('ok');finish(msg.includes('"pass":true')?0:1)})
 }else res.end('<html><video></video>test audio</html>')
})
let child,done
function finish(code){if(done)return;done=true;child?.kill();server.close();setTimeout(()=>process.exit(code),500)}
server.listen(0,'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+server.address().port
 const manifest=JSON.parse(fs.readFileSync(path.join(ext,'manifest.json')))
 manifest.host_permissions=['http://127.0.0.1/*']
 write('manifest.json',JSON.stringify(manifest))
 fs.appendFileSync(path.join(ext,'worker.js'),"\nchrome.runtime.onInstalled.addListener(()=>tabs.create({url:'test.html'}))")
 write('test.html','<html><body><script src="test.js"></script></body></html>')
 write('test.js',`
 console.log('Sada test ready');const wait=ms=>new Promise(r=>setTimeout(r,ms)),log={}
 async function frame(name){
 const f=document.createElement('iframe');f.src=name+'.html';document.body.append(f);await wait(750)
 const doc=f.contentDocument
 log[name]=[doc.querySelector('aside')?.textContent,doc.querySelector('main')?.innerText?.slice(0,160),doc.querySelectorAll('button').length]
 if(!doc.querySelector('main')?.children.length)throw Error(name+' not rendered')
 return f
 }
 async function test(){
 const t=await chrome.tabs.create({url:'${url}',active:true});await wait(800)
 await frame('popup');await frame('settings');await frame('panel')
 const send=(op,c)=>chrome.runtime.sendMessage({op,id:t.id,c})
 log.direct=await send('route',{mode:'Direct'})
 log.reset=await send('reset')
 log.contexts=typeof chrome.offscreen.hasDocument
 const a=await frameAudio()
 log.dsp=a
 log.pass=log.direct?.value?.status==='Active'&&!log.reset?.error&&a==='ok'
 }
 async function frameAudio(){
 const f=document.createElement('iframe');f.src='audio.html';document.body.append(f);await wait(500)
 const w=f.contentWindow
 const ac=new w.AudioContext(),stream=ac.createMediaStreamDestination()
 const oscillator=ac.createOscillator();oscillator.connect(stream);oscillator.start()
 w.navigator.mediaDevices.getUserMedia=async()=>stream.stream
 const s=await w.start(77,'test')
 const status=await w.update(77,s,w.config({compress:true,mono:true,volume:125,normalize:true,eq:[1,2,3],delay:20}))
 await wait(550);log.level=s.level;await w.close(77);await ac.close()
 return status==='Active'&&s.level>0?'ok':status
 }
 test().catch(e=>log.error=e.stack||String(e)).finally(()=>console.log(JSON.stringify(log))).finally(()=>fetch('${url}/result',{method:'POST',body:JSON.stringify(log)}))
 `)
 child=cp.spawn(process.env.SADA_BROWSER||'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',['--headless=new','--enable-logging=stderr','--disable-gpu','--in-process-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--mute-audio','--autoplay-policy=no-user-gesture-required','--user-data-dir='+path.join(root,'profile'),'--disable-extensions-except='+ext,'--load-extension='+ext,'about:blank'],{windowsHide:true})
 child.on('error',console.error);child.stderr.on('data',b=>{if(/extension|manifest|worker|CONSOLE|fatal/i.test(b))console.log(b.toString().slice(0,450))})
 setTimeout(()=>{console.log('Browser test timed out');finish(1)},22000)
})


