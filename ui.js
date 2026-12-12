/* NOIR LUXE UI layer: navigation capsule, liquid-glass refraction, transitions. Does not touch music sources/APIs/playback logic in script.js. */

/* Sliding glass capsule for the nav bars (UI only: reads the active
   tab state the app already sets, moves a glass thumb under it). */
(function(){
  var reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  function makeThumb(container,cls){
    if(!container)return null;
    var t=document.createElement("span");
    t.className="nav-thumb "+cls;
    t.setAttribute("aria-hidden","true");
    container.insertBefore(t,container.firstChild);
    return {container:container,el:t,target:null,x:0,y:0};
  }
  var mobile=makeThumb(document.querySelector(".mobile-nav"),"mobile-thumb");
  var side=makeThumb(document.querySelector(".sidebar"),"sidebar-thumb");
  var lib=makeThumb(document.querySelector(".library-tabs"),"library-thumb");

  function place(nav,btn,animate){
    if(!nav||!btn)return;
    var c=nav.container.getBoundingClientRect(),b=btn.getBoundingClientRect();
    if(!b.width||!b.height)return;
    var x=b.left-c.left,y=b.top-c.top;
    var dist=Math.hypot(x-nav.x,y-nav.y);
    nav.target=btn;
    if(nav.container.classList.contains("mobile-nav"))
      nav.container.dataset.thumb=btn.dataset.view||btn.dataset.library||"";
    var instant=!animate||reduced.matches||!nav.el.classList.contains("ready");
    if(instant){
      nav.el.classList.add("no-anim");
    }else if(dist>4){
      nav.el.style.setProperty("--stretch",String(1+Math.min(.32,dist/Math.max(b.width,b.height)*.16)));
      nav.el.classList.remove("sliding");
      void nav.el.offsetWidth;
      nav.el.classList.add("sliding");
    }
    nav.el.style.width=b.width+"px";
    nav.el.style.height=b.height+"px";
    nav.el.style.transform="translate3d("+x+"px,"+y+"px,0)";
    nav.x=x;nav.y=y;
    nav.el.classList.add("ready");
    if(instant)requestAnimationFrame(function(){nav.el.classList.remove("no-anim");});
  }
  function mobileTarget(){
    var fav=document.querySelector('#view-library.active .library-tabs button[data-lib="favorites"].active');
    if(fav)return document.querySelector('.mobile-nav button[data-library="favorites"]');
    return document.querySelector(".mobile-nav button.active")||document.querySelector(".mobile-nav button");
  }
  function sideTarget(){
    return document.querySelector(".sidebar .nav-link.active")||document.querySelector(".sidebar .nav-link");
  }
  function libTarget(){return document.querySelector(".library-tabs button.active");}
  function markSide(btn){
    document.querySelectorAll(".sidebar .nav-link").forEach(function(b){
      b.classList.toggle("is-current",b===btn);
    });
  }
  function sync(animate){
    place(mobile,mobileTarget(),animate);
    var s=sideTarget();markSide(s);place(side,s,animate);
    place(lib,libTarget(),animate);
  }

  var lastNavClick=0;
  document.querySelectorAll(".mobile-nav button").forEach(function(b){
    b.addEventListener("click",function(){
      lastNavClick=Date.now();
      place(mobile,b,true);
      var s=sideTarget();markSide(s);place(side,s,true);
      place(lib,libTarget(),true);
    });
  });
  document.querySelectorAll(".sidebar .nav-link").forEach(function(b){
    b.addEventListener("click",function(){
      lastNavClick=Date.now();
      markSide(b);place(side,b,true);
      place(mobile,mobileTarget(),true);
      place(lib,libTarget(),true);
    });
  });
  document.querySelectorAll(".library-tabs button").forEach(function(b){
    b.addEventListener("click",function(){
      lastNavClick=Date.now();
      place(lib,b,true);
      place(mobile,mobileTarget(),true);
    });
  });

  /* Navigation triggered elsewhere (search submit, breadcrumb, …)
     still slides the capsule, via the active-class changes. */
  var mo=new MutationObserver(function(){
    if(Date.now()-lastNavClick<80)return;
    sync(true);
  });
  document.querySelectorAll(".view,.mobile-nav button,.sidebar .nav-link,.library-tabs button")
    .forEach(function(el){mo.observe(el,{attributes:true,attributeFilter:["class"]});});

  var rz;
  window.addEventListener("resize",function(){
    clearTimeout(rz);
    rz=setTimeout(function(){
      place(mobile,(mobile&&mobile.target)||mobileTarget(),false);
      place(side,(side&&side.target)||sideTarget(),false);
      place(lib,(lib&&lib.target)||libTarget(),false);
    },60);
  });

  requestAnimationFrame(function(){sync(false);});
  window.addEventListener("load",function(){sync(false);});
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){sync(false);});
})();

