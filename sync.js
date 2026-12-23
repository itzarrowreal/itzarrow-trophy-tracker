/* Private cross-device sync. Server stores only authenticated encrypted payloads. */
(() => {
  'use strict';
  const URL='https://itzarrow-trophy-sync.foamybear2050.chatgpt.site/v1/vault';
  const KEY='itht-sync-v1';
  const encoder=new TextEncoder(), decoder=new TextDecoder();
  const TIERS=new Set(['platinum','gold','silver','bronze']);
  const empty=()=>({v:1,games:{}});
  const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const enc=b=>btoa(Array.from(new Uint8Array(b),x=>String.fromCharCode(x)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const dec=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
  const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
  const concat=(a,b)=>{const out=new Uint8Array(a.length+b.length);out.set(a);out.set(b,a.length);return out;};
  const clone=o=>JSON.parse(JSON.stringify(o));
  const status=s=>{const el=document.getElementById('cloudSyncStatus');if(el)el.textContent=s;};
  let busy=false,pending=false,queued=null;
  function queueSync(){
    clearTimeout(queued);
    queued=setTimeout(()=>{if(busy)pending=true;else sync();},400);
  }
  function state(){const s=localStorage.getItem(KEY);return s?JSON.parse(s):{};}
  function saveState(s){localStorage.setItem(KEY,JSON.stringify(s));}
  async function keys(code){
    if(!/^[A-Za-z0-9_-]{43}$/.test(code)||enc(dec(code))!==code)throw Error('Paste your full private pairing code.');
    const secret=dec(code);
    const auth=hex(await crypto.subtle.digest('SHA-256',concat(encoder.encode('itzarrow-sync-auth-v1\0'),secret)));
    const raw=await crypto.subtle.digest('SHA-256',concat(encoder.encode('itzarrow-sync-key-v1\0'),secret));
    return {auth,key:await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt'])};
  }
  async function encrypt(value,key){
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode('itzarrow-trophy-sync-v1')},key,encoder.encode(JSON.stringify(value)));
    return enc(concat(iv,new Uint8Array(cipher)));
  }
  function validate(data){
    if(!data||data.v!==1||!data.games||typeof data.games!=='object'||Array.isArray(data.games)||Object.keys(data.games).length>1000)throw Error('Unsupported sync data.');
    for(const [sid,g] of Object.entries(data.games)){
      if(!/^\d+$/.test(sid)||typeof g.name!=='string'||g.name.length>300||!g.trophies||typeof g.trophies!=='object'||Array.isArray(g.trophies)||Object.keys(g.trophies).length>5000)throw Error('Invalid synced game.');
      for(const [tid,t] of Object.entries(g.trophies)){
        if(['__proto__','constructor','prototype'].includes(tid)||!t||typeof t.name!=='string'||!t.name||typeof t.earned!=='boolean'||!TIERS.has(t.tier))throw Error('Invalid synced trophy.');
      }
    }
  }
  async function decrypt(cipher,key){
    if(!cipher)return empty();
    const b=dec(cipher);
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:encoder.encode('itzarrow-trophy-sync-v1')},key,b.slice(12));
    const data=JSON.parse(decoder.decode(plain));validate(data);return data;
  }
  function snapshot(games){
    const out=empty();
    for(const g of games){
      const sid=String(g.psraySetId||'');
      if(!/^\d+$/.test(sid)||out.games[sid])continue;
      const trophies={};
      for(const t of g.trophies){
        const id=String(t.importId||'');
        if(!id||['__proto__','constructor','prototype'].includes(id)||!TIERS.has(t.tier))continue;
        // A pre-import manual trophy may refer to this same exact named award.
        const matched=g.trophies.filter(x=>!x.importId&&norm(x.name)===norm(t.name)&&x.tier===t.tier&&x.earned);
        const earned=!!t.earned||matched.length>0;
        const earnedAt=t.earnedAt||matched.find(x=>x.earnedAt)?.earnedAt||'';
        trophies[id]={name:t.name,tier:t.tier,description:t.description||'',group:t.group||'',icon:t.icon||'',importId:id,earned,earnedAt};
      }
      if(Object.keys(trophies).length)out.games[sid]={name:g.name,platform:g.platform||'PS5',artwork:g.artwork||'',setName:g.name,trophies};
    }
    return out;
  }
  function merge(remote,local,baseline){
    const out=clone(remote);
    for(const [sid,lg] of Object.entries(local.games)){
      const rg=out.games[sid]||=( {...lg,trophies:{}} );
      const bg=baseline.games?.[sid]?.trophies||{};
      for(const k of ['name','platform','artwork','setName'])if(!rg[k]&&lg[k])rg[k]=lg[k];
      for(const [tid,lt] of Object.entries(lg.trophies)){
        const rt=rg.trophies[tid],bt=bg[tid];
        if(!rt){rg.trophies[tid]=clone(lt);continue;}
        for(const k of ['name','tier','description','group','icon','importId'])if(!rt[k]&&lt[k])rt[k]=lt[k];
        if(!bt){if(lt.earned&&!rt.earned){rt.earned=true;rt.earnedAt=lt.earnedAt||'';}}
        else if(lt.earned!==bt.earned && (!rt.recorded||lt.earned)){
          rt.earned=lt.earned;rt.earnedAt=lt.earned?lt.earnedAt||'':'';
        }
      }
    }
    return out;
  }
  async function exchange(code,local,baseline){
    const {auth,key}=await keys(code);
    async function req(method,body){
      const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),12000);
      try{
        const r=await fetch(URL,{method,headers:{'Authorization':'Bearer '+auth,'Content-Type':'application/json'},cache:'no-store',credentials:'omit',signal:controller.signal,...(body===undefined?{}:{body:JSON.stringify(body)})});
        if(r.status===409)return null;
        if(r.status===401)throw Error('Pairing code not accepted.');
        if(!r.ok)throw Error('Sync service unavailable ('+r.status+').');
        return await r.json();
      }finally{clearTimeout(timer);}
    }
    for(let i=0;i<4;i++){
      const row=await req('GET'),remote=await decrypt(row.ciphertext,key),out=merge(remote,local,baseline);
      if(JSON.stringify(remote)===JSON.stringify(out))return out;
      const written=await req('PUT',{revision:row.revision,ciphertext:await encrypt(out,key)});
      if(written)return out;
    }
    throw Error('Both devices are updating. Will retry.');
  }
  function apply(games,remote){
    const result=clone(games);
    for(const [sid,rg] of Object.entries(remote.games)){
      const all=result.filter(x=>String(x.psraySetId||'')===sid);
      if(all.length>1)continue;
      let game=all[0];
      if(!game){
        const candidates=result.filter(x=>!x.psraySetId&&norm(x.name)===norm(rg.name)&&String(rg.platform).split(',').map(p=>p.trim()).includes(x.platform));
        // Preserve manual-only progress; attach only one exact title/platform candidate.
        if(candidates.length===1){game=candidates[0];rememberManualProgress(game);game.psraySetId=sid;}
        else {
          const platform=String(rg.platform||'PS5').split(',')[0].trim();
          game={id:'sync-'+sid,name:rg.name,platform,artwork:rg.artwork||'',psraySetId:sid,trophies:[],checklistTracking:true};
          result.push(game);
        }
      }
      if(!game.artwork&&rg.artwork)game.artwork=rg.artwork;
      for(const [tid,rt] of Object.entries(rg.trophies)){
        let trophy=game.trophies.find(t=>t.importId===tid);
        if(trophy && norm(trophy.name)!==norm(rt.name))continue;
        if(!trophy){
          const manual=game.trophies.filter(t=>!t.importId&&norm(t.name)===norm(rt.name)&&t.tier===rt.tier);
          if(manual.length===1){trophy=manual[0];trophy.importId=tid;trophy.source='psray';}
          else {trophy={id:'psray-'+tid,importId:tid,name:rt.name,tier:rt.tier,source:'psray',description:rt.description||'',group:rt.group||'',icon:rt.icon||'',earned:false};game.trophies.push(trophy);}
          // First-time reconciliation must not erase a manually-earned award.
          if(trophy.earned&&!rt.earned)continue;
        }
        trophy.earned=rt.earned;
        if(rt.earned){if(rt.earnedAt)trophy.earnedAt=rt.earnedAt;}
        else delete trophy.earnedAt;
      }
      syncCounts(game);
    }
    return result;
  }
  async function sync(){
    if(busy){pending=true;return;}
    if(document.visibilityState==='hidden')return;
    let s;try{s=state();}catch{status('Sync setup could not be read. Local data was not changed.');return;}
    if(!s.code)return;
    busy=true;status('Syncing encrypted progress…');
    try{
      const prior=getGames(),local=snapshot(prior),raw=localStorage.getItem('itht-games');
      const remote=await exchange(s.code,local,s.baseline||empty());
      if(state().code!==s.code)return;
      if(document.querySelector('.game-modal')||localStorage.getItem('itht-games')!==raw){
        // The submitted snapshot was acknowledged by the server. Use that
        // actual local snapshot as the baseline, not the unseen remote state.
        // This exports subsequent reversals even if they happen mid-request,
        // and never overwrites the modal's in-memory checklist.
        s.baseline=local;saveState(s);
        if(localStorage.getItem('itht-games')!==raw)pending=true;
        status('Synced • edits sent. Incoming progress applies when the checklist closes.');
        return;
      }
      const updated=apply(prior,remote);
      if(JSON.stringify(updated)!==JSON.stringify(prior)){saveGames(updated);renderAll();}
      // Use remote baseline, not applied local-only manual state, so newly matched earned items are sent next round.
      s.baseline=remote;saveState(s);
      status('Synced • '+new Date().toLocaleTimeString()+' • '+Object.keys(remote.games).length+' linked game(s)');
    }catch(error){status('Sync paused: '+(error.message||'Offline')+' Your local data is safe.');}
    finally{busy=false;if(pending){pending=false;queueSync();}}
  }
  window.addEventListener('DOMContentLoaded',()=>{
    try{if(state().code)status('Paired • waiting to sync');}catch{}
    document.getElementById('cloudPair').addEventListener('click',async()=>{
      if(busy)return;
      const input=document.getElementById('cloudCode'),code=input.value.trim();
      try{
        await keys(code);
        const s=state();if(s.code!==code)saveState({code,baseline:empty()});
        input.value='';sync();
      }catch(e){status(e.message);}
    });
    document.getElementById('cloudNow').addEventListener('click',sync);
    document.getElementById('cloudDisconnect').addEventListener('click',()=>{
      if(busy){status('Wait for the current sync to finish.');return;}
      localStorage.removeItem(KEY);status('Disconnected. Local trophy history preserved.');
    });
    setInterval(sync,15000);window.addEventListener('focus',sync);window.addEventListener('online',sync);document.addEventListener('visibilitychange',sync);window.addEventListener('itht-games-saved',queueSync);window.addEventListener('itht-sync-view-ready',queueSync);setTimeout(sync,1000);
  });
  // Test hook in the isolated local harness only; never expose keys or persisted state.
  if(location.hostname==='localhost'||location.hostname==='127.0.0.1')window.__syncTest={snapshot,merge,apply,keys,encrypt,decrypt,exchange};
})();
