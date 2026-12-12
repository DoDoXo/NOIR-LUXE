"use strict";
/* NOIR LUXE + MusicSquare integration.
   MusicSquare-compatible endpoints are configurable below. Replace any endpoint
   with your own proxy/bridge URL if the public service becomes unavailable. */
const MUSIC_API = {
  netease: "https://api.qijieya.cn/meting/",
  qq: "https://tang.api.s01s.cn/music_open_api.php",
  kuwo: "https://oiapi.net/api/Kuwo",
  joox: "https://apicx.asia/api/joox_music",
  jooxToken: "f84ao9lMF_q7husBWRfgUw",
  jooxBr: 4
};
const SOURCES = ["netease","qq","kuwo","joox"];
const SOURCE_NAMES = {netease:"网易云",qq:"QQ 音乐",kuwo:"酷我",joox:"JOOX"};
const SOURCE_COLORS = {netease:"#bd6963",qq:"#d1ad67",kuwo:"#ad925e",joox:"#8d9e79"};
const $ = id => document.getElementById(id);
const audio = $("audio");
const storeKey = "noir-luxe-musicsquare-v1";
const state = {
  view:"home", library:"favorites", query:"", results:[], queue:[], queueIndex:-1,
  current:null, playing:false, mode:"loop", lyrics:[], lyricIndex:-1, local:[], db:null
};
const library = loadLibrary();

function loadLibrary(){
  try{return Object.assign({favorites:[],playlists:[],recent:[]},JSON.parse(localStorage.getItem(storeKey)||"{}"));}
  catch(e){return {favorites:[],playlists:[],recent:[]};}
}
function saveLibrary(){localStorage.setItem(storeKey,JSON.stringify(library));}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function toast(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2300);}
function fmt(n){n=Math.max(0,Number(n)||0);return Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0");}
function duration(v){if(typeof v==="number")return Math.round(v);if(!v)return 0;const s=String(v);if(/^\d+(\.\d+)?$/.test(s))return Math.round(Number(s));return s.split(":").reduce((a,x)=>a*60+(Number(x)||0),0);}
async function getJSON(url,timeout=12000){
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),timeout);
  try{const r=await fetch(url,{signal:controller.signal});if(!r.ok)throw new Error("HTTP "+r.status);return await r.json();}
  finally{clearTimeout(timer);}
}
function trackBase(data,source,id,playUrl){
  return {id:source+":"+id,title:data.title||"",artist:data.artist||"",album:data.album||"",
    cover:data.cover||"",duration:data.duration||0,source,playUrl,kind:"full"};
}
function coverFrom(d){return d.album_pic||d.singer_pic||d.picture||d.pic||d.cover||d["专辑图片"]||d["封面"]||"";}

