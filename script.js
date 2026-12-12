"use strict";
/* 音乐站·优化版（静态公开版）
   音源均为正规公开接口，浏览器直连：
   Apple 官方 30 秒试听 / Audius 完整版 / Wikimedia Commons（逐文件许可）/
   Internet Archive（仅明确 CC 或公有领域许可）/ ccMixter（CC，接口不稳定，默认关闭）。
   QQ音乐、网易云、酷我只提供官方搜索深链，JOOX 为官网链接。
   收藏、歌单、最近播放保存在本机浏览器 localStorage，本地音频保存在 IndexedDB，
   每个访客独立，不跨设备同步。歌词来自 LRCLIB。 */

/* ---------------- icons (inline SVG, lucide-style strokes) ---------------- */
var ICONS = {
  home:'<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22v-8h6v8"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  list:'<path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/>',
  heart:'<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  history:'<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  upload:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  play:'<polygon points="6 3 20 12 6 21 6 3" fill="currentColor" stroke="none"/>',
  pause:'<rect x="5" y="4" width="4.5" height="16" rx="1" fill="currentColor" stroke="none"/><rect x="14.5" y="4" width="4.5" height="16" rx="1" fill="currentColor" stroke="none"/>',
  next:'<polygon points="5 4 15 12 5 20 5 4" fill="currentColor" stroke="none"/><rect x="16.5" y="4" width="3" height="16" rx="1" fill="currentColor" stroke="none"/>',
  prev:'<polygon points="19 4 9 12 19 20 19 4" fill="currentColor" stroke="none"/><rect x="4.5" y="4" width="3" height="16" rx="1" fill="currentColor" stroke="none"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  chevDown:'<path d="m6 9 6 6 6-6"/>',
  chevLeft:'<path d="m15 18-6-6 6-6"/>',
  trash:'<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  repeat:'<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  repeat1:'<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/><path d="M11 10h1v4"/>',
  shuffle:'<path d="M2 18h4l10-12h4"/><path d="m18 4 2 2-2 2"/><path d="M2 6h4l2.5 3"/><path d="M13.5 15 16 18h4"/><path d="m18 16 2 2-2 2"/>',
  vol:'<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
  volX:'<path d="M11 5 6 9H2v6h4l5 4z"/><path d="m22 9-6 6M16 9l6 6"/>',
  music:'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  disc:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="2.5"/>',
  lyrics:'<path d="M4 6h16M4 12h10M4 18h13"/>',
  ext:'<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  pencil:'<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>'
};
function icon(name, size){
  return '<svg class="ic" '+(size?'style="width:'+size+'px;height:'+size+'px" ':'')+
    'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
    (ICONS[name]||"")+'</svg>';
}
document.querySelectorAll("[data-icon]").forEach(function(el){ el.innerHTML = icon(el.getAttribute("data-icon")); });

/* ---------------- constants & state ---------------- */
var SOURCE_META = {
  apple:   {name:"Apple",    color:"#ff5d73"},
  audius:  {name:"Audius",   color:"#22b573"},
  ccmixter:{name:"ccMixter", color:"#2f9fd8"},
  commons: {name:"Commons",  color:"#7ba428"},
  archive: {name:"Archive",  color:"#e08a3c"},
  noir:    {name:"精选",      color:"#d8bd83"},
  local:   {name:"本地",      color:"#9b5de5"}
};
var SEARCH_SOURCES = ["apple","audius","ccmixter","commons","archive"];
var HOT_SEARCHES = ["周杰伦","林俊杰","邓紫棋","Taylor Swift","lofi","陈奕迅"];
/* 内置 NOIR 精选曲库：随项目一起部署的原创纯音乐与封面，
   即开即播，不依赖任何第三方接口。 */
var BUILT_IN=[
  {id:"noir:midnight-velvet",title:"午夜丝绒",artist:"NOIR LUXE ORIGINALS",album:"NOIR 精选",
    artwork:"assets/covers/midnight-velvet.jpg",durationSec:238,
    playUrl:"assets/audio/midnight-velvet.m4a",source:"noir",kind:"full",
    altPlayUrl:null,altSource:null,license:"NOIR LUXE 原创音乐",licenseUrl:null},
  {id:"noir:obsidian-waltz",title:"黑曜华尔兹",artist:"NOIR LUXE ORIGINALS",album:"NOIR 精选",
    artwork:"assets/covers/obsidian-waltz.jpg",durationSec:151,
    playUrl:"assets/audio/obsidian-waltz.m4a",source:"noir",kind:"full",
    altPlayUrl:null,altSource:null,license:"NOIR LUXE 原创音乐",licenseUrl:null},
  {id:"noir:moonlit-room",title:"月光房间",artist:"NOIR LUXE ORIGINALS",album:"NOIR 精选",
    artwork:"assets/covers/silk-and-smoke.jpg",durationSec:38,
    playUrl:"assets/audio/moonlit-room.m4a",source:"noir",kind:"full",
    altPlayUrl:null,altSource:null,license:"NOIR LUXE 原创音乐",licenseUrl:null},
  {id:"noir:rainy-trumpet",title:"雨夜小号",artist:"NOIR LUXE ORIGINALS",album:"NOIR 精选",
    artwork:"assets/covers/neon-rain.jpg",durationSec:243,
    playUrl:"assets/audio/rainy-trumpet.m4a",source:"noir",kind:"full",
    altPlayUrl:null,altSource:null,license:"NOIR LUXE 原创音乐",licenseUrl:null}
];
var MODES = {loop:"列表循环", one:"单曲循环", shuffle:"随机播放"};
var LS_KEY = "yinle-static-v1";

var store = loadStore();
function defaultStore(){
  return { favorites:[], playlists:[], recent:[],
    settings:{volume:0.8, muted:false, mode:"loop"},
    sources:{apple:true, audius:true, ccmixter:false, commons:true, archive:true} };
}
function loadStore(){
  try{
    var raw = localStorage.getItem(LS_KEY);
    if(!raw) return defaultStore();
    var d = JSON.parse(raw), base = defaultStore();
    if(Array.isArray(d.favorites)) base.favorites = d.favorites;
    if(Array.isArray(d.playlists)) base.playlists = d.playlists;
    if(Array.isArray(d.recent)) base.recent = d.recent;
    if(d.settings) Object.assign(base.settings, d.settings);
    if(d.sources) Object.assign(base.sources, d.sources);
    return base;
  }catch(e){ return defaultStore(); }
}
function saveStore(){
  try{ localStorage.setItem(LS_KEY, JSON.stringify(store)); }
  catch(e){ toast("浏览器存储空间不足，收藏/歌单可能没保存上"); }
}

var state = {
  tab:"home", libTab:"favorites", openPlaylistId:null,
  queue:[], queueLabel:"", queueIndex:-1, current:null,
  playing:false, searchQuery:"", searchResults:[], searchStatus:[],
  searchOffset:0, searching:false, searched:false,
  lyrics:{synced:false, lines:[], loading:false, forId:null},
  localTracks:[], addTarget:null, scrollPos:{}, errorStreak:0
};
var audio = document.getElementById("audio");
var localUrls = {}; /* trackId -> object URL (this session) */

function esc(s){
  return String(s==null?"":s).replace(/[&<>"']/g,function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
  });
}
function fmt(sec){
  if(!isFinite(sec)||sec<0) sec=0;
  var m=Math.floor(sec/60), s=Math.floor(sec%60);
  return m+":"+String(s).padStart(2,"0");
}
var toastTimer=null;
function toast(msg){
  var el=document.getElementById("toast");
  el.textContent=msg; el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){ el.classList.remove("show"); },2600);
}
/* ---------------- local files (IndexedDB) ---------------- */
function openLocalDb(){
  return new Promise(function(resolve,reject){
    var req = indexedDB.open("yinle-static-local",1);
    req.onupgradeneeded = function(){ req.result.createObjectStore("files",{keyPath:"id"}); };
    req.onsuccess = function(){ resolve(req.result); };
    req.onerror = function(){ reject(req.error); };
  });
}
function idbAll(){
  return openLocalDb().then(function(db){
    return new Promise(function(resolve,reject){
      var req = db.transaction("files","readonly").objectStore("files").getAll();
      req.onsuccess=function(){ resolve(req.result||[]); };
      req.onerror=function(){ reject(req.error); };
    });
  });
}
function idbPut(rec){
  return openLocalDb().then(function(db){
    return new Promise(function(resolve,reject){
      var tx=db.transaction("files","readwrite");
      tx.objectStore("files").put(rec);
      tx.oncomplete=function(){ resolve(); };
      tx.onerror=function(){ reject(tx.error); };
    });
  });
}
function idbDelete(id){
  return openLocalDb().then(function(db){
    return new Promise(function(resolve,reject){
      var tx=db.transaction("files","readwrite");
      tx.objectStore("files").delete(id);
      tx.oncomplete=function(){ resolve(); };
      tx.onerror=function(){ reject(tx.error); };
    });
  });
}
function localTrackFromRecord(rec){
  return { id:"local:"+rec.id, title:rec.title, artist:"本地文件", album:"本地音乐",
    artwork:null, durationSec:rec.durationSec||0, playUrl:"", source:"local",
    kind:"full", altPlayUrl:null, altSource:null, license:null, licenseUrl:null };
}
function refreshLocalTracks(){
  return idbAll().then(function(recs){
    recs.sort(function(a,b){ return (a.addedAt||0)-(b.addedAt||0); });
    state.localTracks = recs.map(localTrackFromRecord);
    recs.forEach(function(rec){
      var tid="local:"+rec.id;
      if(!localUrls[tid] && rec.blob) localUrls[tid]=URL.createObjectURL(rec.blob);
    });
  }).catch(function(){ state.localTracks=[]; });
}
function probeDuration(file){
  return new Promise(function(resolve){
    var url=URL.createObjectURL(file), a=new Audio();
    a.preload="metadata";
    a.onloadedmetadata=function(){ var d=a.duration; URL.revokeObjectURL(url); resolve(isFinite(d)?Math.round(d):0); };
    a.onerror=function(){ URL.revokeObjectURL(url); resolve(0); };
    a.src=url;
  });
}
function importFiles(files){
  var list=Array.prototype.slice.call(files||[]).filter(function(f){
    return (f.type&&f.type.indexOf("audio/")===0)||/\.(mp3|m4a|aac|ogg|oga|wav|flac)$/i.test(f.name);
  });
  if(!list.length){ toast("没有可导入的音频文件"); return; }
  toast("正在导入 "+list.length+" 个文件…");
  var chain=Promise.resolve(), count=0;
  list.forEach(function(file){
    chain=chain.then(function(){ return probeDuration(file); }).then(function(dur){
      var id=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
      return idbPut({id:id, title:file.name.replace(/\.[^.]+$/,""), durationSec:dur,
        blob:file, addedAt:Date.now()}).then(function(){ count++; });
    }).catch(function(){});
  });
  chain.then(function(){ return refreshLocalTracks(); }).then(function(){
    renderAll();
    toast(count?("已导入 "+count+" 首本地音乐"):"导入失败，浏览器可能不支持保存本地文件");
    if(count) switchLib("local");
  });
}