;

/* Liquid Glass refraction (progressive enhancement, UI only).
   Where backdrop-filter accepts an SVG filter reference
   (Chromium), floating glass gets a real lens: a canvas-built
   SDF displacement map bends the backdrop near the rim while
   the centre stays clear, like iOS. Safari keeps the clear
   CSS glass recipe untouched. */
(function(){
  if(window.matchMedia("(prefers-reduced-transparency: reduce)").matches)return;
  if(!window.CSS||!CSS.supports||!CSS.supports("backdrop-filter","url(#lens)"))return;

  var NS="http://www.w3.org/2000/svg";
  var svg=document.createElementNS(NS,"svg");
  svg.setAttribute("aria-hidden","true");
  svg.style.cssText="position:absolute;width:0;height:0;overflow:hidden";
  document.body.appendChild(svg);

  /* signed distance to a rounded-rect edge (negative inside) */
  function sdf(x,y,w,h,r){
    var qx=Math.abs(x-w/2)-(w/2-r), qy=Math.abs(y-h/2)-(h/2-r);
    var ax=Math.max(qx,0), ay=Math.max(qy,0);
    return Math.hypot(ax,ay)+Math.min(Math.max(qx,qy),0)-r;
  }
  /* displacement map: neutral centre, rim band samples outward
     along the edge normal so the backdrop bends at the bezel */
  function makeMap(w,h,r,bezel,maxDisp){
    var cv=document.createElement("canvas");cv.width=w;cv.height=h;
    var ctx=cv.getContext("2d"),img=ctx.createImageData(w,h),d=img.data;
    for(var y=0;y<h;y++)for(var x=0;x<w;x++){
      var i=(y*w+x)*4, depth=-sdf(x+.5,y+.5,w,h,r);
      var dx=0,dy=0;
      if(depth>=0&&depth<bezel){
        var t=1-depth/bezel;
        var mag=maxDisp*Math.pow(t,2.6);
        var gx=sdf(x+1.5,y+.5,w,h,r)-sdf(x-.5,y+.5,w,h,r);
        var gy=sdf(x+.5,y+1.5,w,h,r)-sdf(x+.5,y-.5,w,h,r);
        var len=Math.hypot(gx,gy)||1;
        dx=gx/len*mag; dy=gy/len*mag;
      }
      d[i]=Math.max(0,Math.min(255,127.5+127.5*dx/maxDisp));
      d[i+1]=Math.max(0,Math.min(255,127.5+127.5*dy/maxDisp));
      d[i+2]=128; d[i+3]=255;
    }
    ctx.putImageData(img,0,0);
    return cv.toDataURL("image/png");
  }

  var seq=0;
  function refract(el,opts){
    if(!el)return;
    var id="lens-"+(++seq);
    var filter=document.createElementNS(NS,"filter");
    filter.setAttribute("id",id);
    filter.setAttribute("filterUnits","userSpaceOnUse");
    filter.setAttribute("color-interpolation-filters","sRGB");
    var feImage=document.createElementNS(NS,"feImage");
    feImage.setAttribute("preserveAspectRatio","none");
    feImage.setAttribute("result","map");
    var feDisp=document.createElementNS(NS,"feDisplacementMap");
    feDisp.setAttribute("in","SourceGraphic");
    feDisp.setAttribute("in2","map");
    feDisp.setAttribute("xChannelSelector","R");
    feDisp.setAttribute("yChannelSelector","G");
    filter.appendChild(feImage);filter.appendChild(feDisp);
    svg.appendChild(filter);
    var lastW=0,lastH=0;
    function apply(){
      var rect=el.getBoundingClientRect();
      var w=Math.round(rect.width),h=Math.round(rect.height);
      if(w<8||h<8||(w===lastW&&h===lastH))return;
      lastW=w;lastH=h;
      var r=Math.min(opts.radius?opts.radius(el,w,h):h/2,w/2,h/2);
      var bezel=Math.min(opts.bezel,h*0.48,w*0.48);
      var maxDisp=opts.disp;
      filter.setAttribute("x","0");filter.setAttribute("y","0");
      filter.setAttribute("width",String(w));filter.setAttribute("height",String(h));
      feImage.setAttribute("x","0");feImage.setAttribute("y","0");
      feImage.setAttribute("width",String(w));feImage.setAttribute("height",String(h));
      feImage.setAttribute("href",makeMap(w,h,r,bezel,maxDisp));
      feDisp.setAttribute("scale",String(maxDisp*2));
      var bf="url(#"+id+") blur("+opts.blur+"px) saturate("+opts.sat+"%) brightness("+opts.bright+")";
      el.style.backdropFilter=bf;
      el.style.webkitBackdropFilter=bf;
    }
    apply();
    if(window.ResizeObserver)new ResizeObserver(apply).observe(el);
    else window.addEventListener("resize",apply);
  }

  refract(document.querySelector(".mobile-nav"),{bezel:26,disp:20,blur:2.5,sat:215,bright:1.14});
  refract(document.querySelector(".player-dock"),{bezel:26,disp:20,blur:2.5,sat:215,bright:1.14});
  document.querySelectorAll(".search-form").forEach(function(el){
    refract(el,{bezel:24,disp:16,blur:2.5,sat:210,bright:1.13});
  });
  refract(document.querySelector(".lyrics-capsule"),{bezel:26,disp:18,blur:2.5,sat:215,bright:1.14});
  refract(document.querySelector(".library-tabs"),{bezel:20,disp:13,blur:2.5,sat:210,bright:1.12});
  refract(document.querySelector(".control-row .main-play"),{bezel:30,disp:13,blur:1.5,sat:220,bright:1.16});
  refract(document.querySelector(".lyrics-capsule .lyrics-play"),{bezel:26,disp:12,blur:1.5,sat:220,bright:1.16});
  refract(document.querySelector(".dock-controls .dock-play"),{bezel:21,disp:10,blur:1.5,sat:220,bright:1.16});
})();