async function searchNetease(q,limit){
  const p=new URLSearchParams({type:"search",id:q,limit:String(limit),server:"netease"});
  const rows=await getJSON(MUSIC_API.netease+"?"+p);
  return (Array.isArray(rows)?rows:[]).map((x,i)=>{
    let id=x.id||x.songid||String(i+1),url=x.url||"";
    if(!id&&url){try{id=new URL(url).searchParams.get("id")||id;}catch(e){}}
    if(!url&&id)url=MUSIC_API.netease+"?server=netease&type=url&id="+encodeURIComponent(id);
    return trackBase({title:x.name||x.title,artist:x.artist||x.author,album:x.album,cover:x.pic||x.cover,duration:duration(x.duration)},"netease",id,url);
  }).filter(t=>t.title&&t.playUrl);
}
async function searchQQ(q,limit){
  const p=new URLSearchParams({msg:q,type:"json"});
  const payload=await getJSON(MUSIC_API.qq+"?"+p);
  const rows=Array.isArray(payload)?payload:(Array.isArray(payload?.data)?payload.data:[]);
  const out=await Promise.all(rows.slice(0,limit).map(async (x)=>{
    const mid=x.song_mid;if(!mid)return null;
    try{
      const d=await getJSON(MUSIC_API.qq+"?"+new URLSearchParams({msg:q,type:"json",mid}));
      const url=d.song_play_url_sq||d.song_play_url_pq||d.song_play_url_hq||d.song_play_url_standard||d.song_play_url_fq||d.song_play_url;
      if(!url)return null;
      const t=trackBase({title:d.song_title||d.song_name||x.song_title,artist:d.singer_name||x.singer_name,
        album:d.album_name||d.album_title,cover:coverFrom(d),duration:duration(d.song_time||d.duration)},"qq",mid,url);
      t.platformUrl=d.song_h5_url||"https://y.qq.com/";return t;
    }catch(e){return null;}
  }));
  return out.filter(Boolean);
}
async function searchKuwo(q,limit){
  const p=new URLSearchParams({msg:q,page:"1",limit:String(limit)});
  const payload=await getJSON(MUSIC_API.kuwo+"?"+p),rows=Array.isArray(payload?.data)?payload.data:[];
  const out=await Promise.all(rows.slice(0,limit).map(async (x,i)=>{
    if(x.rid==null)return null;
    try{
      const d0=await getJSON(MUSIC_API.kuwo+"?"+new URLSearchParams({msg:q,n:String(i+1),br:"1"}));
      const d=d0?.data&&!Array.isArray(d0.data)?d0.data:x,url=d.url||d.play_url;
      if(!url)return null;
      return trackBase({title:d.song||x.song,artist:d.singer||x.singer,album:d.album||x.album,
        cover:coverFrom(d)||coverFrom(x),duration:duration(d.duration||d.song_time)},"kuwo",d.rid||x.rid,url);
    }catch(e){return null;}
  }));
  return out.filter(Boolean);
}
async function searchJoox(q,limit){
  const p=new URLSearchParams({msg:q,token:MUSIC_API.jooxToken,br:String(MUSIC_API.jooxBr)});
  const payload=await getJSON(MUSIC_API.joox+"?"+p);
  const rows=payload?.code===200&&Array.isArray(payload?.data?.songs)?payload.data.songs:[];
  const out=await Promise.all(rows.slice(0,limit).map(async (x,i)=>{
    try{
      const d0=await getJSON(MUSIC_API.joox+"?"+new URLSearchParams({msg:q,n:String(i+1),token:MUSIC_API.jooxToken,br:String(MUSIC_API.jooxBr)}));
      const d=d0?.data||x,links=d["播放链接"]||{};
      const priority=["Atmos全景声","无损FLAC","Hi-Res无损","母带无损","OGG 320","MP3 320","AAC 192","OGG 192","MP3 128","AAC 96","AAC 48"];
      let url=priority.map(k=>links[k]).find(Boolean)||d.url||d.play_url;
      if(!url)return null;
      return trackBase({title:d["歌曲名称"]||x["歌曲名称"],artist:d["歌手"]||x["歌手"],album:d["专辑"]||x["专辑"],
        cover:coverFrom(d)||coverFrom(x),duration:duration(d.duration||d["时长"])},"joox",d.songmid||x.songmid||i,url);
    }catch(e){return null;}
  }));
  return out.filter(Boolean);
}
const SEARCHERS={netease:searchNetease,qq:searchQQ,kuwo:searchKuwo,joox:searchJoox};

