// Only the page-local sink and privacy flag cross into MAIN. No extension storage or device labels.
(()=>{
  if(window.__sada2)return
  const media=HTMLMediaElement.prototype,play=media.play,attach=Element.prototype.attachShadow
  const refs=new Set(),seen=new WeakSet(),ctors=[],roots=new WeakSet()
  let guard=false,sink=null,version=0,events=new AbortController()
  const observer=new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)scan(n)})
  function remember(o){
    if(!seen.has(o)){
      seen.add(o);refs.add(new WeakRef(o))
      if(o instanceof HTMLMediaElement){
        const check=()=>apply(o).catch(()=>{})
        for(const type of ['play','loadedmetadata'])o.addEventListener(type,check,{signal:events.signal})
      }
    }
  }
  let queues=new WeakMap()
  function apply(o){
    if(sink===null)return Promise.resolve()
    const rev=version
    const prev=queues.get(o)
    if(prev?.rev===rev)return prev.promise
    const next=(prev?.promise||Promise.resolve()).catch(()=>{}).then(async()=>{
      if(rev!==version||o.state==='closed')return
      if(!o.setSinkId){if(sink==='')return;throw Error('Unsupported')}
      if(o.sinkId!==sink){
        const target=sink
        let timer,expired=false
        const work=Promise.resolve(o.setSinkId(target)).then(()=>{
          if(expired&&target!==sink)return o.setSinkId(sink??'')
        })
        if(typeof setTimeout==='function'){
          try{await Promise.race([work,new Promise((_,reject)=>{
            timer=setTimeout(()=>{expired=true;reject(Error('Output timeout'))},1400)
          })])}finally{clearTimeout(timer)}
        }else await work
      }
      if(rev===version&&o.sinkId!==sink)throw Error('Not verified')
    })
    queues.set(o,{rev,promise:next})
    const clear=()=>{if(queues.get(o)?.promise===next)queues.delete(o)}
    next.then(clear,clear)
    return next
  }
  function add(el){remember(el);if(sink!==null)apply(el).catch(()=>{})}
  function scan(root){
    if(!root.querySelectorAll)return
    if(root instanceof HTMLMediaElement)add(root)
    if(root.shadowRoot)watch(root.shadowRoot)
    for(const n of root.querySelectorAll('audio,video'))add(n)
    for(const n of root.querySelectorAll('*'))if(n.shadowRoot)watch(n.shadowRoot)
  }
  function watch(r){if(!roots.has(r)){roots.add(r);observer.observe(r,{childList:true,subtree:true});scan(r)}}
  function wrappedPlay(...args){
    remember(this)
    if(sink===null||this.sinkId===sink)return play.apply(this,args)
    return apply(this).catch(error=>{if(guard)throw error}).then(()=>play.apply(this,args))
  }
  function wrappedAttach(...args){const r=attach.apply(this,args);if(sink!==null&&r.mode==='open')watch(r);return r}
  media.play=wrappedPlay
  Element.prototype.attachShadow=wrappedAttach
  for(const key of ['Audio','AudioContext','webkitAudioContext']){
    const orig=window[key];if(!orig)continue
    const proxy=new Proxy(orig,{construct(t,args,n){
        // Keep page constructors intact even when the selected sink is unavailable.
        const instance=Reflect.construct(t,args,n);add(instance);return instance}})
    ctors.push([key,orig,proxy]);window[key]=proxy
  }
  window.__sada2=async (target,protect=false)=>{
    guard=protect
    sink=target===null?'':target;version++
    if(target!==null)watch(document)
    const jobs=[]
    for(const ref of refs){
      const o=ref.deref()
      if(!o||o.state==='closed'){refs.delete(ref);continue}
      jobs.push(apply(o))
    }
    const res=await Promise.allSettled(jobs),bad=res.filter(x=>x.status==='rejected')
    if(target===null){
      sink=null;observer.disconnect();events.abort()
      if(media.play===wrappedPlay)media.play=play
      if(Element.prototype.attachShadow===wrappedAttach)Element.prototype.attachShadow=attach
      for(const [key,old,proxy] of ctors)if(window[key]===proxy)window[key]=old
      delete window.__sada2
    }
    return {ok:jobs.length-bad.length,bad:bad.length,error:bad[0]?.reason?.name}
  }
})()