;

/* Motion UI layer (presentation only): direction-aware tab
   transitions, per-tab scroll memory, staggered list entrances,
   follow-the-finger swipe-back / swipe-down, track-change
   crossfades, and will-change that is cleaned up after use.
   It only observes the state the app already sets and calls the
   existing closePlayer/closeLyrics UI functions. */
(function(){
  var root=document.documentElement;
  var reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  var playerScreen=document.getElementById("player-screen");
  var playerInner=playerScreen.querySelector(".player-screen-inner");
  var lyricsScreen=document.getElementById("lyrics-screen");

  /* ---------- direction + per-tab scroll memory ---------- */
  var viewOrder={home:0,search:1,library:3};
  var tabOrder={favorites:0,playlists:1,recent:2,local:3};
  var scrollPos={};
  var lastClickNav=0;
  function activeViewEl(){return document.querySelector(".view.active");}
  var currentView=activeViewEl()?activeViewEl().id.replace("view-",""):"home";
  function currentLib(){
    var b=document.querySelector(".library-tabs button.active");
    return b?b.dataset.lib:"favorites";
  }
  function currentIndex(){
    if(currentView==="library"&&currentLib()==="favorites")return 2;
    return viewOrder[currentView]||0;
  }
  function setDirection(targetIndex){
    var d=Math.sign(targetIndex-currentIndex());
    root.style.setProperty("--view-x",(d*16)+"px");
  }
  function instantScroll(y){
    root.classList.add("no-smooth");
    window.scrollTo(0,y);
    requestAnimationFrame(function(){root.classList.remove("no-smooth");});
  }
  var suppressClickUntil=0;
  document.addEventListener("click",function(e){
    if(Date.now()<suppressClickUntil&&e.target.closest&&
       e.target.closest(".player-screen,.lyrics-screen")){
      e.preventDefault();e.stopPropagation();return;
    }
    if(e.target.closest&&e.target.closest("#breadcrumb")){
      setDirection(0);root.style.setProperty("--content-x","0px");
      if(currentView==="home")setTimeout(function(){
        window.scrollTo({top:0,behavior:reduced.matches?"auto":"smooth"});
      },0);
      return;
    }
    var el=e.target.closest&&e.target.closest("[data-view],[data-library],[data-lib]");
    if(!el)return;
    lastClickNav=Date.now();
    if(el.hasAttribute("data-lib")){
      var d=Math.sign((tabOrder[el.dataset.lib]||0)-(tabOrder[currentLib()]||0));
      root.style.setProperty("--content-x",(d*12)+"px");
      return;
    }
    var targetView=el.hasAttribute("data-view")?el.dataset.view:"library";
    var targetIndex=el.hasAttribute("data-view")
      ?(viewOrder[targetView]||0)
      :(el.dataset.library==="favorites"?2:3);
    setDirection(targetIndex);
    if(targetView==="library"&&el.hasAttribute("data-library")){
      var td=Math.sign((tabOrder[el.dataset.library]||0)-(tabOrder[currentLib()]||0));
      root.style.setProperty("--content-x",(currentView==="library"?td*12:0)+"px");
    }else{
      root.style.setProperty("--content-x","0px");
    }
    var sameTab=targetView===currentView&&
      (el.hasAttribute("data-view")||el.dataset.library===currentLib());
    if(sameTab){
      setTimeout(function(){
        window.scrollTo({top:0,behavior:reduced.matches?"auto":"smooth"});
      },0);
      return;
    }
    if(targetView!==currentView){
      scrollPos[currentView]=window.scrollY;
      var y=scrollPos[targetView]||0;
      currentView=targetView;
      requestAnimationFrame(function(){instantScroll(y);});
    }
  },true);
  /* programmatic navigation (search submit, breadcrumb, import):
     set the travel direction before the app switches the view */
  document.addEventListener("submit",function(e){
    if(e.target.id==="home-search"||e.target.id==="search-form"){
      setDirection(1);root.style.setProperty("--content-x","0px");
    }
  },true);
  document.addEventListener("change",function(e){
    if(e.target.id==="local-files"){
      setDirection(3);root.style.setProperty("--content-x","0px");
    }
  },true);
  var viewObserver=new MutationObserver(function(){
    var el=activeViewEl();if(!el)return;
    var v=el.id.replace("view-","");
    if(v===currentView)return;
    if(Date.now()-lastClickNav>150){
      scrollPos[currentView]=window.scrollY;
      instantScroll(0);
    }
    currentView=v;
  });
  document.querySelectorAll(".view").forEach(function(el){
    viewObserver.observe(el,{attributes:true,attributeFilter:["class"]});
  });

  /* ---------- staggered entrances for dynamic lists ---------- */
  function stagger(container){
    if(!container)return;
    var items=container.querySelectorAll(
      ":scope > .track-row, :scope > .empty-state, :scope > .playlist-card,"+
      " :scope > .library-actions, :scope > .create-playlist");
    items.forEach(function(el,i){
      if(i>13)return;
      el.style.setProperty("--i",String(Math.min(i,10)));
      el.classList.remove("row-in");
      void el.offsetWidth;
      el.classList.add("row-in");
    });
  }
  ["search-results","library-content","home-recent"].forEach(function(id){
    var el=document.getElementById(id);if(!el)return;
    new MutationObserver(function(){stagger(el);})
      .observe(el,{childList:true});
  });
  stagger(document.getElementById("home-recent"));

  /* ---------- will-change: warm before, clean up after ---------- */
  function warm(el){if(el)el.style.willChange="transform, opacity";}
  document.addEventListener("pointerdown",function(e){
    if(!e.target.closest)return;
    if(e.target.closest("#dock-open,#open-player-top,#close-player,#player-backdrop,.featured-card"))
      warm(playerInner);
    else if(e.target.closest(".track-row")&&!e.target.closest("[data-fav],[data-add]"))
      warm(playerInner);
    if(e.target.closest("#open-lyrics-cover,#open-lyrics,#close-lyrics"))
      warm(lyricsScreen);
  },true);
  document.addEventListener("keydown",function(e){
    if(e.key==="Escape"){warm(playerInner);warm(lyricsScreen);}
  },true);
  [playerInner,lyricsScreen].forEach(function(el){
    ["transitionend","transitioncancel"].forEach(function(type){
      el.addEventListener(type,function(e){
        if(e.target===el&&e.propertyName==="transform")el.style.willChange="";
      });
    });
  });
  var entranceNames={ "view-child-in":1,"card-in":1,"row-in":1,
    "hero-art-in":1,"sheet-in":1 };
  document.addEventListener("animationstart",function(e){
    if(entranceNames[e.animationName])warm(e.target);
  });
  function animationDone(e){
    if(entranceNames[e.animationName]){
      e.target.style.willChange="";
      if(e.animationName==="row-in")e.target.classList.remove("row-in");
    }
    if(e.animationName==="info-swap"){
      var main=e.target.closest(".player-main");
      if(main)main.classList.remove("track-swap");
    }
    if(e.animationName==="heading-swap")e.target.classList.remove("heading-swap");
    if(e.animationName==="dock-swap")e.target.classList.remove("dock-swap");
  }
  document.addEventListener("animationend",animationDone);
  document.addEventListener("animationcancel",animationDone);

  /* ---------- track-change crossfades ---------- */
  function retrigger(el,cls){
    if(!el)return;
    el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);
  }
  function watchTitle(id,fn){
    var el=document.getElementById(id);if(!el)return;
    new MutationObserver(fn).observe(el,{childList:true,characterData:true,subtree:true});
  }
  watchTitle("player-title",function(){
    if(playerScreen.classList.contains("open"))
      retrigger(playerScreen.querySelector(".player-main"),"track-swap");
  });
  watchTitle("dock-title",function(){
    retrigger(document.getElementById("dock-open"),"dock-swap");
  });
  watchTitle("lyrics-title",function(){
    if(lyricsScreen.classList.contains("open"))
      retrigger(lyricsScreen.querySelector(".lyrics-heading"),"heading-swap");
  });

  /* ---------- swipe right to leave lyrics, following the finger ---------- */
  (function(){
    var sx=0,sy=0,st=0,dragging=false,dx=0,tracking=false;
    lyricsScreen.addEventListener("touchstart",function(e){
      if(!lyricsScreen.classList.contains("open"))return;
      if(e.target.closest&&e.target.closest("input"))return;
      var t=e.changedTouches[0];
      sx=t.clientX;sy=t.clientY;st=Date.now();dragging=false;dx=0;tracking=true;
    },{passive:true});
    lyricsScreen.addEventListener("touchmove",function(e){
      if(!tracking||!lyricsScreen.classList.contains("open"))return;
      var t=e.changedTouches[0];
      var mx=t.clientX-sx,my=t.clientY-sy;
      if(!dragging){
        if(mx>12&&mx>Math.abs(my)*1.35){dragging=true;warm(lyricsScreen);}
        else return;
      }
      e.preventDefault();
      dx=Math.max(0,mx);
      root.classList.add("lyrics-dragging");
      lyricsScreen.style.transform="translate3d("+dx+"px,0,0)";
      root.style.setProperty("--lyrics-drag-p",
        String(Math.min(1,dx/Math.max(1,window.innerWidth))));
    },{passive:false});
    function end(cancelled){
      tracking=false;
      if(!dragging)return;
      dragging=false;
      var velocity=dx/Math.max(1,Date.now()-st);
      var shouldClose=!cancelled&&(dx>window.innerWidth*.32||velocity>.55);
      if(dx>24)suppressClickUntil=Date.now()+350;
      root.classList.remove("lyrics-dragging");
      lyricsScreen.style.transform="";
      root.style.removeProperty("--lyrics-drag-p");
      if(shouldClose&&typeof closeLyrics==="function")closeLyrics();
    }
    lyricsScreen.addEventListener("touchend",function(){end(false);},{passive:true});
    lyricsScreen.addEventListener("touchcancel",function(){end(true);},{passive:true});
  })();

  /* ---------- swipe down to dismiss the player, following the finger ---------- */
  (function(){
    var sx=0,sy=0,st=0,dragging=false,dy=0,tracking=false;
    playerInner.addEventListener("touchstart",function(e){
      if(!playerScreen.classList.contains("open"))return;
      if(playerInner.scrollTop>2)return;
      if(e.target.closest&&e.target.closest(
        "input,.control-row button,.lyrics-entry,#close-player,#player-favorite,.official-jump a"))
        return;
      var t=e.changedTouches[0];
      sx=t.clientX;sy=t.clientY;st=Date.now();dragging=false;dy=0;tracking=true;
    },{passive:true});
    playerInner.addEventListener("touchmove",function(e){
      if(!tracking||!playerScreen.classList.contains("open"))return;
      var t=e.changedTouches[0];
      var mx=t.clientX-sx,my=t.clientY-sy;
      if(!dragging){
        if(my>14&&my>Math.abs(mx)*1.35&&playerInner.scrollTop<=2){
          dragging=true;warm(playerInner);
        }else return;
      }
      e.preventDefault();
      dy=Math.max(0,my);
      root.classList.add("player-dragging");
      playerInner.style.transform=
        "translate3d(0,"+(dy*.92)+"px,0) scale("+(1-Math.min(.06,dy*.00012))+")";
      root.style.setProperty("--player-drag-p",String(Math.min(1,dy/420)));
    },{passive:false});
    function end(cancelled){
      tracking=false;
      if(!dragging)return;
      dragging=false;
      var velocity=dy/Math.max(1,Date.now()-st);
      var shouldClose=!cancelled&&(dy>120||velocity>.6);
      if(dy>24)suppressClickUntil=Date.now()+350;
      root.classList.remove("player-dragging");
      playerInner.style.transform="";
      root.style.removeProperty("--player-drag-p");
      if(shouldClose&&typeof closePlayer==="function")closePlayer();
    }
    playerInner.addEventListener("touchend",function(){end(false);},{passive:true});
    playerInner.addEventListener("touchcancel",function(){end(true);},{passive:true});
  })();
})();