function officialLinks(track){
  const q=encodeURIComponent([track?.title,track?.artist].filter(Boolean).join(" "));
  return [
    ["QQ 音乐","https://y.qq.com/n/ryqq_v2/search?w="+q],
    ["网易云","https://music.163.com/#/search/m/?s="+q+"&type=1"],
    ["酷我","https://kuwo.cn/search/list?key="+q],
    ["JOOX","https://www.joox.com/"]
  ];
}
function openView(view){
  state.view=view;
  document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id==="view-"+view));
  document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===view));
  $("breadcrumb").innerHTML=(view==="home"?"首页":view==="search"?"音乐搜索":"我的音乐")+" <span>/</span> "+(view==="home"?"音乐空间":"NOIR LUXE");
  if(view==="library")renderLibrary();
}
function setLibrary(tab){
  state.library=tab;openView("library");
  document.querySelectorAll("[data-lib]").forEach(b=>b.classList.toggle("active",b.dataset.lib===tab));
  renderLibrary();
}
function art(src){return src?esc(src):"data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100%" height="100%" fill="#211b10"/><text x="50%" y="56%" text-anchor="middle" font-size="32" fill="#c9a45c">N</text></svg>');}
function rowHTML(t,i){
  const fav=library.favorites.some(x=>x.id===t.id);
  return `<div class="track-row" data-track="${esc(t.id)}" data-index="${i}">
    <img src="${art(t.cover)}" alt="">
    <span class="track-meta"><b>${esc(t.title)}</b><small>${esc(t.artist)}${t.album?" · "+esc(t.album):""}</small></span>
    <span class="track-source">${esc(SOURCE_NAMES[t.source]||"NOIR")}</span>
    <span class="track-actions"><button data-fav="${esc(t.id)}" title="收藏">${fav?"♥":"♡"}</button><button data-add="${esc(t.id)}" title="加入歌单">＋</button></span>
  </div>`;
}
function bindRows(container,tracks){
  container.querySelectorAll(".track-row").forEach(row=>{
    const t=tracks[Number(row.dataset.index)];
    row.addEventListener("click",e=>{
      if(e.target.closest("[data-fav]")){toggleFavorite(t);return;}
      if(e.target.closest("[data-add]")){addTrackToPlaylist(t);return;}
      playList(tracks,Number(row.dataset.index));
    });
  });
}
async function doSearch(q){
  q=String(q||"").trim();if(!q){toast("先输入歌曲或歌手名称");return;}
  state.query=q;state.results=[];openView("search");$("search-query").value=q;$("search-status").textContent="正在搜索四大音乐平台…";
  $("search-results").innerHTML='<div class="empty-state">正在连接音乐平台，请稍候…</div>';
  const selected=[...$("source-filter").querySelectorAll("input:checked")].map(x=>x.value);
  if(!selected.length){$("search-status").textContent="请至少选择一个音乐平台。";return;}
  const settled=await Promise.all(selected.map(async source=>{
    try{return {source,tracks:await SEARCHERS[source](q,8),error:false};}
    catch(e){return {source,tracks:[],error:true};}
  }));
  if(state.query!==q)return;
  const seen=new Set();
  state.results=settled.flatMap(x=>x.tracks).filter(t=>{
    const k=(t.title+"|"+t.artist).toLowerCase().replace(/\s/g,"");
    if(seen.has(k))return false;seen.add(k);return true;
  });
  $("search-status").textContent=settled.map(x=>SOURCE_NAMES[x.source]+(x.error?"：连接失败":`：${x.tracks.length} 首`)).join("　·　");
  renderTrackRows($("search-results"),state.results);
  if(!state.results.length) $("search-results").innerHTML='<div class="empty-state">没有获取到可播放结果。接口可能暂时不可用，请稍后重试，或使用上方官方平台入口。</div>';
}
function renderTrackRows(el,tracks){
  el.innerHTML=tracks.length?tracks.map(rowHTML).join(""):'<div class="empty-state">这里暂时还没有歌曲。</div>';
  bindRows(el,tracks);
}
function playList(list,index){
  state.queue=list.slice();state.queueIndex=index;playCurrent();
}
async function playCurrent(){
  const t=state.queue[state.queueIndex];if(!t)return;
  state.current=t;audio.src=t.playUrl;audio.load();
  try{await audio.play();}catch(e){toast("播放未能自动开始，请再点一次播放");}
  library.recent=[t,...library.recent.filter(x=>x.id!==t.id)].slice(0,50);saveLibrary();
  $("player-title").textContent=t.title;$("player-artist").textContent=t.artist||"未知歌手";
  $("player-source").textContent=SOURCE_NAMES[t.source]||"NOIR LUXE";
  $("player-quality").textContent=t.source==="noir"?"NOIR ORIGINAL": "FULL TRACK · "+(SOURCE_NAMES[t.source]||"MUSIC");
  $("player-cover").onerror=()=>{$("player-cover").style.opacity="0";};
  $("player-cover").onload=()=>{$("player-cover").style.opacity="1";};
  $("dock-cover").onerror=()=>{$("dock-cover").style.opacity="0";};
  $("dock-cover").onload=()=>{$("dock-cover").style.opacity="1";};
  $("player-cover").src=art(t.cover);$("dock-cover").src=art(t.cover);
  const glowSrc=(art(t.cover)||"").replace(/^http:/,"https:");document.documentElement.style.setProperty("--art",glowSrc?`url("${glowSrc}")`:"none");
  $("dock-title").textContent=t.title;$("dock-artist").textContent=t.artist||"";
  $("player-favorite").textContent=library.favorites.some(x=>x.id===t.id)?"♥":"♡";
  $("official-links").innerHTML=officialLinks(t).map(([n,u])=>`<a href="${u}" target="_blank" rel="noopener">${n} ↗</a>`).join("");
  $("player-screen").classList.add("open");$("player-screen").setAttribute("aria-hidden","false");
  fetchLyrics(t);renderHomeRecent();renderLibrary();
}
function togglePlay(){if(!state.current)return;if(audio.paused)audio.play().catch(()=>{});else audio.pause();}
function stepTrack(dir){
  if(!state.queue.length)return;
  let i;
  if(state.mode==="shuffle"&&dir>0&&state.queue.length>1){
    do{i=Math.floor(Math.random()*state.queue.length);}while(i===state.queueIndex);
  }else{
    i=state.queueIndex+dir;
    if(i<0)i=state.queue.length-1;
    if(i>=state.queue.length)i=0;
  }
  state.queueIndex=i;playCurrent();
}
function toggleFavorite(t=state.current){
  if(!t)return;
  const i=library.favorites.findIndex(x=>x.id===t.id);
  if(i>=0){library.favorites.splice(i,1);toast("已取消收藏");}
  else{library.favorites.unshift(t);toast("已加入收藏");}
  saveLibrary();$("player-favorite").textContent=library.favorites.some(x=>x.id===t.id)?"♥":"♡";
  renderLibrary();renderHomeRecent();
}
function addTrackToPlaylist(t){
  if(!t)return;
  if(!library.playlists.length){const name=prompt("新建歌单名称：","我的歌单");if(!name)return;library.playlists.push({id:"pl"+Date.now(),name,tracks:[]});}
  const names=library.playlists.map((p,i)=>`${i+1}. ${p.name}`).join("\n");
  const choice=Number(prompt("输入歌单序号：\n"+names,"1"))-1;
  const pl=library.playlists[choice];if(!pl)return;
  if(!pl.tracks.some(x=>x.id===t.id))pl.tracks.push(t);
  saveLibrary();toast("已加入歌单："+pl.name);renderLibrary();
}
function renderHomeRecent(){renderTrackRows($("home-recent"),library.recent.slice(0,5));}
function renderFeatured(){
  const tracks=[
    {id:"noir:midnight-velvet",title:"午夜丝绒",artist:"NOIR LUXE ORIGINALS",cover:"assets/covers/midnight-velvet.jpg",playUrl:"assets/audio/midnight-velvet.m4a",source:"noir"},
    {id:"noir:obsidian-waltz",title:"黑曜华尔兹",artist:"NOIR LUXE ORIGINALS",cover:"assets/covers/obsidian-waltz.jpg",playUrl:"assets/audio/obsidian-waltz.m4a",source:"noir"},
    {id:"noir:moonlit-room",title:"月光房间",artist:"NOIR LUXE ORIGINALS",cover:"assets/covers/silk-and-smoke.jpg",playUrl:"assets/audio/moonlit-room.m4a",source:"noir"},
    {id:"noir:rainy-trumpet",title:"雨夜小号",artist:"NOIR LUXE ORIGINALS",cover:"assets/covers/neon-rain.jpg",playUrl:"assets/audio/rainy-trumpet.m4a",source:"noir"}
  ];
  $("featured-grid").innerHTML=tracks.map((t,i)=>`<button class="featured-card" data-feature="${i}"><img src="${art(t.cover)}" alt=""><b>${t.title}</b><small>NOIR LUXE ORIGINALS</small></button>`).join("");
  $("featured-grid").querySelectorAll("[data-feature]").forEach(b=>b.addEventListener("click",()=>playList(tracks,Number(b.dataset.feature))));
}
function renderLibrary(){
  const el=$("library-content");if(!el)return;
  const tab=state.library;
  if(tab==="local"){
    el.innerHTML=`<div class="library-actions"><button class="small-gold" id="import-local">＋ 导入本地音乐</button></div>`+
      (state.local.length?state.local.map(rowHTML).join(""):'<div class="empty-state">本地音乐只保存在当前设备。点击上方按钮导入音频。</div>');
    $("import-local").addEventListener("click",()=>$("local-files").click());
    bindRows(el,state.local);return;
  }
  if(tab==="playlists"){
    el.innerHTML=`<form class="create-playlist" id="create-playlist"><input id="playlist-name" placeholder="新建歌单名称"><button class="small-gold">创建歌单</button></form>`+
      library.playlists.map((p,i)=>`<div class="playlist-card"><span><b>${esc(p.name)}</b><small>${p.tracks.length} 首歌曲</small></span><button class="small-gold" data-open-pl="${i}">打开</button></div>`).join("");
    $("create-playlist").addEventListener("submit",e=>{e.preventDefault();const name=$("playlist-name").value.trim();if(!name)return;library.playlists.push({id:"pl"+Date.now(),name,tracks:[]});saveLibrary();renderLibrary();});
    el.querySelectorAll("[data-open-pl]").forEach(b=>b.addEventListener("click",()=>{const p=library.playlists[Number(b.dataset.openPl)];renderTrackRows(el,p.tracks);}));
    return;
  }
  const tracks=tab==="favorites"?library.favorites:library.recent;
  el.innerHTML=tracks.length?`<div class="library-actions"><button class="small-gold" id="play-all">▶ 全部播放</button></div>`:'<div class="empty-state">这里还没有歌曲。</div>';
  if(tracks.length){el.insertAdjacentHTML("beforeend",tracks.map(rowHTML).join(""));bindRows(el,tracks);$("play-all").addEventListener("click",()=>playList(tracks,0));}
}
function parseLrc(raw){
  const lines=[];
  String(raw||"").split(/\r?\n/).forEach(line=>{
    const m=[...line.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    const text=line.replace(/\[[^\]]+\]/g,"").trim();if(!text)return;
    m.forEach(x=>lines.push({time:Number(x[1])*60+Number(x[2])+Number("0."+(x[3]||0)),text}));
  });
  return lines.sort((a,b)=>a.time-b.time);
}
async function fetchLyrics(t){
  state.lyrics=[];state.lyricIndex=-1;$("lyrics-panel").innerHTML='<div class="lyrics-empty">正在查找歌词…</div>';
  try{
    const p=new URLSearchParams({track_name:t.title,artist_name:t.artist||""});
    const data=await getJSON("https://lrclib.net/api/search?"+p,9000);
    const hit=(data||[]).find(x=>x.syncedLyrics)||data?.[0];
    state.lyrics=parseLrc(hit?.syncedLyrics||hit?.plainLyrics||"");
    $("lyrics-panel").innerHTML=state.lyrics.length?state.lyrics.map((l,i)=>{
      const ok=typeof l.time==="number"&&isFinite(l.time)&&l.time>=0;
      return `<div class="lyric-line${ok?" seekable":""}" data-lyric="${i}" data-time="${ok?l.time.toFixed(3):""}"${ok?' tabindex="0" role="button" aria-label="跳转到这句歌词"':""}>${esc(l.text)}</div>`;
    }).join(""):'<div class="lyrics-empty">暂未找到同步歌词</div>';
    bindLyricSeek();
  }catch(e){$("lyrics-panel").innerHTML='<div class="lyrics-empty">歌词服务暂时不可用</div>';}
}
function updateLyrics(){
  if(!state.lyrics.length)return;
  const time=audio.currentTime||0;
  let i=-1;for(let n=0;n<state.lyrics.length;n++){if(time>=state.lyrics[n].time)i=n;else break;}
  if(i===state.lyricIndex)return;state.lyricIndex=i;
  $("lyrics-panel").querySelectorAll(".lyric-line").forEach((el,n)=>el.classList.toggle("active",n===i));
  const panel=$("lyrics-panel"),active=panel.querySelector(".active");
  if(active){
    const pr=panel.getBoundingClientRect(),ar=active.getBoundingClientRect();
    const delta=(ar.top-pr.top)-(pr.height-ar.height)/2;
    if(Math.abs(delta)>1)panel.scrollTo({top:panel.scrollTop+delta,behavior:"smooth"});
  }
}
function bindLyricSeek(){
  const panel=$("lyrics-panel");
  panel.querySelectorAll(".lyric-line.seekable").forEach(el=>{
    const go=e=>{e.preventDefault();e.stopPropagation();seekToLyric(Number(el.dataset.lyric));};
    el.addEventListener("click",go);
    el.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "||e.key==="Spacebar")go(e);});
  });
}
function seekToLyric(i){
  const line=state.lyrics[i];
  if(!line||!isFinite(line.time)||line.time<0){toast("这句歌词没有时间信息，无法跳转");return;}
  if(!state.current){toast("还没有正在播放的歌曲");return;}
  const dur=audio.duration;
  const hasDur=isFinite(dur)&&dur>0;
  let rangeOK=false;
  try{for(let k=0;k<audio.seekable.length;k++){if(audio.seekable.end(k)>0){rangeOK=true;break;}}}catch(e){}
  if(!hasDur&&!rangeOK){toast("当前音源不支持进度跳转");return;}
  const target=hasDur?Math.min(line.time,Math.max(0,dur-0.3)):line.time;
  try{audio.currentTime=target;}catch(e){toast("当前音源不支持进度跳转");return;}
  state.lyricIndex=-2;updateLyrics();
  const after=audio.currentTime||0;
  if(Math.abs(after-target)>1.5)toast("该音源跳转受限，实际停在 "+fmt(after));
  else toast("已跳转到 "+fmt(target));
}
function openPlayer(){if(!state.current){toast("先搜索并播放一首歌曲");return;}$("player-screen").classList.add("open");}
function closePlayer(){$("player-screen").classList.remove("open");$("player-screen").setAttribute("aria-hidden","true");}
function initLocalDB(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open("noir-luxe-audio",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("files",{keyPath:"id"});
    req.onsuccess=()=>{state.db=req.result;resolve();};req.onerror=()=>reject(req.error);
  });
}
async function loadLocal(){
  try{
    if(!state.db)await initLocalDB();
    const records=await new Promise((resolve,reject)=>{const r=state.db.transaction("files").objectStore("files").getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error);});
    state.local=records.map(r=>({id:"local:"+r.id,title:r.title,artist:"本地文件",cover:"",duration:r.duration||0,playUrl:URL.createObjectURL(r.blob),source:"local"}));
  }catch(e){state.local=[];}
}
$("local-files").addEventListener("change",async e=>{
  const files=[...e.target.files||[]];if(!files.length)return;
  try{
    if(!state.db)await initLocalDB();
    for(const f of files){
      const id=Date.now().toString(36)+Math.random().toString(36).slice(2);
      const blob=f;
      await new Promise((resolve,reject)=>{const tx=state.db.transaction("files","readwrite");tx.objectStore("files").put({id,title:f.name.replace(/\.[^.]+$/,""),blob,duration:0});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
    }
    await loadLocal();setLibrary("local");toast("本地音乐导入完成");
  }catch(err){toast("导入失败，浏览器可能不支持本地存储");}
  e.target.value="";
});
function updatePlayButtons(){
  const playing=!audio.paused;
  $("dock-play").textContent=playing?"Ⅱ":"▶";$("main-play").textContent=playing?"Ⅱ":"▶";
}
audio.addEventListener("play",updatePlayButtons);audio.addEventListener("pause",updatePlayButtons);
audio.addEventListener("timeupdate",()=>{
  const d=audio.duration||0,c=audio.currentTime||0;
  $("current-time").textContent=fmt(c);$("duration").textContent=fmt(d);
  if(document.activeElement!==$("seek"))$("seek").value=d?c/d*1000:0;
  $("seek").style.setProperty("--p",(d?Math.min(100,c/d*100):0).toFixed(2)+"%");
  $("dock-progress").style.width=(d?c/d*100:0)+"%";updateLyrics();
});
audio.addEventListener("ended",()=>stepTrack(1));
$("seek").addEventListener("input",()=>{if(audio.duration)audio.currentTime=audio.duration*Number($("seek").value)/1000;});
$("volume").addEventListener("input",()=>audio.volume=Number($("volume").value));
$("volume-button").addEventListener("click",()=>{audio.muted=!audio.muted;$("volume-button").textContent=audio.muted?"×":"◖))";});
$("dock-play").addEventListener("click",togglePlay);$("main-play").addEventListener("click",togglePlay);
$("dock-prev").addEventListener("click",()=>stepTrack(-1));$("prev-track").addEventListener("click",()=>stepTrack(-1));
$("dock-next").addEventListener("click",()=>stepTrack(1));$("next-track").addEventListener("click",()=>stepTrack(1));
$("dock-open").addEventListener("click",openPlayer);$("open-player-top").addEventListener("click",openPlayer);
$("close-player").addEventListener("click",closePlayer);$("player-backdrop").addEventListener("click",closePlayer);
$("player-favorite").addEventListener("click",()=>toggleFavorite());
$("mode-button").addEventListener("click",()=>{state.mode=state.mode==="loop"?"shuffle":"loop";$("mode-button").textContent=state.mode==="loop"?"↻":"⤨";toast(state.mode==="loop"?"列表循环":"随机播放");});
$("home-search").addEventListener("submit",e=>{e.preventDefault();doSearch($("home-query").value);});
$("search-form").addEventListener("submit",e=>{e.preventDefault();doSearch($("search-query").value);});
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>openView(b.dataset.view)));
document.querySelectorAll("[data-library]").forEach(b=>b.addEventListener("click",()=>setLibrary(b.dataset.library)));
document.querySelectorAll("[data-lib]").forEach(b=>b.addEventListener("click",()=>setLibrary(b.dataset.lib)));
$("player-screen").addEventListener("keydown",e=>{if(e.key==="Escape")closePlayer();});
document.addEventListener("keydown",e=>{
  if(["INPUT","TEXTAREA"].includes(document.activeElement.tagName))return;
  if(e.code==="Space"){e.preventDefault();togglePlay();}
  if(e.key==="ArrowRight"&&audio.duration)audio.currentTime=Math.min(audio.duration,audio.currentTime+5);
  if(e.key==="ArrowLeft")audio.currentTime=Math.max(0,audio.currentTime-5);
});
$("search-query").addEventListener("keydown",e=>{if(e.key==="Enter")doSearch(e.target.value);});
$("player-dock").addEventListener("dblclick",openPlayer);
$("breadcrumb").addEventListener("click",()=>openView("home"));
document.querySelectorAll(".platform-card").forEach(a=>a.addEventListener("click",()=>{}));
renderFeatured();renderHomeRecent();loadLocal().then(()=>{});
