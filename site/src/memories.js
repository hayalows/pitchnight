// Memories page: the light table, film strips, the photo viewer and the story player.
// Every gesture has a button or key that does the same thing. Nothing here sends data anywhere.
(function(){
  var D=JSON.parse(document.getElementById("mem-data").textContent);
  var data=D.parts,BASE=D.base;
  var reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var all=[];
  var roll=document.getElementById("photo-roll");
  var modes=[].slice.call(document.querySelectorAll("[data-mode]"));
  modes.forEach(function(b){b.addEventListener("click",function(){var grid=b.dataset.mode==="grid";roll.classList.toggle("mem-grid",grid);modes.forEach(function(x){x.setAttribute("aria-pressed",String(x===b))});roll.querySelectorAll(".mem-strip-scroll").forEach(function(x){x.tabIndex=grid?-1:0});});});
  roll.querySelectorAll(".mem-strip-scroll").forEach(function(x){x.tabIndex=-1});
  data.forEach(function(part,pi){part.photos.forEach(function(p){p.part=pi;p.i=all.length;all.push(p)})});
  var byN={};all.forEach(function(p){byN[p.n]=p});
  var large=function(p){return BASE+p.n+".webp"};
  var small=function(p){return BASE+p.n+"-sm.webp"};
  document.documentElement.classList.add("js-mem");
  var toast=document.querySelector(".mem-toast"),toastT;
  function say(t){toast.textContent=t;toast.classList.add("is-on");clearTimeout(toastT);toastT=setTimeout(function(){toast.classList.remove("is-on")},2200)}
  function preload(p){if(p){var im=new Image();im.decoding="async";im.src=large(p)}}
  function openLayer(d){if(typeof d.showModal==="function")d.showModal();else d.setAttribute("open","");document.documentElement.style.overflow="hidden"}
  function shutLayer(d){if(d.open){if(typeof d.close==="function")d.close();else d.removeAttribute("open")}}

  /* ---------- Develop the prints as they arrive ---------- */
  var frames=[].slice.call(document.querySelectorAll(".mem-frame"));
  if(reduce||!("IntersectionObserver" in window))frames.forEach(function(f){f.classList.add("is-dev")});
  else{
    var dev=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){var f=e.target;var d=(+f.dataset.k||0)%4*120;setTimeout(function(){f.classList.add("is-dev")},d);dev.unobserve(f)}})},{rootMargin:"0px 0px -12% 0px",threshold:.35});
    frames.forEach(function(f){dev.observe(f)});
  }

  /* ---------- Film strips: drag to scroll on a mouse, buttons for everyone ---------- */
  [].forEach.call(document.querySelectorAll(".mem-strip"),function(strip){
    var sc=strip.querySelector(".mem-strip-scroll");
    var step=function(dir){sc.scrollBy({left:dir*sc.clientWidth*.8,behavior:reduce?"auto":"smooth"})};
    var prev=strip.querySelector("[data-dir='-1']"),next=strip.querySelector("[data-dir='1']");
    if(prev)prev.addEventListener("click",function(){step(-1)});
    if(next)next.addEventListener("click",function(){step(1)});
    var down=null,moved=false;
    sc.addEventListener("pointerdown",function(e){if(roll.classList.contains("mem-grid")||e.pointerType!=="mouse"||e.button!==0)return;down={x:e.clientX,l:sc.scrollLeft};moved=false});
    window.addEventListener("pointermove",function(e){if(!down)return;var dx=e.clientX-down.x;if(Math.abs(dx)>5){moved=true;sc.classList.add("is-drag")}if(moved)sc.scrollLeft=down.l-dx});
    window.addEventListener("pointerup",function(){if(!down)return;down=null;setTimeout(function(){sc.classList.remove("is-drag")},0)});
    sc.addEventListener("click",function(e){if(moved){e.preventDefault();e.stopPropagation();moved=false}},true);
  });

  /* ---------- One source of truth for sticky chapter navigation ---------- */
  var partsNav=document.querySelector(".mem-parts"),links=[].slice.call(partsNav.querySelectorAll("a"));
  var sections=links.map(function(a){return document.getElementById(a.hash.slice(1))});
  var rail=partsNav.querySelector("ol"),root=document.documentElement,frame=0;
  function navHeight(){return Math.round((parseFloat(getComputedStyle(partsNav).top)||0)+partsNav.getBoundingClientRect().height)}
  function measureNav(){root.style.setProperty("--mem-nav-offset",navHeight()+"px")}
  function markChapter(index){
    links.forEach(function(a,i){if(i===index)a.setAttribute("aria-current","true");else a.removeAttribute("aria-current")});
    if(index<0)return;
    var a=links[index],r=a.getBoundingClientRect(),q=rail.getBoundingClientRect();
    if(r.left<q.left)rail.scrollLeft+=r.left-q.left;
    else if(r.right>q.right)rail.scrollLeft+=r.right-q.right;
  }
  function syncChapter(){
    frame=0;var boundary=navHeight()+8,index=-1;
    sections.forEach(function(s,i){if(s&&s.getBoundingClientRect().top<=boundary)index=i});
    markChapter(index);
  }
  function queueChapter(){if(!frame)frame=requestAnimationFrame(syncChapter)}
  function jumpChapter(hash,focus){
    var i=links.findIndex(function(a){return a.hash===hash}),target=i>=0?sections[i]:hash==="#roll"?document.getElementById("roll"):null;
    if(!target)return false;
    measureNav();
    if(focus){var heading=target.querySelector("h2");if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}}
    window.scrollTo({top:Math.max(0,window.scrollY+target.getBoundingClientRect().top-navHeight()),behavior:"instant"});
    markChapter(i);queueChapter();return true;
  }
  links.concat([].slice.call(document.querySelectorAll('.mem-actions a[href="#roll"]'))).forEach(function(a){
    a.addEventListener("click",function(e){
      if(e.button!==0||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return;
      e.preventDefault();if(location.hash!==a.hash)history.pushState(null,"",a.hash);
      jumpChapter(a.hash,e.detail===0);
    });
  });
  measureNav();window.addEventListener("scroll",queueChapter,{passive:true});
  window.addEventListener("resize",function(){measureNav();queueChapter()},{passive:true});
  if("ResizeObserver" in window)new ResizeObserver(function(){measureNav();queueChapter()}).observe(partsNav);
  window.addEventListener("hashchange",function(){jumpChapter(location.hash,false)});
  window.addEventListener("popstate",function(){jumpChapter(location.hash,false)});
  if(location.hash==="#roll"||links.some(function(a){return a.hash===location.hash})){
    var initialHash=location.hash;
    (document.fonts?document.fonts.ready:Promise.resolve()).then(function(){if(location.hash===initialHash)jumpChapter(initialHash,false)});
  }
  queueChapter();

  /* ---------- The light table ---------- */
  var table=document.querySelector(".mem-table"),z=20;
  if(table)[].forEach.call(table.querySelectorAll(".mem-print"),function(pr){
    var st=null;
    pr.addEventListener("pointerdown",function(e){
      if(e.button!==0&&e.pointerType==="mouse")return;
      var r=table.getBoundingClientRect();
      st={x:e.clientX,y:e.clientY,l:pr.offsetLeft,t:pr.offsetTop,w:r.width,h:r.height,moved:false,id:e.pointerId};
      pr.style.zIndex=++z;
    });
    pr.addEventListener("pointermove",function(e){
      if(!st||e.pointerId!==st.id)return;
      var dx=e.clientX-st.x,dy=e.clientY-st.y;
      if(!st.moved&&Math.hypot(dx,dy)<6)return;
      if(!st.moved){st.moved=true;pr.setPointerCapture(e.pointerId);pr.classList.add("is-drag")}
      var maxL=st.w-pr.offsetWidth*.35,maxT=st.h-pr.offsetHeight*.35;
      pr.style.left=Math.max(-pr.offsetWidth*.3,Math.min(maxL,st.l+dx))/st.w*100+"%";
      pr.style.top=Math.max(-pr.offsetHeight*.3,Math.min(maxT,st.t+dy))/st.h*100+"%";
    });
    var end=function(e){if(!st)return;var m=st.moved;st=null;pr.classList.remove("is-drag");if(m){pr.dataset.dragged="1";setTimeout(function(){delete pr.dataset.dragged},0)}};
    pr.addEventListener("pointerup",end);pr.addEventListener("pointercancel",end);
    pr.addEventListener("click",function(e){if(pr.dataset.dragged){e.preventDefault();return}viewer.open(byN[pr.dataset.n].i,pr)});
  });

  /* ---------- Photo viewer ---------- */
  var V=document.querySelector(".mem-view"),vImg=V.querySelector(".mem-view-img"),vStage=V.querySelector(".mem-view-stage");
  var vCap=V.querySelector(".mem-view-cap b"),vCount=V.querySelector(".mem-view-cap span");
  var viewer={at:0,from:null,zoom:1,px:0,py:0,load:0};
  var vStatus=V.querySelector(".mem-view-status"),vError=V.querySelector(".mem-view-error"),vZoom=V.querySelector(".v-zoom"),vThumbs=V.querySelector(".mem-view-thumbs");
  function zoomState(){vZoom.setAttribute("aria-pressed",String(viewer.zoom>1));vZoom.textContent=viewer.zoom>1?"Reset":"Zoom"}
  function viewStatus(s){vStatus.textContent=s}
  function drawThumbs(){
    vThumbs.replaceChildren();
    for(var j=-2;j<=2;j++){var n=(viewer.at+j+all.length)%all.length,p=all[n],b=document.createElement("button"),im=document.createElement("img");b.type="button";b.setAttribute("aria-label","Photo "+(n+1)+": "+p.alt);b.setAttribute("aria-current",String(j===0));im.src=small(p);im.alt="";im.decoding="async";b.append(im);b.addEventListener("click",(function(i){return function(){vShow(i);vThumbs.querySelector("[aria-current=true]").focus()}})(n));vThumbs.append(b)}
  }
  function loadView(p){
    var seq=++viewer.load;vError.hidden=true;viewStatus("Loading photo…");vImg.alt=p.alt;vImg.src=small(p);
    var big=new Image();big.onload=function(){if(seq!==viewer.load)return;vImg.src=big.src;viewStatus("")};big.onerror=function(){if(seq!==viewer.load)return;viewStatus("Full-size photo unavailable. Retry when connected.");vError.hidden=false};big.src=large(p);
    V.querySelector(".v-save").href=large(p);V.querySelector(".v-save").download=D.slug+"-"+p.n+".webp";
  }
  V.querySelector(".v-retry").addEventListener("click",function(){loadView(all[viewer.at])});
  vZoom.addEventListener("click",function(){viewer.zoom=viewer.zoom>1?1:2.4;viewer.px=viewer.py=0;vImg.style.transform="scale("+viewer.zoom+")";zoomState()});
  function vShow(i,dir){
    viewer.at=(i+all.length)%all.length;var p=all[viewer.at];
    viewer.zoom=1;viewer.px=viewer.py=0;
    vImg.style.transition="none";
    loadView(p);zoomState();drawThumbs();
    vImg.style.transform="none";vImg.style.opacity="1";
    vCap.textContent=p.cap;
    vCount.textContent=data[p.part].title.replace(/\.$/,"")+" · "+(viewer.at+1)+" of "+all.length;
    if(!(navigator.connection&&navigator.connection.saveData))preload(all[viewer.at+1]);
    if(V.open)history.replaceState(null,"","#p-"+p.n);
  }
  viewer.open=function(i,from){viewer.from=from||document.activeElement;vShow(i);openLayer(V);history.replaceState(null,"","#p-"+all[i].n);V.querySelector(".v-close").focus()};
  V.addEventListener("close",function(){viewer.load++;if(!S.open){document.documentElement.style.overflow="";history.replaceState(null,"",location.pathname+location.search);if(viewer.from&&viewer.from.focus)viewer.from.focus()}});
  V.querySelector(".v-prev").addEventListener("click",function(){vShow(viewer.at-1,-1)});
  V.querySelector(".v-next").addEventListener("click",function(){vShow(viewer.at+1,1)});
  V.querySelector(".v-close").addEventListener("click",function(){shutLayer(V)});
  V.querySelector(".v-play").addEventListener("click",function(){var i=viewer.at,from=viewer.from;shutLayer(V);story.open(i);story.from=from;history.replaceState(null,"",location.pathname+location.search)});
  V.querySelector(".v-share").addEventListener("click",function(){
    var p=all[viewer.at],url=location.origin+"/memories/"+D.slug+"/#p-"+p.n;
    function copyLink(){if(navigator.clipboard)navigator.clipboard.writeText(url).then(function(){viewStatus("Link copied")},function(){viewStatus(url)});else viewStatus(url)}
    if(navigator.share)navigator.share({title:D.name,text:p.cap+" From OffScript "+D.name+".",url:url}).catch(function(e){if(e.name!=="AbortError")copyLink()});
    else copyLink();
  });
  V.addEventListener("keydown",function(e){if(e.key==="ArrowRight"){e.preventDefault();vShow(viewer.at+1,1)}else if(e.key==="ArrowLeft"){e.preventDefault();vShow(viewer.at-1,-1)}});
  // Swipe sideways to move, swipe down to close, double tap to zoom, drag to look around when zoomed.
  (function(){
    var s=null,lastTap=0;
    function apply(){vImg.style.transform="translate("+viewer.px+"px,"+viewer.py+"px) scale("+viewer.zoom+")"}
    vStage.addEventListener("pointerdown",function(e){s={x:e.clientX,y:e.clientY,px:viewer.px,py:viewer.py,t:Date.now(),id:e.pointerId,axis:null};vStage.setPointerCapture(e.pointerId);vImg.style.transition="none"});
    vStage.addEventListener("pointermove",function(e){
      if(!s||e.pointerId!==s.id)return;
      var dx=e.clientX-s.x,dy=e.clientY-s.y;
      if(viewer.zoom>1){viewer.px=s.px+dx;viewer.py=s.py+dy;apply();return}
      if(!s.axis&&Math.hypot(dx,dy)>8)s.axis=Math.abs(dx)>Math.abs(dy)?"x":"y";
      if(s.axis==="x")vImg.style.transform="translateX("+dx+"px) rotate("+(dx/40)+"deg)";
      if(s.axis==="y"&&dy>0){vImg.style.transform="translateY("+dy+"px) scale("+(1-Math.min(dy,400)/1600)+")";V.style.background="color-mix(in srgb, var(--ink) "+Math.max(40,100-dy/4)+"%, transparent)"}
    });
    function up(e){
      if(!s||e.pointerId!==s.id)return;
      var dx=e.clientX-s.x,dy=e.clientY-s.y,dt=Date.now()-s.t,axis=s.axis;s=null;
      vImg.style.transition="transform .3s cubic-bezier(.22,1,.36,1)";V.style.background="";
      if(viewer.zoom>1){return}
      var fast=dt<260;
      if(axis==="x"&&(Math.abs(dx)>90||(fast&&Math.abs(dx)>40))){vShow(viewer.at+(dx<0?1:-1),dx<0?1:-1);return}
      if(axis==="y"&&(dy>130||(fast&&dy>60))){shutLayer(V);return}
      vImg.style.transform="none";
      if(!axis){ // a tap
        var now=Date.now();
        if(now-lastTap<300){
          var r=vImg.getBoundingClientRect();viewer.zoom=2.4;
          viewer.px=(r.left+r.width/2-e.clientX)*1.4;viewer.py=(r.top+r.height/2-e.clientY)*1.4;apply();zoomState();lastTap=0;
        }else lastTap=now;
      }
    }
    vStage.addEventListener("pointerup",up);vStage.addEventListener("pointercancel",up);
    vStage.addEventListener("dblclick",function(e){if(viewer.zoom>1){viewer.zoom=1;viewer.px=viewer.py=0;vImg.style.transform="none";zoomState()}});
    vStage.addEventListener("click",function(){if(viewer.zoom>1&&Date.now()-lastTap>350){}});
  })();

  /* ---------- Story player ---------- */
  var S=document.querySelector(".mem-story"),sImg=S.querySelector(".mem-story-img"),sCap=S.querySelector(".mem-story-cap");
  var sBars=S.querySelector(".mem-story-bars"),sCount=S.querySelector(".s-count"),sPart=S.querySelector(".s-part");
  var sCard=S.querySelector(".mem-story-card"),sPause=S.querySelector(".s-pause"),sPausedTag=S.querySelector(".mem-paused");
  var DUR=4800,CARD=2000;
  var sErr=S.querySelector(".mem-story-error");
  sImg.addEventListener("error",function(){if(sImg.getAttribute("src")){sErr.hidden=false;setPause(true)}});
  sImg.addEventListener("load",function(){sErr.hidden=true});
  S.querySelector(".s-prev").addEventListener("click",function(){sShow(story.at-1)});
  S.querySelector(".s-next").addEventListener("click",function(){sShow(story.at+1)});
  var fit=S.querySelector(".s-fit");fit.addEventListener("click",function(){var on=S.classList.toggle("fill");fit.setAttribute("aria-pressed",String(on));fit.textContent=on?"Fit":"Fill"});
  // A story is a list of steps: a card for each part, then its photos, then a closing card.
  var steps=[];
  data.forEach(function(part,pi){steps.push({card:pi});part.photos.forEach(function(p){steps.push({p:p})})});
  steps.push({end:true});
  var story={at:0,t0:0,elapsed:0,paused:false,raf:0,from:null};
  function stepDur(st){return st.p?DUR:st.end?Infinity:CARD}
  function partOf(st){if(st.p)return st.p.part;if(st.card!=null)return st.card;return data.length-1}
  function drawBars(){
    var st=steps[story.at],pi=partOf(st),idx=[];
    steps.forEach(function(x,k){if(!x.end&&partOf(x)===pi)idx.push(k)});
    if(sBars.childElementCount!==idx.length){sBars.innerHTML=idx.map(function(){return"<i></i>"}).join("")}
    [].forEach.call(sBars.children,function(b,j){var k=idx[j];b.style.setProperty("--p",k<story.at?1:k>story.at?0:Math.min(1,story.elapsed/stepDur(st)))});
  }
  function sShow(k){
    sErr.hidden=true;story.at=Math.max(0,Math.min(steps.length-1,k));story.elapsed=0;story.t0=performance.now();
    var st=steps[story.at];
    sCard.hidden=true;sCard.className="mem-story-card";S.classList.remove("is-card","is-end");sCap.hidden=false;
    if(st.card!=null){
      var part=data[st.card];
      sCard.innerHTML='<span class="n">'+String(st.card+1).padStart(2,"0")+'</span><h2>'+part.title+'</h2><p>'+part.line+'</p>';
      sCard.hidden=false;S.classList.add("is-card");sCap.textContent="";sCap.hidden=true;sImg.removeAttribute("src");sImg.alt="";
      sPart.textContent=part.title;sCount.textContent="Part "+(st.card+1)+" of "+data.length;
    }else if(st.end){
      sCard.classList.add("is-end");S.classList.add("is-card","is-end");sCap.hidden=true;
      sCard.innerHTML='<h2>That was<br>'+D.name+'.</h2><p>The next one has your name on it.</p><div class="row"><a class="btn" href="/#list" data-os-list>Get on the list</a><button class="btn btn--ghost" type="button" data-again>Watch again</button></div>';
      sCard.hidden=false;sCap.textContent="";sPart.textContent="The end";sCount.textContent="";
      var again=sCard.querySelector("[data-again]");again.addEventListener("click",function(){sShow(0)});
      var list=sCard.querySelector("[data-os-list]");list.addEventListener("click",function(){shutLayer(S)});
      sCard.querySelector(".btn").focus();
    }else{
      var p=st.p;
      sImg.classList.remove("is-run");void sImg.offsetWidth;
      sImg.src=large(p);sImg.alt=p.alt;
      if(!reduce&&!story.paused){sImg.style.setProperty("--dur",DUR+"ms");sImg.classList.add("is-run")}
      sCap.textContent=p.cap;sPart.textContent=data[p.part].title;sCount.textContent=(p.i+1)+" of "+all.length;
      var nx=steps[story.at+1];if(nx&&nx.p&&!(navigator.connection&&navigator.connection.saveData))preload(nx.p);
    }
    drawBars();
  }
  function tick(now){
    if(!S.open)return;
    if(!story.paused){story.elapsed=now-story.t0;var d=stepDur(steps[story.at]);if(story.elapsed>=d){sShow(story.at+1)}else drawBars()}
    story.raf=requestAnimationFrame(tick);
  }
  function setPause(on){
    story.paused=on;sPause.setAttribute("aria-pressed",on?"true":"false");sPause.textContent=on?"Play":"Pause";sPausedTag.hidden=!on;
    if(on){sImg.style.animationPlayState="paused"}else{story.t0=performance.now()-story.elapsed;sImg.style.animationPlayState="running"}
  }
  story.open=function(fromIndex,partIndex){
    story.from=document.activeElement;
    var k=0;
    if(partIndex!=null){steps.some(function(st,j){if(st.card===partIndex){k=j;return true}})}
    else if(fromIndex!=null){steps.some(function(st,j){if(st.p&&st.p.i===fromIndex){k=j;return true}})}
    openLayer(S);S.classList.remove("fill");fit.setAttribute("aria-pressed","false");fit.textContent="Fill";setPause(reduce);sShow(k);cancelAnimationFrame(story.raf);story.raf=requestAnimationFrame(tick);
    S.querySelector(".s-close").focus();
  };
  S.addEventListener("close",function(){cancelAnimationFrame(story.raf);document.documentElement.style.overflow="";if(story.from&&story.from.focus)story.from.focus()});
  S.querySelector(".s-close").addEventListener("click",function(){shutLayer(S)});
  sPause.addEventListener("click",function(){setPause(!story.paused)});
  function jumpPart(dir){var pi=partOf(steps[story.at])+dir;if(pi<0)return sShow(0);if(pi>=data.length)return sShow(steps.length-1);steps.some(function(st,j){if(st.card===pi){sShow(j);return true}})}
  S.addEventListener("keydown",function(e){
    if(e.key==="ArrowRight"){e.preventDefault();sShow(story.at+1)}
    else if(e.key==="ArrowLeft"){e.preventDefault();sShow(story.at-1)}
    else if(e.key===" "&&e.target.tagName!=="BUTTON"&&e.target.tagName!=="A"){e.preventDefault();setPause(!story.paused)}
    else if(e.key==="ArrowDown"){e.preventDefault();jumpPart(1)}
    else if(e.key==="ArrowUp"){e.preventDefault();jumpPart(-1)}
  });
  // Tap left or right, hold to pause, swipe sideways for the next part, swipe down to close.
  (function(){
    var s=null,hold=0;
    var zones=[S.querySelector(".mem-tap.l"),S.querySelector(".mem-tap.r")];
    zones.forEach(function(z,zi){
      z.addEventListener("pointerdown",function(e){s={x:e.clientX,y:e.clientY,t:Date.now(),zi:zi,held:false,wasPaused:story.paused,id:e.pointerId};z.setPointerCapture(e.pointerId);hold=setTimeout(function(){if(s){s.held=true;setPause(true)}},260)});
      z.addEventListener("pointermove",function(e){if(!s)return;var dy=e.clientY-s.y;if(dy>0&&Math.abs(dy)>Math.abs(e.clientX-s.x)){sImg.style.transform="translateY("+dy+"px)"}});
      z.addEventListener("pointerup",function(e){
        if(!s)return;clearTimeout(hold);var dx=e.clientX-s.x,dy=e.clientY-s.y,held=s.held,wasPaused=s.wasPaused,zz=s.zi;s=null;sImg.style.transform="";
        if(held){setPause(wasPaused);return}
        if(dy>110&&Math.abs(dy)>Math.abs(dx)){shutLayer(S);return}
        if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)){jumpPart(dx<0?1:-1);return}
        sShow(story.at+(zz?1:-1));
      });
      z.addEventListener("pointercancel",function(){clearTimeout(hold);if(s&&s.held)setPause(s.wasPaused);s=null;sImg.style.transform=""});
      z.addEventListener("click",function(e){if(e.detail===0)sShow(story.at+(zi?1:-1))}); // keyboard Enter or Space
    });
  })();
  document.addEventListener("visibilitychange",function(){if(document.hidden&&S.open)setPause(true)});

  /* ---------- Wire up openers ---------- */
  document.addEventListener("click",function(e){
    var play=e.target.closest("[data-play]");
    if(play){e.preventDefault();var part=play.getAttribute("data-play");story.open(null,part===""?null:+part);return}
    var fr=e.target.closest(".mem-frame button");
    if(fr){viewer.open(+fr.dataset.i,fr)}
  });
  // Shared links open straight to the photo.
  function fromHash(){if(location.hash==="#play"&&!S.open){history.replaceState(null,"",location.pathname);story.open();return}var m=location.hash.match(/^#p-(\d+)$/);if(m&&byN[m[1]]&&!V.open)viewer.open(byN[m[1]].i)}
  setTimeout(fromHash,60);window.addEventListener("hashchange",fromHash);
})();