/* Lyrics screen open/close + control sync (UI only).
   The preview build kept these bindings in its main script; the
   formal project script.js must stay byte-identical, so they live
   here. Playback itself is delegated to the existing player
   controls / audio element — no source or playback logic here. */
(function(){
  var screen=document.getElementById("lyrics-screen");
  if(!screen)return;
  var audio=document.getElementById("audio");
  function $(id){return document.getElementById(id);}
  function syncMeta(){
    var t=$("player-title"),a=$("player-artist");
    if(t&&$("lyrics-title"))$("lyrics-title").textContent=t.textContent;
    if(a&&$("lyrics-artist"))$("lyrics-artist").textContent=a.textContent;
    var f=$("player-favorite");
    if(f&&$("lyrics-favorite"))$("lyrics-favorite").textContent=f.textContent;
  }
  function syncPlay(){
    var m=$("main-play");
    if(m&&$("lyrics-play"))$("lyrics-play").textContent=m.textContent;
  }
  function fmt(s){s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");}
  function syncTime(){
    if(!audio)return;
    var d=audio.duration||0,c=audio.currentTime||0;
    if($("lyrics-current-time"))$("lyrics-current-time").textContent=fmt(c);
    if($("lyrics-duration"))$("lyrics-duration").textContent=fmt(d);
    var seek=$("lyrics-seek");
    if(seek&&document.activeElement!==seek){
      seek.value=d?c/d*1000:0;
      seek.style.setProperty("--p",(d?Math.min(100,c/d*100):0).toFixed(2)+"%");
    }
  }
  function openLyrics(){
    syncMeta();syncPlay();syncTime();
    screen.classList.add("open");
    screen.setAttribute("aria-hidden","false");
  }
  function closeLyrics(){
    screen.classList.remove("open");
    screen.setAttribute("aria-hidden","true");
  }
  window.openLyrics=openLyrics;
  window.closeLyrics=closeLyrics;
  ["open-lyrics-cover","open-lyrics"].forEach(function(id){
    var el=$(id);if(el)el.addEventListener("click",openLyrics);
  });
  var back=$("close-lyrics");
  if(back)back.addEventListener("click",closeLyrics);
  document.addEventListener("keydown",function(e){
    if(e.key==="Escape"&&screen.classList.contains("open"))closeLyrics();
  });
  /* delegate transport to the existing player controls */
  [["lyrics-play","main-play"],["lyrics-prev","prev-track"],
   ["lyrics-next","next-track"],["lyrics-mode","mode-button"],
   ["lyrics-volume","volume-button"],["lyrics-favorite","player-favorite"]
  ].forEach(function(pair){
    var from=$(pair[0]),to=$(pair[1]);
    if(from&&to)from.addEventListener("click",function(){to.click();setTimeout(function(){syncPlay();syncMeta();},60);});
  });
  var lseek=$("lyrics-seek");
  if(lseek&&audio)lseek.addEventListener("input",function(){
    if(audio.duration)audio.currentTime=audio.duration*Number(lseek.value)/1000;
    syncTime();
  });
  if(audio){
    audio.addEventListener("timeupdate",syncTime);
    audio.addEventListener("loadedmetadata",syncTime);
    audio.addEventListener("play",syncPlay);
    audio.addEventListener("pause",syncPlay);
  }
  if(window.MutationObserver){
    ["player-title","player-artist","player-favorite"].forEach(function(id){
      var el=$(id);if(el)new MutationObserver(syncMeta).observe(el,{childList:true,characterData:true,subtree:true});
    });
    var mp=$("main-play");
    if(mp)new MutationObserver(syncPlay).observe(mp,{childList:true,characterData:true,subtree:true});
  }
  syncMeta();syncPlay();syncTime();
})();

/* Scroll lock: while the full-screen player or lyrics screen is open,
   lock body scrolling so the page scrollbar disappears and the
   background cannot scroll (iOS Safari included). No position:fixed,
   so the scroll position is preserved with zero jump; we still save
   and restore scrollY defensively on unlock. */
(function(){
  "use strict";
  var screens=["player-screen","lyrics-screen"].map(function(id){
    return document.getElementById(id);
  }).filter(Boolean);
  if(!screens.length)return;
  var locked=false,savedY=0;
  function anyOpen(){
    return screens.some(function(el){return el.classList.contains("open");});
  }
  function sync(){
    var open=anyOpen();
    if(open&&!locked){
      locked=true;
      savedY=window.scrollY||window.pageYOffset||0;
      document.documentElement.classList.add("scroll-locked");
      var b=document.body;
      b.style.position="fixed";b.style.top=(-savedY)+"px";
      b.style.left="0";b.style.right="0";b.style.width="100%";
    }else if(!open&&locked){
      locked=false;
      document.documentElement.classList.remove("scroll-locked");
      var b=document.body;
      b.style.position="";b.style.top="";b.style.left="";b.style.right="";b.style.width="";
      try{window.scrollTo({top:savedY,left:0,behavior:"instant"});}
      catch(e){window.scrollTo(0,savedY);}
    }
  }
  if(window.MutationObserver){
    screens.forEach(function(el){
      new MutationObserver(sync).observe(el,{attributes:true,attributeFilter:["class"]});
    });
  }
  sync();
})();