/* ---------------- search sources (browser-direct) ---------------- */
function fetchJson(url, ms){
  var ctrl = ("AbortController" in window) ? new AbortController() : null;
  var timer = ctrl ? setTimeout(function(){ ctrl.abort(); }, ms) : null;
  return fetch(url, ctrl?{signal:ctrl.signal}:undefined).then(function(res){
    if(timer) clearTimeout(timer);
    if(!res.ok) throw new Error("HTTP "+res.status);
    return res.json();
  }, function(err){ if(timer) clearTimeout(timer); throw err; });
}
function srcResult(source,status,tracks,unplayable,total){
  return {source:source,status:status,tracks:tracks||[],unplayable:unplayable||0,total:total||0};
}
function failStatus(err){ return (err&&err.name==="AbortError")?"timeout":"error"; }

function searchApple(q,want){
  var p=new URLSearchParams({term:q,media:"music",entity:"song",country:"TW",
    limit:String(Math.min(want+10,200))});
  return fetchJson("https://itunes.apple.com/search?"+p,9000).then(function(data){
    var tracks=[],unplayable=0;
    (data.results||[]).forEach(function(hit){
      if(!hit.trackId||!hit.trackName) return;
      if(!hit.previewUrl){ unplayable++; return; }
      tracks.push({id:"apple:"+hit.trackId,title:hit.trackName,artist:hit.artistName||"",
        album:hit.collectionName||"",
        artwork:hit.artworkUrl100?hit.artworkUrl100.replace("100x100","300x300"):null,
        durationSec:Math.round((hit.trackTimeMillis||30000)/1000),
        playUrl:hit.previewUrl,source:"apple",kind:"preview",
        altPlayUrl:null,altSource:null,license:null,licenseUrl:null});
    });
    return srcResult("apple","ok",tracks,unplayable,tracks.length);
  }).catch(function(e){ return srcResult("apple",failStatus(e)); });
}
function searchAudius(q,want){
  var p=new URLSearchParams({query:q,app_name:"yinle-static",limit:String(Math.min(want+10,100))});
  return fetchJson("https://discoveryprovider.audius.co/v1/tracks/search?"+p,9000).then(function(data){
    var tracks=[],unplayable=0;
    (data.data||[]).forEach(function(hit){
      if(!hit.id||!hit.title) return;
      if(hit.is_streamable===false){ unplayable++; return; }
      tracks.push({id:"audius:"+hit.id,title:hit.title,artist:(hit.user&&hit.user.name)||"",
        album:hit.genre||"",
        artwork:hit.artwork?(hit.artwork["480x480"]||hit.artwork["150x150"]||null):null,
        durationSec:Math.round(hit.duration||0),
        playUrl:"https://discoveryprovider.audius.co/v1/tracks/"+hit.id+"/stream?app_name=yinle-static",
        source:"audius",kind:"full",altPlayUrl:null,altSource:null,license:null,licenseUrl:null});
    });
    return srcResult("audius","ok",tracks,unplayable,tracks.length);
  }).catch(function(e){ return srcResult("audius",failStatus(e)); });
}
function parseClock(text){
  if(!text) return 0;
  var parts=String(text).split(":").map(Number);
  if(parts.some(function(n){return !isFinite(n);})) return 0;
  return parts.reduce(function(acc,n){return acc*60+n;},0);
}
function searchCcMixter(q,want){
  var p=new URLSearchParams({f:"json",limit:String(Math.min(want+10,50)),search:q});
  /* ccMixter 的公开 Query API 不返回跨域许可头，浏览器可能直接拦截；
     保留尝试并如实报告状态，默认关闭。 */
  return fetchJson("https://ccmixter.org/api/query?"+p,15000).then(function(hits){
    if(!Array.isArray(hits)) return srcResult("ccmixter","error");
    var tracks=[],unplayable=0;
    hits.forEach(function(hit){
      if(!hit.upload_id||!hit.upload_name) return;
      var file=(hit.files||[]).filter(function(f){
        return f.download_url&&((f.file_format_info&&f.file_format_info.mime_type==="audio/mpeg")||
          (f.file_name&&/\.mp3$/i.test(f.file_name)));
      })[0];
      if(!file||!hit.license_name){ unplayable++; return; }
      var feat=hit.upload_extra&&hit.upload_extra.featuring?String(hit.upload_extra.featuring).trim():"";
      tracks.push({id:"ccmixter:"+hit.upload_id,title:hit.upload_name,
        artist:[hit.user_real_name||hit.user_name||"",feat?"ft. "+feat:""].filter(Boolean).join(" "),
        album:"ccMixter",artwork:null,
        durationSec:parseClock(file.file_format_info&&file.file_format_info.ps),
        playUrl:file.download_url,source:"ccmixter",kind:"full",
        altPlayUrl:null,altSource:null,
        license:String(hit.license_name).replace(/\s+/g," ").trim(),
        licenseUrl:hit.license_url||null});
    });
    return srcResult("ccmixter","ok",tracks,unplayable,tracks.length);
  }).catch(function(e){ return srcResult("ccmixter",failStatus(e)); });
}
function stripHtml(html){
  /* Textual tag strip + entity decode via textarea: external metadata is
     never parsed as live HTML, so no markup can execute or load. */
  var text=String(html||"").replace(/<[^>]*>/g," ");
  var ta=document.createElement("textarea");
  ta.innerHTML=text;
  return ta.value.replace(/\s+/g," ").trim();
}
function searchCommons(q,want){
  var p=new URLSearchParams({action:"query",generator:"search",
    gsrsearch:"filetype:audio "+q,gsrnamespace:"6",
    gsrlimit:String(Math.min(want+10,50)),prop:"imageinfo",
    iiprop:"url|mime|extmetadata",format:"json",origin:"*"});
  return fetchJson("https://commons.wikimedia.org/w/api.php?"+p,10000).then(function(data){
    var pages=Object.values((data.query&&data.query.pages)||{})
      .sort(function(a,b){return (a.index||0)-(b.index||0);});
    var tracks=[],unplayable=0;
    pages.forEach(function(page){
      var info=page.imageinfo&&page.imageinfo[0];
      if(!page.pageid||!page.title||!info||!info.url) return;
      var mime=info.mime||"";
      var playable=(mime.indexOf("audio/")===0||mime==="application/ogg")&&
        /\.(mp3|ogg|oga|wav)$/i.test(info.url.split("?")[0]);
      var license=info.extmetadata&&info.extmetadata.LicenseShortName&&
        info.extmetadata.LicenseShortName.value?String(info.extmetadata.LicenseShortName.value).trim():"";
      if(!playable||!license){ unplayable++; return; }
      var artist=stripHtml(info.extmetadata&&info.extmetadata.Artist&&info.extmetadata.Artist.value);
      tracks.push({id:"commons:"+page.pageid,
        title:page.title.replace(/^File:/,"").replace(/\.(mp3|ogg|oga|wav|flac)$/i,""),
        artist:artist.slice(0,200),album:"Wikimedia Commons",artwork:null,durationSec:0,
        playUrl:info.url.split("?")[0],source:"commons",kind:"full",
        altPlayUrl:null,altSource:null,license:license,
        licenseUrl:(info.extmetadata&&info.extmetadata.LicenseUrl&&info.extmetadata.LicenseUrl.value)||
          info.descriptionurl||null});
    });
    return srcResult("commons","ok",tracks,unplayable,tracks.length);
  }).catch(function(e){ return srcResult("commons",failStatus(e)); });
}
var CC_RE=/^https?:\/\/creativecommons\.org\/(licenses|publicdomain)\//i;
function archiveLicenseName(url){
  var m=String(url).match(/creativecommons\.org\/(licenses|publicdomain)\/([^/]+)\/([^/]+)/i);
  if(!m) return "Creative Commons";
  if(m[1].toLowerCase()==="publicdomain")
    return m[2].toLowerCase()==="zero"?("CC0 "+m[3]):"Public Domain";
  return "CC "+m[2].toUpperCase()+" "+m[3];
}
function searchArchive(q,want){
  var safe=q.replace(/["()[\]{}^~*?:\\]/g," ").trim();
  var p=new URLSearchParams({q:"mediatype:audio AND licenseurl:*creativecommons* AND ("+safe+")",
    rows:String(Math.min(want+8,40)),output:"json"});
  ["identifier","title","creator","licenseurl"].forEach(function(f){ p.append("fl[]",f); });
  return fetchJson("https://archive.org/advancedsearch.php?"+p,10000).then(function(data){
    if(data.error||!data.response) return srcResult("archive","error");
    var docsAll=data.response.docs||[];
    var docs=docsAll.filter(function(d){ return d.identifier&&d.licenseurl&&CC_RE.test(d.licenseurl); });
    var unplayable=docsAll.length-docs.length;
    return Promise.all(docs.map(function(doc){
      return fetchJson("https://archive.org/metadata/"+encodeURIComponent(doc.identifier),7000)
        .then(function(meta){
          var licenseUrl=(meta.metadata&&meta.metadata.licenseurl)||doc.licenseurl||"";
          if(!CC_RE.test(licenseUrl)) return null; /* 在条目本身复核许可 */
          var mp3s=(meta.files||[]).filter(function(f){ return f.name&&/\.mp3$/i.test(f.name); });
          var file=mp3s.filter(function(f){return /vbr/i.test(f.format||"");})[0]||
            mp3s.filter(function(f){return !/_64kb/i.test(f.name);})[0]||mp3s[0];
          if(!file) return null;
          var dur=0;
          if(file.length) dur=String(file.length).indexOf(":")>=0?parseClock(file.length):
            (isFinite(Number(file.length))?Math.round(Number(file.length)):0);
          return {id:"archive:"+doc.identifier,title:doc.title||doc.identifier,
            artist:Array.isArray(doc.creator)?doc.creator.join(", "):(doc.creator||""),
            album:"Internet Archive",
            artwork:"https://archive.org/services/img/"+encodeURIComponent(doc.identifier),
            durationSec:dur,
            playUrl:"https://archive.org/download/"+encodeURIComponent(doc.identifier)+"/"+
              encodeURIComponent(file.name),
            source:"archive",kind:"full",altPlayUrl:null,altSource:null,
            license:archiveLicenseName(licenseUrl),licenseUrl:licenseUrl};
        }).catch(function(){ return null; });
    })).then(function(resolved){
      var tracks=resolved.filter(Boolean);
      return srcResult("archive","ok",tracks,unplayable+(resolved.length-tracks.length),tracks.length);
    });
  }).catch(function(e){ return srcResult("archive",failStatus(e)); });
}
var SEARCHERS={apple:searchApple,audius:searchAudius,ccmixter:searchCcMixter,
  commons:searchCommons,archive:searchArchive};

function normalize(t){
  return String(t||"").toLowerCase().replace(/[\s\-_·・.,，。!！?？'"“”‘’()（）[\]]/g,"").trim();
}
function dedupeKey(t){ return normalize(t.title)+"|"+normalize(t.artist); }
function relevance(t,q){
  var title=normalize(t.title),artist=normalize(t.artist),album=normalize(t.album),
      whole=normalize(q),score=t.kind==="full"?5:0;
  if(whole&&title===whole)score+=100;
  else if(whole&&title.indexOf(whole)===0)score+=60;
  else if(whole&&title.indexOf(whole)>=0)score+=45;
  if(whole&&artist===whole)score+=50;
  q.split(/\s+/).map(normalize).filter(Boolean).forEach(function(tok){
    if(title.indexOf(tok)>=0)score+=25;
    if(artist.indexOf(tok)>=0)score+=20;
    if(album.indexOf(tok)>=0)score+=5;
  });
  return score;
}
function runSearch(query,offset){
  var enabled=SEARCH_SOURCES.filter(function(s){ return store.sources[s]; });
  if(!enabled.length){ toast("至少勾选一个音源"); return; }
  state.searching=true; state.searched=true;
  state.searchQuery=query; state.searchOffset=offset;
  renderSearch();
  var want=offset+15;
  Promise.all(SEARCH_SOURCES.map(function(s){
    return enabled.indexOf(s)>=0?SEARCHERS[s](query,want):
      Promise.resolve(srcResult(s,"skipped"));
  })).then(function(results){
    if(state.searchQuery!==query) return; /* 已被新搜索取代 */
    var page=[];
    results.forEach(function(r){ page=page.concat(r.tracks.slice(offset,want)); });
    var byKey={};
    page.forEach(function(track){
      var key=dedupeKey(track),existing=byKey[key];
      if(!existing) byKey[key]=track;
      else if(existing.kind==="preview"&&track.kind==="full"){
        track.altPlayUrl=existing.playUrl; track.altSource=existing.source; byKey[key]=track;
      }else if(!existing.altPlayUrl){
        existing.altPlayUrl=track.playUrl; existing.altSource=track.source;
      }
    });
    var seen={},deduped=[];
    page.forEach(function(track){
      var key=dedupeKey(track);
      if(seen[key]) return; seen[key]=true; deduped.push(byKey[key]);
    });
    deduped=deduped.map(function(t,i){return{t:t,i:i,s:relevance(t,query)};})
      .sort(function(a,b){return b.s-a.s||a.i-b.i;})
      .map(function(e){return e.t;});
    state.searchResults = offset===0?deduped:state.searchResults.concat(deduped);
    state.searchStatus = results.map(function(r){
      return {source:r.source,status:r.status,
        count:Math.max(0,Math.min(r.tracks.length,want)-offset),
        unplayable:r.unplayable,hasMore:r.total>want};
    });
    state.searching=false;
    renderSearch();
  });
}
/* ---------------- library ops ---------------- */
function isFav(id){ return store.favorites.some(function(t){return t.id===id;}); }
function snapshot(t){
  return {id:t.id,title:t.title,artist:t.artist,album:t.album,artwork:t.artwork,
    durationSec:t.durationSec,playUrl:t.source==="local"?"":t.playUrl,source:t.source,
    kind:t.kind,altPlayUrl:t.altPlayUrl||null,altSource:t.altSource||null,
    license:t.license||null,licenseUrl:t.licenseUrl||null};
}
function toggleFav(track){
  if(isFav(track.id)){
    store.favorites=store.favorites.filter(function(t){return t.id!==track.id;});
    toast("已取消收藏");
  }else{
    store.favorites.unshift(snapshot(track));
    toast("已收藏");
  }
  saveStore(); renderAll(); syncPlayerFav();
}
function createPlaylist(name,track){
  var pl={id:"pl"+Date.now().toString(36)+Math.random().toString(36).slice(2,6),
    name:name,tracks:track?[snapshot(track)]:[]};
  store.playlists.push(pl); saveStore(); renderAll();
  return pl;
}
function addToPlaylist(pl,track){
  if(pl.tracks.some(function(t){return t.id===track.id;})){
    toast("已在歌单「"+pl.name+"」中"); return false;
  }
  pl.tracks.push(snapshot(track)); saveStore(); renderAll();
  toast("已加入「"+pl.name+"」"); return true;
}
function recordPlay(track){
  store.recent=[snapshot(track)].concat(
    store.recent.filter(function(t){return t.id!==track.id;})).slice(0,50);
  saveStore();
}
function findPlaylist(id){
  return store.playlists.filter(function(p){return p.id===id;})[0]||null;
}

/* ---------------- modal ---------------- */
var modalCb=null;
function showModal(opts){
  document.getElementById("modal-title").textContent=opts.title;
  document.getElementById("modal-text").textContent=opts.text||"";
  var input=document.getElementById("modal-input");
  input.classList.toggle("hidden",!opts.input);
  input.value=opts.value||"";
  input.placeholder=opts.placeholder||"";
  var ok=document.getElementById("modal-ok");
  ok.textContent=opts.okText||"确定";
  ok.className="btn "+(opts.danger?"danger":"primary");
  if(opts.danger) ok.style.background="var(--danger)",ok.style.color="#fff",ok.style.borderColor="transparent";
  else ok.style.background="",ok.style.color="",ok.style.borderColor="";
  modalCb=opts.onOk;
  document.getElementById("modal").classList.add("open");
  if(opts.input) setTimeout(function(){ input.focus(); input.select(); },60);
}
function closeModal(){ document.getElementById("modal").classList.remove("open"); modalCb=null; }
document.getElementById("modal-cancel").addEventListener("click",closeModal);
document.querySelector("#modal .mask").addEventListener("click",closeModal);
document.getElementById("modal-ok").addEventListener("click",function(){
  var cb=modalCb, val=document.getElementById("modal-input").value.trim();
  closeModal(); if(cb) cb(val);
});
document.getElementById("modal-input").addEventListener("keydown",function(e){
  if(e.key==="Enter") document.getElementById("modal-ok").click();
});

/* ---------------- track row rendering ---------------- */
function artHtml(track,cls){
  if(track.artwork)
    return '<img class="'+(cls||"art")+'" src="'+esc(track.artwork)+'" alt="" loading="lazy" '+
      'onerror="this.outerHTML=window.__artPh()">';
  return '<span class="art-ph">'+icon("music",24)+'</span>';
}
window.__artPh=function(){ return '<span class="art-ph">'+icon("music",24)+'</span>'; };
function badgesHtml(track){
  var meta=SOURCE_META[track.source]||SOURCE_META.local;
  var h='<span class="badge" style="--c:'+meta.color+'">'+esc(meta.name)+'</span>';
  h+='<span class="badge kind">'+(track.kind==="preview"?"30秒试听":"完整版")+'</span>';
  if(track.license) h+='<span class="badge lic">'+esc(track.license)+'</span>';
  return h;
}
function trackRow(track,ctx){
  ctx=ctx||{};
  var playing=state.current&&state.current.id===track.id;
  var row=document.createElement("div");
  row.className="track"+(playing?" playing":"");
  row.setAttribute("role","button"); row.tabIndex=0;
  row.setAttribute("aria-label","播放 "+track.title);
  var sub=[track.artist,track.album].filter(Boolean).join(" · ");
  row.innerHTML=artHtml(track)+
    '<span class="meta"><span class="t">'+esc(track.title)+'</span>'+
    '<span class="a" style="display:block">'+esc(sub||"—")+'</span>'+
    '<span class="badges">'+badgesHtml(track)+'</span></span>'+
    '<span class="eq"><i></i><i></i><i></i></span>'+
    (track.durationSec?'<span class="dur">'+fmt(track.durationSec)+'</span>':"")+
    '<button class="icon-btn fav-btn'+(isFav(track.id)?" faved":"")+'" aria-label="收藏">'+icon("heart")+'</button>'+
    (ctx.remove?'<button class="icon-btn remove-btn" aria-label="移除">'+icon("trash")+'</button>'
      :'<button class="icon-btn add-btn" aria-label="加入歌单">'+icon("plus")+'</button>');
  function play(){ ctx.onPlay?ctx.onPlay():playFromList([track],0,track.title); }
  row.addEventListener("click",function(e){
    if(e.target.closest("button")) return;
    if(playing){ openPlayer(); } else play();
  });
  row.addEventListener("keydown",function(e){
    if(e.key==="Enter"&&e.target===row) play();
  });
  row.querySelector(".fav-btn").addEventListener("click",function(){ toggleFav(track); });
  var addBtn=row.querySelector(".add-btn");
  if(addBtn) addBtn.addEventListener("click",function(){ openAddSheet(track); });
  var rmBtn=row.querySelector(".remove-btn");
  if(rmBtn) rmBtn.addEventListener("click",function(){ ctx.remove(); });
  return row;
}
function renderTrackList(el,tracks,ctx){
  el.innerHTML="";
  tracks.forEach(function(track,i){
    el.appendChild(trackRow(track,Object.assign({},ctx,{
      onPlay:function(){ playFromList(tracks,i,ctx&&ctx.label||"列表"); }
    })));
  });
}
function emptyHtml(title,hint,btnText,btnId){
  return '<div class="empty"><div class="big">'+esc(title)+'</div><div>'+esc(hint)+'</div>'+
    (btnText?'<button class="btn primary" id="'+btnId+'">'+esc(btnText)+'</button>':"")+'</div>';
}

/* ---------------- navigation ---------------- */
var TABS=[{id:"home",label:"首页",icon:"home"},{id:"search",label:"搜索",icon:"search"},
  {id:"library",label:"歌单",icon:"list"}];
function renderNav(){
  var tb=document.getElementById("tabbar");
  tb.innerHTML=TABS.map(function(t){
    return '<button data-tab="'+t.id+'" class="'+(state.tab===t.id?"on":"")+'">'+
      icon(t.icon,23)+"<span>"+t.label+"</span></button>";
  }).join("");
  tb.querySelectorAll("button").forEach(function(b){
    b.addEventListener("click",function(){ switchTab(b.getAttribute("data-tab")); });
  });
  var sn=document.getElementById("side-nav");
  sn.innerHTML=TABS.map(function(t){
    return '<button data-tab="'+t.id+'" class="'+(state.tab===t.id?"on":"")+'">'+
      icon(t.icon)+"<span>"+t.label+"</span></button>";
  }).join("");
  sn.querySelectorAll("button").forEach(function(b){
    b.addEventListener("click",function(){ switchTab(b.getAttribute("data-tab")); });
  });
  var sp=document.getElementById("side-playlists");
  sp.innerHTML=store.playlists.length?store.playlists.map(function(p){
    return '<button class="side-pl" data-pl="'+esc(p.id)+'">'+esc(p.name)+
      ' <span style="color:var(--muted);font-size:12px">'+p.tracks.length+" 首</span></button>";
  }).join(""):'<p class="note" style="margin:0 8px;font-size:12.5px">还没有歌单</p>';
  sp.querySelectorAll("[data-pl]").forEach(function(b){
    b.addEventListener("click",function(){
      state.openPlaylistId=b.getAttribute("data-pl");
      state.libTab="playlists"; switchTab("library"); renderLibrary();
    });
  });
}
function switchTab(tab){
  state.scrollPos[state.tab]=window.scrollY;
  state.tab=tab;
  TABS.forEach(function(t){
    document.getElementById("view-"+t.id).classList.toggle("active",t.id===tab);
  });
  renderNav();
  window.scrollTo(0,state.scrollPos[tab]||0);
  if(tab==="search") setTimeout(function(){
    if(!state.searched) document.getElementById("search-input").focus({preventScroll:true});
  },60);
}
function switchLib(lib){
  state.libTab=lib; state.openPlaylistId=null;
  if(state.tab!=="library") switchTab("library");
  renderLibrary();
}

/* ---------------- home ---------------- */
function officialLinks(keyword){
  var k=encodeURIComponent(keyword||"");
  return [
    {label:"QQ音乐搜索",url:"https://y.qq.com/n/ryqq_v2/search?w="+k},
    {label:"网易云搜索",url:"https://music.163.com/#/search/m/?s="+k+"&type=1"},
    {label:"酷我搜索",url:"https://kuwo.cn/search/list?key="+k},
    {label:"JOOX 官网",url:"https://www.joox.com/"}
  ];
}
function renderFeatured(){
  var el=document.getElementById("home-featured");
  el.innerHTML="";
  BUILT_IN.forEach(function(track,i){
    var c=document.createElement("div");
    c.className="fc"; c.setAttribute("role","button"); c.tabIndex=0;
    c.setAttribute("aria-label","播放 "+track.title);
    c.innerHTML='<img src="'+esc(track.artwork)+'" alt="'+esc(track.title)+'" loading="lazy">'+
      '<div class="fc-veil"></div>'+
      '<div class="fc-play"><i>'+icon("play",26)+'</i></div>'+
      '<div class="fc-meta"><div class="t">'+esc(track.title)+'</div>'+
      '<div class="a">'+esc(track.artist)+" · "+fmt(track.durationSec)+'</div></div>';
    c.addEventListener("click",function(){ playFromList(BUILT_IN,i,"NOIR 精选"); });
    c.addEventListener("keydown",function(e){
      if(e.key==="Enter") playFromList(BUILT_IN,i,"NOIR 精选");
    });
    el.appendChild(c);
  });
}
function renderHome(){
  renderFeatured();
  document.getElementById("hot-chips").innerHTML=HOT_SEARCHES.map(function(k){
    return '<button class="chip" data-hot="'+esc(k)+'">'+esc(k)+"</button>";
  }).join("");
  document.querySelectorAll("[data-hot]").forEach(function(b){
    b.addEventListener("click",function(){ doSearch(b.getAttribute("data-hot")); });
  });
  document.getElementById("quick-fav-d").textContent=
    store.favorites.length?store.favorites.length+" 首收藏，点击播放":"还没有收藏";
  document.getElementById("quick-recent-d").textContent=
    store.recent.length?"最近听了《"+store.recent[0].title+"》":"还没有播放记录";
  document.getElementById("quick-playlists-d").textContent=
    store.playlists.length?store.playlists.length+" 个歌单":"还没有歌单";
  document.getElementById("quick-local-d").textContent=
    state.localTracks.length?state.localTracks.length+" 首本地音乐":"导入自己的音频完整播放";
  var wrap=document.getElementById("home-recent-wrap");
  if(store.recent.length){
    wrap.classList.remove("hidden");
    renderTrackList(document.getElementById("home-recent"),store.recent.slice(0,6),{label:"最近播放"});
  }else wrap.classList.add("hidden");
  document.getElementById("home-official").innerHTML=officialLinks("").map(function(l){
    return '<a href="'+esc(l.url)+'" target="_blank" rel="noopener noreferrer">'+
      esc(l.label)+" "+icon("ext",14)+"</a>";
  }).join("");
}

/* ---------------- search view ---------------- */
function renderSrcToggles(){
  var el=document.getElementById("src-toggles");
  el.innerHTML=SEARCH_SOURCES.map(function(s){
    var meta=SOURCE_META[s],on=store.sources[s];
    var extra=s==="apple"?" · 30秒试听":(s==="ccmixter"?" · 不稳定":" · 完整版");
    return '<label class="src-toggle'+(on?" on":"")+'" style="--c:'+meta.color+'">'+
      '<input type="checkbox" data-src="'+s+'" aria-label="'+esc(meta.name)+' 音源" '+(on?"checked":"")+'>'+
      '<span class="dot"></span>'+esc(meta.name)+extra+"</label>";
  }).join("");
  el.querySelectorAll("input").forEach(function(input){
    input.addEventListener("change",function(){
      store.sources[input.getAttribute("data-src")]=input.checked;
      saveStore(); renderSrcToggles();
      if(state.searchQuery) runSearch(state.searchQuery,0);
    });
  });
}
function statusText(){
  if(!state.searchStatus.length) return "";
  return state.searchStatus.filter(function(s){return s.status!=="skipped";}).map(function(s){
    var name=SOURCE_META[s.source].name;
    if(s.status==="ok") return name+" "+s.count+" 首"+(s.unplayable?"（"+s.unplayable+" 首不可播已略过）":"");
    if(s.status==="timeout") return '<span class="err">'+name+" 连接超时</span>";
    return '<span class="err">'+name+" 连接失败</span>";
  }).join(" · ");
}
function renderSearch(){
  renderSrcToggles();
  var body=document.getElementById("search-body");
  var status=document.getElementById("search-status");
  var more=document.getElementById("load-more");
  document.getElementById("search-btn").textContent=state.searching?"搜索中…":"搜索";
  if(state.searching&&!state.searchResults.length){
    status.textContent="正在从多个音源搜索「"+state.searchQuery+"」…";
    body.innerHTML='<div class="spinner" aria-label="搜索中"></div>';
    more.classList.add("hidden"); return;
  }
  if(!state.searched){
    status.textContent="";
    body.innerHTML=emptyHtml("还没有搜索结果","在上方输入歌名或歌手，或点一个热门搜索试试","","")+
      '<div class="chips" style="justify-content:center">'+HOT_SEARCHES.map(function(k){
        return '<button class="chip" data-hot2="'+esc(k)+'">'+esc(k)+"</button>";
      }).join("")+"</div>";
    body.querySelectorAll("[data-hot2]").forEach(function(b){
      b.addEventListener("click",function(){ doSearch(b.getAttribute("data-hot2")); });
    });
    more.classList.add("hidden"); return;
  }
  status.innerHTML="「"+esc(state.searchQuery)+"」共 "+state.searchResults.length+" 首 · "+statusText();
  if(!state.searchResults.length){
    body.innerHTML=emptyHtml("没找到可播放的结果",
      "换个关键词试试，或去官方平台搜全曲：","","")+
      '<div class="official" style="justify-content:center">'+officialLinks(state.searchQuery).map(function(l){
        return '<a href="'+esc(l.url)+'" target="_blank" rel="noopener noreferrer">'+esc(l.label)+" "+icon("ext",14)+"</a>";
      }).join("")+"</div>";
  }else{
    body.innerHTML='<div class="lib-actions">'+
      '<button class="btn small primary" id="search-play-all">'+icon("play",15)+" 播放全部</button>"+
      '<button class="btn small" id="search-shuffle">'+icon("shuffle",15)+" 随机播放</button></div>"+
      '<div class="tracks" id="search-tracks"></div>';
    renderTrackList(document.getElementById("search-tracks"),state.searchResults,
      {label:"搜索「"+state.searchQuery+"」"});
    document.getElementById("search-play-all").addEventListener("click",function(){
      playFromList(state.searchResults,0,"搜索「"+state.searchQuery+"」");
    });
    document.getElementById("search-shuffle").addEventListener("click",function(){
      shufflePlay(state.searchResults,"搜索「"+state.searchQuery+"」");
    });
  }
  var hasMore=state.searchStatus.some(function(s){return s.hasMore;});
  more.classList.toggle("hidden",!hasMore||state.searching);
  more.textContent=state.searching?"加载中…":"加载更多";
}
function doSearch(query){
  query=String(query||"").trim();
  if(!query) return;
  document.getElementById("search-input").value=query;
  document.getElementById("home-search-input").value=query;
  state.searchResults=[]; state.searchStatus=[];
  switchTab("search");
  runSearch(query,0);
}
/* ---------------- library view ---------------- */
function libActionsHtml(prefix,hasTracks){
  return '<div class="lib-actions">'+
    '<button class="btn small primary" id="'+prefix+'-play" '+(hasTracks?"":"disabled")+'>'+
      icon("play",15)+" 播放全部</button>"+
    '<button class="btn small" id="'+prefix+'-shuffle" '+(hasTracks?"":"disabled")+'>'+
      icon("shuffle",15)+" 随机播放</button></div>";
}
function bindLibActions(prefix,tracks,label){
  var p=document.getElementById(prefix+"-play"),s=document.getElementById(prefix+"-shuffle");
  if(p) p.addEventListener("click",function(){ playFromList(tracks,0,label); });
  if(s) s.addEventListener("click",function(){ shufflePlay(tracks,label); });
}
function renderLibrary(){
  document.querySelectorAll("#lib-seg button").forEach(function(b){
    b.classList.toggle("on",b.getAttribute("data-lib")===state.libTab);
  });
  var body=document.getElementById("lib-body");
  if(state.libTab==="playlists"&&state.openPlaylistId){
    renderPlaylistDetail(body); return;
  }
  if(state.libTab==="favorites"){
    if(!store.favorites.length){
      body.innerHTML=emptyHtml("还没有收藏","在歌曲右侧点爱心，就会收藏到这里","去搜索","lib-go-search");
    }else{
      body.innerHTML=libActionsHtml("fav",true)+
        '<div class="tracks" id="fav-tracks"></div>'+
        '<div style="text-align:center;margin-top:18px"><button class="btn small danger" id="fav-clear">清空收藏</button></div>';
      renderTrackList(document.getElementById("fav-tracks"),store.favorites,{label:"我的收藏"});
      bindLibActions("fav",store.favorites,"我的收藏");
      document.getElementById("fav-clear").addEventListener("click",function(){
        showModal({title:"清空全部收藏？",text:"此操作不可恢复。",okText:"清空",danger:true,
          onOk:function(){ store.favorites=[]; saveStore(); renderAll(); toast("收藏已清空"); }});
      });
    }
  }else if(state.libTab==="playlists"){
    body.innerHTML='<form class="create-row" id="create-pl-form">'+
      '<input id="create-pl-input" type="text" placeholder="新歌单名称，如：睡前听的" maxlength="60" />'+
      '<button class="btn primary" type="submit">创建歌单</button></form>'+
      (store.playlists.length?'<div id="pl-list"></div>':
        emptyHtml("还没有歌单","给歌单起个名字，创建后把喜欢的歌加进来","",""));
    document.getElementById("create-pl-form").addEventListener("submit",function(e){
      e.preventDefault();
      var name=document.getElementById("create-pl-input").value.trim();
      if(!name){ toast("先给歌单起个名字"); return; }
      createPlaylist(name); toast("歌单「"+name+"」已创建");
    });
    var list=document.getElementById("pl-list");
    if(list){
      store.playlists.forEach(function(pl){
        var row=document.createElement("div");
        row.className="pl-row"; row.setAttribute("role","button"); row.tabIndex=0;
        row.innerHTML='<span class="art-ph">'+icon("list",24)+'</span>'+
          '<span class="meta"><span class="t">'+esc(pl.name)+'</span>'+
          '<span class="a" style="display:block">'+pl.tracks.length+" 首</span></span>"+
          '<button class="icon-btn rename-btn" aria-label="重命名">'+icon("pencil")+"</button>"+
          '<button class="icon-btn del-btn" aria-label="删除歌单">'+icon("trash")+"</button>";
        row.addEventListener("click",function(e){
          if(e.target.closest("button")) return;
          state.openPlaylistId=pl.id; renderLibrary(); window.scrollTo(0,0);
        });
        row.querySelector(".rename-btn").addEventListener("click",function(){
          showModal({title:"重命名歌单",input:true,value:pl.name,placeholder:"歌单名称",
            onOk:function(name){
              if(!name){ toast("名字不能为空"); return; }
              pl.name=name; saveStore(); renderAll(); toast("已重命名");
            }});
        });
        row.querySelector(".del-btn").addEventListener("click",function(){
          showModal({title:"删除歌单「"+pl.name+"」？",text:"里面的歌曲也会一起移除。",
            okText:"删除",danger:true,
            onOk:function(){
              store.playlists=store.playlists.filter(function(p){return p.id!==pl.id;});
              saveStore(); renderAll(); toast("歌单已删除");
            }});
        });
        list.appendChild(row);
      });
    }
  }else if(state.libTab==="recent"){
    if(!store.recent.length){
      body.innerHTML=emptyHtml("还没有播放记录","播放过的歌曲会出现在这里","去搜索","lib-go-search");
    }else{
      body.innerHTML=libActionsHtml("recent",true)+'<div class="tracks" id="recent-tracks"></div>';
      renderTrackList(document.getElementById("recent-tracks"),store.recent,{label:"最近播放"});
      bindLibActions("recent",store.recent,"最近播放");
    }
  }else if(state.libTab==="local"){
    body.innerHTML='<div class="card" style="margin-bottom:14px">'+
      '<p class="note" style="margin:0 0 12px">导入你自己设备上的音频文件，完整播放，也可以收藏和加入歌单。'+
      '本地文件只保存在这台设备的浏览器里，不会上传；换设备或清除浏览器数据后需要重新导入，'+
      '收藏/歌单里的本地歌曲也会暂时播不了。</p>'+
      '<button class="btn primary" id="import-btn">'+icon("upload",17)+" 导入本地音频</button></div>"+
      (state.localTracks.length?
        libActionsHtml("local",true)+'<div class="tracks" id="local-tracks"></div>':
        emptyHtml("还没有本地音乐","点上方按钮，选你设备上的音频文件","",""));
    document.getElementById("import-btn").addEventListener("click",function(){
      document.getElementById("file-input").click();
    });
    var lt=document.getElementById("local-tracks");
    if(lt){
      lt.innerHTML="";
      state.localTracks.forEach(function(track,i){
        lt.appendChild(trackRow(track,{
          onPlay:function(){ playFromList(state.localTracks,i,"本地音乐"); },
          remove:function(){
            showModal({title:"删除本地文件「"+track.title+"」？",
              text:"只删除浏览器里保存的这份，收藏/歌单里的记录会保留但暂时播不了。",
              okText:"删除",danger:true,
              onOk:function(){
                idbDelete(track.id.replace("local:","")).then(refreshLocalTracks)
                  .then(function(){ renderAll(); toast("本地文件已删除"); });
              }});
          }
        }));
      });
      bindLibActions("local",state.localTracks,"本地音乐");
    }
  }
  var go=document.getElementById("lib-go-search");
  if(go) go.addEventListener("click",function(){ switchTab("search"); });
}
function renderPlaylistDetail(body){
  var pl=findPlaylist(state.openPlaylistId);
  if(!pl){ state.openPlaylistId=null; renderLibrary(); return; }
  body.innerHTML='<div class="back-row">'+
    '<button class="icon-btn" id="pl-back" aria-label="返回歌单列表">'+icon("chevLeft",24)+"</button>"+
    "<h2>"+esc(pl.name)+"</h2>"+
    '<button class="icon-btn" id="pl-rename" aria-label="重命名">'+icon("pencil")+"</button></div>"+
    '<p class="sub" style="margin-bottom:12px">'+pl.tracks.length+" 首</p>"+
    (pl.tracks.length?
      libActionsHtml("pl",true)+'<div class="tracks" id="pl-tracks"></div>'+
      '<div style="text-align:center;margin-top:18px"><button class="btn small danger" id="pl-clear">清空歌单</button></div>':
      emptyHtml("这个歌单还是空的","去搜索结果里点 + 添加","去搜索","lib-go-search"));
  document.getElementById("pl-back").addEventListener("click",function(){
    state.openPlaylistId=null; renderLibrary();
  });
  document.getElementById("pl-rename").addEventListener("click",function(){
    showModal({title:"重命名歌单",input:true,value:pl.name,placeholder:"歌单名称",
      onOk:function(name){
        if(!name){ toast("名字不能为空"); return; }
        pl.name=name; saveStore(); renderAll(); toast("已重命名");
      }});
  });
  var go=document.getElementById("lib-go-search");
  if(go) go.addEventListener("click",function(){ switchTab("search"); });
  var list=document.getElementById("pl-tracks");
  if(list){
    list.innerHTML="";
    pl.tracks.forEach(function(track,i){
      list.appendChild(trackRow(track,{
        onPlay:function(){ playFromList(pl.tracks,i,"歌单「"+pl.name+"」"); },
        remove:function(){
          pl.tracks=pl.tracks.filter(function(t){return t.id!==track.id;});
          saveStore(); renderAll(); toast("已从歌单移除");
        }
      }));
    });
    bindLibActions("pl",pl.tracks,"歌单「"+pl.name+"」");
    document.getElementById("pl-clear").addEventListener("click",function(){
      showModal({title:"清空歌单「"+pl.name+"」里的所有歌曲？",text:"歌单本身会保留。",
        okText:"清空",danger:true,
        onOk:function(){ pl.tracks=[]; saveStore(); renderAll(); toast("歌单已清空"); }});
    });
  }
}

/* ---------------- add-to-playlist sheet ---------------- */
function openAddSheet(track){
  state.addTarget=track;
  document.getElementById("add-hint").textContent="《"+track.title+"》— "+(track.artist||"");
  var list=document.getElementById("add-list");
  if(!store.playlists.length){
    list.innerHTML='<p class="note" style="padding:6px 2px">还没有歌单，在下方新建一个吧。</p>';
  }else{
    list.innerHTML="";
    store.playlists.forEach(function(pl){
      var inside=pl.tracks.some(function(t){return t.id===track.id;});
      var row=document.createElement("div");
      row.className="pl-row"; row.setAttribute("role","button"); row.tabIndex=0;
      row.innerHTML='<span class="art-ph">'+icon("list",24)+'</span>'+
        '<span class="meta"><span class="t">'+esc(pl.name)+'</span>'+
        '<span class="a" style="display:block">'+pl.tracks.length+" 首"+
        (inside?" · 已在歌单中":"")+"</span></span>"+
        (inside?icon("check"):'<span class="icon-btn">'+icon("plus")+"</span>");
      row.addEventListener("click",function(){
        if(addToPlaylist(pl,track)) closeSheets();
        else openAddSheet(track);
      });
      list.appendChild(row);
    });
  }
  document.getElementById("add-sheet").classList.add("open");
}
function closeSheets(){
  document.querySelectorAll(".sheet-wrap").forEach(function(s){ s.classList.remove("open"); });
}
document.querySelectorAll("[data-close-sheet]").forEach(function(el){
  el.addEventListener("click",closeSheets);
});
document.getElementById("add-create-form").addEventListener("submit",function(e){
  e.preventDefault();
  var name=document.getElementById("add-create-input").value.trim();
  if(!name){ toast("先给歌单起个名字"); return; }
  createPlaylist(name,state.addTarget);
  document.getElementById("add-create-input").value="";
  closeSheets();
  toast("歌单「"+name+"」已创建并加入");
});
/* ---------------- player engine ---------------- */
function playFromList(tracks,index,label){
  if(!tracks.length) return;
  state.queue=tracks.slice(); state.queueLabel=label||"列表";
  startTrack(index,true);
}
function shufflePlay(tracks,label){
  if(!tracks.length) return;
  if(store.settings.mode!=="shuffle"){
    store.settings.mode="shuffle"; saveStore(); syncModeUi();
  }
  playFromList(tracks,Math.floor(Math.random()*tracks.length),label);
}
function resolvePlayUrl(track){
  if(track.source==="local") return localUrls[track.id]||null;
  return track.playUrl||null;
}
function startTrack(index,openUi){
  if(index<0||index>=state.queue.length) return;
  state.queueIndex=index;
  var track=state.queue[index];
  state.current=track;
  var url=resolvePlayUrl(track);
  if(!url){
    toast("这个本地文件不在当前设备上，请重新导入");
    renderMini(); renderAll();
    if(openUi) openPlayer();
    syncPlayerUi();
    return;
  }
  audio.src=url;
  audio.volume=store.settings.volume;
  audio.muted=store.settings.muted;
  var p=audio.play();
  if(p&&p.catch) p.catch(function(){ /* 等用户手势或 error 事件处理 */ });
  recordPlay(track);
  fetchLyrics(track);
  renderMini(); renderAll(); syncPlayerUi();
  if(openUi) openPlayer();
}
function togglePlay(){
  if(!state.current) return;
  if(audio.paused){
    if(!audio.src){ startTrack(state.queueIndex<0?0:state.queueIndex,false); return; }
    var p=audio.play(); if(p&&p.catch)p.catch(function(){});
  }else audio.pause();
}
function nextTrack(auto){
  if(!state.queue.length) return;
  var mode=store.settings.mode;
  if(auto&&mode==="one"){ audio.currentTime=0; audio.play(); return; }
  var idx;
  if(mode==="shuffle"&&state.queue.length>1){
    do{ idx=Math.floor(Math.random()*state.queue.length); }while(idx===state.queueIndex);
  }else{
    idx=state.queueIndex+1;
    if(idx>=state.queue.length){
      if(auto&&mode!=="loop"){ state.playing=false; syncPlayUi(); return; }
      idx=0;
    }
  }
  startTrack(idx,false);
}
function prevTrack(){
  if(!state.queue.length) return;
  if(audio.currentTime>3){ audio.currentTime=0; return; }
  var idx=state.queueIndex-1;
  if(idx<0) idx=state.queue.length-1;
  startTrack(idx,false);
}
audio.addEventListener("play",function(){
  state.playing=true; state.errorStreak=0; document.body.classList.add("is-playing"); syncPlayUi(); syncMediaSession();
});
audio.addEventListener("pause",function(){
  state.playing=false; document.body.classList.remove("is-playing"); syncPlayUi(); syncMediaSession();
});
audio.addEventListener("ended",function(){ nextTrack(true); });
audio.addEventListener("error",function(){
  if(!state.current||!audio.src) return;
  var track=state.current;
  if(track.altPlayUrl&&audio.src!==track.altPlayUrl){
    toast("当前音源播放失败，切换到 "+(SOURCE_META[track.altSource]||{}).name+" 试试");
    audio.src=track.altPlayUrl;
    var p=audio.play(); if(p&&p.catch)p.catch(function(){});
    return;
  }
  state.errorStreak++;
  toast("《"+track.title+"》播放失败"+(state.queue.length>1&&state.errorStreak<3?"，自动下一首":""));
  if(state.queue.length>1&&state.errorStreak<3) setTimeout(function(){ nextTrack(true); },700);
});
audio.addEventListener("timeupdate",function(){
  var dur=audio.duration||0,cur=audio.currentTime||0;
  document.getElementById("p-cur").textContent=fmt(cur);
  document.getElementById("p-dur").textContent=fmt(dur);
  var seek=document.getElementById("p-seek");
  if(document.activeElement!==seek) seek.value=dur?Math.round(cur/dur*1000):0;
  var bar=document.querySelector("#mini .prog i");
  if(bar) bar.style.width=(dur?(cur/dur*100):0)+"%";
  highlightLyric(cur);
});
audio.addEventListener("loadedmetadata",function(){
  document.getElementById("p-dur").textContent=fmt(audio.duration||0);
});

/* ---------------- lyrics (LRCLIB) ---------------- */
function parseLrc(lrc){
  var lines=[];
  String(lrc).split("\n").forEach(function(raw){
    var stamps=[],m,re=/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
    while((m=re.exec(raw))!==null) stamps.push(m);
    if(!stamps.length) return;
    var text=raw.replace(/\[[^\]]*\]/g,"").trim();
    if(!text) return;
    stamps.forEach(function(s){
      lines.push({time:Number(s[1])*60+Number(s[2])+Number("0."+(s[3]||0)),text:text});
    });
  });
  return lines.sort(function(a,b){return a.time-b.time;});
}
function fetchLyrics(track){
  lastLyricIdx=-1;
  state.lyrics={synced:false,lines:[],loading:true,forId:track.id};
  renderLyrics();
  if(track.source==="local"){
    state.lyrics.loading=false; renderLyrics(); return;
  }
  var p=new URLSearchParams({track_name:track.title,artist_name:track.artist||""});
  fetchJson("https://lrclib.net/api/search?"+p,8000).then(function(hits){
    if(state.lyrics.forId!==track.id) return;
    var best=null,bestScore=-1;
    (Array.isArray(hits)?hits:[]).forEach(function(hit){
      if(hit.instrumental||(!hit.syncedLyrics&&!hit.plainLyrics)) return;
      var score=0,ht=normalize(hit.trackName),ha=normalize(hit.artistName),
          tt=normalize(track.title),ta=normalize(track.artist);
      if(ht===tt)score+=4; else if(ht.indexOf(tt)>=0||tt.indexOf(ht)>=0)score+=2;
      if(ta&&ha===ta)score+=3; else if(ta&&(ha.indexOf(ta)>=0||ta.indexOf(ha)>=0))score+=1;
      if(hit.syncedLyrics)score+=1;
      if(track.durationSec>0&&hit.duration){
        var diff=Math.abs(hit.duration-track.durationSec);
        if(diff<=3)score+=2; else if(diff<=10)score+=1;
      }
      if(score>bestScore){bestScore=score;best=hit;}
    });
    state.lyrics.loading=false;
    if(best&&bestScore>=2){
      if(best.syncedLyrics){
        var lines=parseLrc(best.syncedLyrics);
        if(lines.length){ state.lyrics.synced=true; state.lyrics.lines=lines; }
      }
      if(!state.lyrics.lines.length&&best.plainLyrics){
        state.lyrics.synced=false;
        state.lyrics.lines=best.plainLyrics.split("\n")
          .map(function(t){return{time:null,text:t.trim()};})
          .filter(function(l){return l.text;});
      }
    }
    renderLyrics();
  }).catch(function(){
    if(state.lyrics.forId!==track.id) return;
    state.lyrics.loading=false; renderLyrics();
  });
}
function renderLyrics(){
  var el=document.getElementById("lyrics"),ly=state.lyrics;
  if(ly.loading){ el.innerHTML='<p class="lyr-note">歌词加载中…</p>'; return; }
  if(!ly.lines.length){
    el.innerHTML='<p class="lyr-note">暂无歌词</p>'+
      (state.current&&state.current.kind==="preview"?
        '<p class="lyr-note">Apple 为 30 秒试听片段</p>':"");
    return;
  }
  var note=(state.current&&state.current.kind==="preview")?
    '<p class="lyr-note">试听片段与歌词时间可能对不齐</p>':"";
  el.innerHTML=note+ly.lines.map(function(l,i){
    return '<p data-lyr="'+i+'">'+esc(l.text)+"</p>";
  }).join("");
  el.scrollTop=0;
}
var lastLyricIdx=-1;
function highlightLyric(cur){
  var ly=state.lyrics;
  if(!ly.synced||!ly.lines.length) return;
  var idx=-1;
  for(var i=0;i<ly.lines.length;i++){
    if(ly.lines[i].time<=cur) idx=i; else break;
  }
  if(idx===lastLyricIdx) return;
  lastLyricIdx=idx;
  var el=document.getElementById("lyrics");
  el.querySelectorAll("p[data-lyr]").forEach(function(p){
    p.classList.toggle("cur",Number(p.getAttribute("data-lyr"))===idx);
  });
  var curEl=el.querySelector("p.cur");
  if(curEl&&document.getElementById("player").classList.contains("open")){
    el.scrollTo({top:curEl.offsetTop-el.clientHeight/2+curEl.clientHeight/2,behavior:"smooth"});
  }
}

/* ---------------- mini player & fullscreen UI ---------------- */
function renderMini(){
  var mini=document.getElementById("mini"),t=state.current;
  if(!t){ mini.classList.remove("show"); document.body.classList.add("no-mini"); return; }
  document.body.classList.remove("no-mini");
  mini.classList.add("show");
  mini.innerHTML=artHtml(t)+
    '<span class="meta"><span class="t">'+esc(t.title)+'</span>'+
    '<span class="a" style="display:block">'+esc(t.artist||SOURCE_META[t.source].name)+"</span></span>"+
    '<button class="mini-btn main" id="mini-play" aria-label="播放或暂停">'+
      icon(state.playing?"pause":"play",21)+"</button>"+
    '<button class="mini-btn" id="mini-next" aria-label="下一首">'+icon("next",21)+"</button>"+
    '<span class="prog"><i></i></span>';
  document.getElementById("mini-play").addEventListener("click",function(e){
    e.stopPropagation(); togglePlay();
  });
  document.getElementById("mini-next").addEventListener("click",function(e){
    e.stopPropagation(); nextTrack(false);
  });
}
document.getElementById("mini").addEventListener("click",function(){ openPlayer(); });
document.getElementById("mini").addEventListener("keydown",function(e){
  if(e.key==="Enter") openPlayer();
});
function openPlayer(){
  if(!state.current) return;
  document.getElementById("player").classList.add("open");
  document.body.style.overflow="hidden";
  syncPlayerUi(); lastLyricIdx=-1; highlightLyric(audio.currentTime||0);
}
function closePlayer(){
  document.getElementById("player").classList.remove("open");
  document.body.style.overflow="";
}
function syncPlayUi(){
  var pp=document.getElementById("p-play");
  pp.innerHTML=icon(state.playing?"pause":"play",30);
  var mp=document.getElementById("mini-play");
  if(mp) mp.innerHTML=icon(state.playing?"pause":"play",21);
  var disc=document.querySelector("#disc-wrap .disc, #disc-wrap .disc-ph");
  if(disc) disc.classList.toggle("spin",state.playing);
}
function syncPlayerFav(){
  var btn=document.getElementById("p-fav");
  btn.innerHTML=icon("heart",23);
  btn.classList.toggle("faved",!!(state.current&&isFav(state.current.id)));
}
function syncModeUi(){
  var mode=store.settings.mode;
  document.getElementById("p-mode").innerHTML=
    icon(mode==="one"?"repeat1":mode==="shuffle"?"shuffle":"repeat",22);
  document.getElementById("p-mode-label").textContent=MODES[mode];
}
function syncVolumeUi(){
  document.getElementById("p-volume").value=Math.round(store.settings.volume*100);
  document.getElementById("p-mute").innerHTML=
    icon(store.settings.muted||store.settings.volume===0?"volX":"vol",22);
}
function syncMediaSession(){
  if(!("mediaSession" in navigator) || !state.current) return;
  var t=state.current;
  try{
    if("MediaMetadata" in window){
      navigator.mediaSession.metadata=new MediaMetadata({
        title:t.title||"未知歌曲",
        artist:t.artist||"未知艺术家",
        album:t.album||"NOIR LUXE",
        artwork:t.artwork?[{src:t.artwork,sizes:"300x300",type:"image/jpeg"}]:[]
      });
    }
    navigator.mediaSession.playbackState=state.playing?"playing":"paused";
  }catch(e){}
}
function setupMediaSession(){
  if(!("mediaSession" in navigator)) return;
  var actions={
    play:function(){togglePlay();},
    pause:function(){togglePlay();},
    previoustrack:function(){prevTrack();},
    nexttrack:function(){nextTrack(false);}
  };
  Object.keys(actions).forEach(function(name){
    try{navigator.mediaSession.setActionHandler(name,actions[name]);}catch(e){}
  });
}
function syncPlayerUi(){
  var t=state.current; if(!t) return;
  var meta=SOURCE_META[t.source];
  document.getElementById("p-bg").style.backgroundImage=
    t.artwork?("url(\""+t.artwork.replace(/"/g,"%22")+"\")"):"none";
  document.getElementById("p-source").textContent=
    meta.name+" · "+(t.kind==="preview"?"30秒试听":"完整版")+
    (state.queueLabel?" · 队列："+state.queueLabel:"");
  var dw=document.getElementById("disc-wrap");
  dw.innerHTML=t.artwork?
    '<img class="disc'+(state.playing?" spin":"")+'" src="'+esc(t.artwork)+'" alt="封面" '+
      'onerror="this.outerHTML=window.__discPh()">':
    window.__discPh();
  document.getElementById("p-title").textContent=t.title;
  document.getElementById("p-artist").textContent=
    [t.artist,t.album].filter(Boolean).join(" · ")||"—";
  var lic=document.getElementById("p-license");
  if(t.license){
    lic.innerHTML="许可："+(t.licenseUrl?
      '<a href="'+esc(t.licenseUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(t.license)+"</a>":
      esc(t.license));
  }else if(t.source==="apple") lic.textContent="Apple 官方试听片段";
  else if(t.source==="local") lic.textContent="本地文件，仅保存在这台设备";
  else lic.textContent="";
  document.getElementById("p-official").innerHTML=
    '<span class="lbl">在官方平台听完整版</span>'+
    officialLinks((t.title+" "+(t.artist||"")).trim()).map(function(l){
      return '<a href="'+esc(l.url)+'" target="_blank" rel="noopener noreferrer">'+esc(l.label)+"</a>";
    }).join("");
  document.getElementById("p-queue-label").textContent=
    state.queue.length?("队列 "+state.queue.length):"队列";
  syncPlayUi(); syncPlayerFav(); syncModeUi(); syncVolumeUi();
  syncMediaSession();
  renderLyrics();
}
window.__discPh=function(){
  return '<div class="disc-ph'+(state.playing?" spin":"")+'">'+icon("disc")+"</div>";
};
function openQueue(){
  document.getElementById("queue-title").textContent=
    "播放队列"+(state.queue.length?"（"+state.queue.length+" 首）":"");
  document.getElementById("queue-hint").textContent=
    state.queueLabel?("来自："+state.queueLabel+" · "+MODES[store.settings.mode]):"";
  var list=document.getElementById("queue-list");
  list.innerHTML="";
  if(!state.queue.length)
    list.innerHTML=emptyHtml("队列是空的","先播放一首歌吧","","");
  state.queue.forEach(function(track,i){
    list.appendChild(trackRow(track,{
      onPlay:function(){ startTrack(i,false); }
    }));
  });
  document.getElementById("queue-sheet").classList.add("open");
}

/* ---------------- render all & events ---------------- */
function renderAll(){
  renderNav(); renderHome(); renderSearch(); renderLibrary();
}
document.getElementById("home-search-form").addEventListener("submit",function(e){
  e.preventDefault(); doSearch(document.getElementById("home-search-input").value);
});
document.getElementById("search-form").addEventListener("submit",function(e){
  e.preventDefault(); doSearch(document.getElementById("search-input").value);
});
document.getElementById("load-more").addEventListener("click",function(){
  if(state.searching) return;
  runSearch(state.searchQuery,state.searchOffset+15);
});
document.querySelectorAll("#lib-seg button").forEach(function(b){
  b.addEventListener("click",function(){ switchLib(b.getAttribute("data-lib")); });
});
document.getElementById("quick-fav").addEventListener("click",function(){
  if(store.favorites.length) playFromList(store.favorites,0,"我的收藏");
  else switchLib("favorites");
});
document.getElementById("quick-recent").addEventListener("click",function(){ switchLib("recent"); });
document.getElementById("quick-playlists").addEventListener("click",function(){ switchLib("playlists"); });
document.getElementById("quick-local").addEventListener("click",function(){ switchLib("local"); });
document.getElementById("home-recent-play").addEventListener("click",function(){
  playFromList(store.recent,0,"最近播放");
});
document.getElementById("file-input").addEventListener("change",function(e){
  importFiles(e.target.files); e.target.value="";
});

/* player controls */
document.getElementById("p-close").innerHTML=icon("chevDown",26);
document.getElementById("p-add").innerHTML=icon("plus",23);
document.getElementById("p-prev").innerHTML=icon("prev",27);
document.getElementById("p-next").innerHTML=icon("next",27);
document.getElementById("p-queue-btn").innerHTML=icon("list",22);
document.getElementById("p-lyrics-btn").innerHTML=icon("lyrics",22);
document.querySelectorAll(".sheet [data-close-sheet].icon-btn").forEach(function(b){
  b.innerHTML=icon("x");
});
document.getElementById("p-close").addEventListener("click",closePlayer);
document.getElementById("p-play").addEventListener("click",togglePlay);
document.getElementById("p-next").addEventListener("click",function(){ nextTrack(false); });
document.getElementById("p-prev").addEventListener("click",prevTrack);
document.getElementById("p-fav").addEventListener("click",function(){
  if(state.current) toggleFav(state.current);
});
document.getElementById("p-add").addEventListener("click",function(){
  if(state.current) openAddSheet(state.current);
});
document.getElementById("p-mode").addEventListener("click",function(){
  var order=["loop","one","shuffle"];
  store.settings.mode=order[(order.indexOf(store.settings.mode)+1)%3];
  saveStore(); syncModeUi(); toast(MODES[store.settings.mode]);
});
document.getElementById("p-queue-btn").addEventListener("click",openQueue);
function toggleLyrics(){
  document.getElementById("player").classList.toggle("show-lyrics");
  lastLyricIdx=-1; highlightLyric(audio.currentTime||0);
}
document.getElementById("disc-wrap").addEventListener("click",toggleLyrics);
document.getElementById("disc-wrap").addEventListener("keydown",function(e){
  if(e.key==="Enter"||e.key===" "){e.preventDefault();toggleLyrics();}
});
document.getElementById("p-lyrics-btn").addEventListener("click",toggleLyrics);
document.getElementById("lyrics").addEventListener("click",function(){
  if(window.innerWidth<900) toggleLyrics();
});
document.getElementById("p-seek").addEventListener("input",function(e){
  var dur=audio.duration||0;
  if(dur) document.getElementById("p-cur").textContent=fmt(dur*e.target.value/1000);
});
document.getElementById("p-seek").addEventListener("change",function(e){
  var dur=audio.duration||0;
  if(dur) audio.currentTime=dur*e.target.value/1000;
});
document.getElementById("p-volume").addEventListener("input",function(e){
  store.settings.volume=e.target.value/100;
  store.settings.muted=store.settings.volume===0;
  audio.volume=store.settings.volume; audio.muted=store.settings.muted;
  saveStore(); syncVolumeUi();
});
document.getElementById("p-mute").addEventListener("click",function(){
  store.settings.muted=!store.settings.muted;
  audio.muted=store.settings.muted;
  saveStore(); syncVolumeUi();
});
document.addEventListener("keydown",function(e){
  var tag=(e.target&&e.target.tagName)||"";
  if(tag==="INPUT"||tag==="TEXTAREA"||tag==="SELECT") return;
  if(e.key==="Escape"){ closeSheets(); closeModal(); closePlayer(); return; }
  if(!state.current) return;
  if(e.code==="Space"){ e.preventDefault(); togglePlay(); }
  else if(e.key==="ArrowRight") audio.currentTime=Math.min((audio.duration||0),audio.currentTime+5);
  else if(e.key==="ArrowLeft") audio.currentTime=Math.max(0,audio.currentTime-5);
  else if(e.key==="ArrowUp"){ e.preventDefault();
    store.settings.volume=Math.min(1,store.settings.volume+0.1);
    audio.volume=store.settings.volume; saveStore(); syncVolumeUi(); }
  else if(e.key==="ArrowDown"){ e.preventDefault();
    store.settings.volume=Math.max(0,store.settings.volume-0.1);
    audio.volume=store.settings.volume; saveStore(); syncVolumeUi(); }
  else if(e.key==="n"||e.key==="N") nextTrack(false);
  else if(e.key==="p"||e.key==="P") prevTrack();
  else if(e.key==="f"||e.key==="F") toggleFav(state.current);
  else if(e.key==="l"||e.key==="L"){
    if(document.getElementById("player").classList.contains("open")) toggleLyrics();
  }
});

/* ---------------- init ---------------- */
audio.volume=store.settings.volume;
audio.muted=store.settings.muted;
setupMediaSession();
switchTab("home");
renderAll();
refreshLocalTracks().then(function(){ renderAll(); });
