/* OffScript shared behaviour: sheets, the email list, the footer logo, back to top.
   Runs on every OffScript page and, through the Worker, on every event page. No dependencies. */
(function () {
  if (window.OffScriptUI) return;
  var doc = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  doc.classList.add("js");


  /* ---------- Shared sheet and page scroll controller ---------- */
  var closeTimers=new WeakMap(),sheetOpeners=new WeakMap(),lockedY=null,savedStyles=null;
  function syncScrollLock(){
    var modal=!!document.querySelector("dialog[open]"),body=document.body;
    if(modal&&lockedY===null){
      lockedY=window.scrollY;
      savedStyles={htmlOverflow:doc.style.overflow,htmlOverscroll:doc.style.overscrollBehavior,
        position:body.style.position,top:body.style.top,left:body.style.left,
        right:body.style.right,width:body.style.width,overflow:body.style.overflow};
      doc.style.overflow="hidden";doc.style.overscrollBehavior="none";
      body.style.position="fixed";body.style.top="-"+lockedY+"px";
      body.style.left="0";body.style.right="0";body.style.width="100%";
      body.style.overflow="hidden";body.classList.add("os-scroll-locked");
    }else if(!modal&&lockedY!==null){
      var y=lockedY,p=savedStyles;lockedY=null;savedStyles=null;
      doc.style.overflow=p.htmlOverflow;doc.style.overscrollBehavior=p.htmlOverscroll;
      body.style.position=p.position;body.style.top=p.top;body.style.left=p.left;
      body.style.right=p.right;body.style.width=p.width;body.style.overflow=p.overflow;
      body.classList.remove("os-scroll-locked");
      window.scrollTo({top:y,behavior:"instant"});
    }
  }
  new MutationObserver(syncScrollLock).observe(document.body,{subtree:true,attributes:true,attributeFilter:["open"]});
  function cancelClose(d){var t=closeTimers.get(d);if(t){clearTimeout(t);closeTimers.delete(d);}}
  function openSheet(dialog,opener){
    if(!dialog||typeof dialog.showModal!=="function")return false;
    cancelClose(dialog);
    if(dialog.open){dialog.classList.add("is-open");syncScrollLock();return true;}
    [].slice.call(document.querySelectorAll("dialog[open]")).forEach(function(d){
      if(d!==dialog){cancelClose(d);d.classList.remove("is-open");d.close();}
    });
    sheetOpeners.set(dialog,opener||document.activeElement);
    try{dialog.showModal();}catch(e){syncScrollLock();return false;}
    syncScrollLock();
    if(!dialog.hasAttribute("tabindex"))dialog.setAttribute("tabindex","-1");
    dialog.focus({preventScroll:true});document.body.classList.add("os-sheet-open");
    requestAnimationFrame(function(){if(dialog.open)requestAnimationFrame(function(){if(dialog.open)dialog.classList.add("is-open");});});
    dialog.dispatchEvent(new Event("os:open"));return true;
  }
  function closeSheet(dialog){
    if(!dialog||!dialog.open)return;
    cancelClose(dialog);dialog.classList.remove("is-open");
    function finish(){
      closeTimers.delete(dialog);
      if(!dialog.open||dialog.classList.contains("is-open"))return;
      dialog.close();document.body.classList.toggle("os-sheet-open",!!document.querySelector("dialog.os-sheet[open]"));
      syncScrollLock();
      var opener=sheetOpeners.get(dialog);sheetOpeners.delete(dialog);
      if(opener&&opener.isConnected&&opener.getClientRects().length)opener.focus({preventScroll:true});
    }
    if(reduce.matches)finish();else closeTimers.set(dialog,setTimeout(finish,240));
  }
  function wireSheet(dialog){
    if(!dialog||dialog.dataset.wired)return;
    dialog.dataset.wired="1";
    dialog.addEventListener("close",function(){cancelClose(dialog);dialog.classList.remove("is-open");syncScrollLock();});
    dialog.addEventListener("cancel",function(e){e.preventDefault();closeSheet(dialog);});
    dialog.addEventListener("click",function(e){if(e.target===dialog||e.target.closest("[data-os-close]"))closeSheet(dialog);});
    /* Only the grip may dismiss a phone sheet. Form contents remain scrollable. */
    var card=dialog.querySelector(".os-sheet-card"),grip=card&&card.querySelector(".os-sheet-grip"),y0=null,dy=0;
    if(grip){
      grip.addEventListener("touchstart",function(e){if(innerWidth<=640&&e.touches.length===1){y0=e.touches[0].clientY;dy=0;}},{passive:true});
      grip.addEventListener("touchmove",function(e){
        if(y0===null||e.touches.length!==1)return;
        dy=Math.max(0,e.touches[0].clientY-y0);
        if(dy>8){e.preventDefault();card.style.transition="none";card.style.transform="translateY("+dy+"px)";}
      },{passive:false});
      function finishDrag(){
        if(y0===null)return;
        card.style.transition="";card.style.transform="";
        if(dy>110)closeSheet(dialog);y0=null;dy=0;
      }
      grip.addEventListener("touchend",finishDrag);
      grip.addEventListener("touchcancel",finishDrag);
    }
  }

  /* ---------- The email list ---------- */
  var listSheet = document.getElementById("os-list");
  wireSheet(listSheet);
  var status = null;
  function listStatus() {
    if (!status) status = fetch("/api/list-status", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : { open: false }; })
      .then(function (d) { return !!d.open; }, function () { return false; });
    return status;
  }
  function bindSignup(form) {
    if (form.dataset.bound) return;
    form.dataset.bound = "1";
    var email = form.querySelector('[name="email"]'), consent = form.querySelector('[name="consent"]');
    var trap = form.querySelector('[name="company"]'), msg = form.querySelector(".os-msg,.form-msg");
    var submit = form.querySelector('button[type="submit"]'), label = submit && (submit.querySelector("span") || submit.firstChild);
    function say(text, kind) { if (!msg) return; msg.textContent = text; msg.className = msg.className.split(" ")[0] + (kind ? " is-" + kind : ""); }
    listStatus().then(function (open) {
      if (open) return;
      email.disabled = true; submit.disabled = true; if (consent) consent.disabled = true;
      form.classList.add("is-closed");
      say("The list isn't open just yet. Please check back soon.", "note");
    });
    email.addEventListener("input", function () { if (email.getAttribute("aria-invalid")) { email.removeAttribute("aria-invalid"); say(""); } });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (trap && trap.value) return;
      var value = email.value.trim();
      if (!value || !email.checkValidity()) {
        email.setAttribute("aria-invalid", "true");
        say(value ? "That email does not look right. Try name@example.com." : "Enter your email to get on the list.", "error");
        email.focus(); return;
      }
      if (consent && !consent.checked) { say("Tick the box if you'd like to receive event emails.", "error"); consent.focus(); return; }
      submit.disabled = true;
      var original = label.textContent; label.textContent = "Saving";
      say("");
      fetch("/api/subscribe", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: value, source: form.getAttribute("data-source") || "offscriptgh-home", consent: !!(consent && consent.checked), company: trap ? trap.value : "" })
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (reply) {
          if (r.ok) {
            form.classList.add("is-done");
            document.dispatchEvent(new CustomEvent("offscript:signup-success"));
            say(reply.message || "Check your inbox to confirm your email.", "ok");
            stamp(form);
            /* Every other copy of the form on the page shows the same result. */
            [].slice.call(document.querySelectorAll("form[data-signup]")).forEach(function (f) { if (f !== form) { f.classList.add("is-done"); var m = f.querySelector(".os-msg,.form-msg"); if (m) { m.textContent = reply.message || "Check your inbox to confirm your email."; m.className = m.className.split(" ")[0] + " is-ok"; } } });
          } else if (r.status === 429) say(reply.error || "Too many attempts. Try later.", "error");
          else say(reply.error || "We couldn't save your email right now. Please try again.", "error");
        });
      }).catch(function () { say("You seem to be offline. Check your connection and try again.", "error"); })
        .then(function () { submit.disabled = false; label.textContent = original; });
    });
  }
  /* "Pitch accepted." — prop 07 from the night — lands on the card. Only where the prop is on the page. */
  function stamp(form) {
    if (!document.getElementById("prop-7")) return;
    var host = form.closest(".os-sheet-card,.next-card");
    if (!host || host.querySelector(".os-stamp")) return;
    var s = document.createElement("span");
    s.className = "os-stamp"; s.setAttribute("aria-hidden", "true");
    s.innerHTML = '<svg viewBox="0 0 720 480" focusable="false"><use href="#prop-7"/></svg>';
    if (host.classList.contains("next-card")) host.appendChild(s); else form.appendChild(s);
  }
  [].slice.call(document.querySelectorAll("form[data-signup]")).forEach(bindSignup);

  /* Every "get on the list" link opens the list where you are. On the home page, when the sign-up card
     is already on screen, the card itself takes focus instead of a sheet covering it. */
  function cardInView(card) {
    if (!card) return false;
    var r = card.getBoundingClientRect();
    return r.top >= 40 && r.bottom <= window.innerHeight + 4 && r.width > 0;
  }
  function openList(opener) {
    var card = document.getElementById("list"), field = card && card.querySelector('[name="email"]');
    if (card && cardInView(card)) {
      /* An open modal menu makes the inline form inert. Close it before moving focus. */
      var activeMenu = document.getElementById("site-menu");
      if (activeMenu && activeMenu.open) activeMenu.close();
      card.classList.remove("is-nudged"); void card.offsetWidth; card.classList.add("is-nudged");
      if (field && !field.disabled) field.focus({ preventScroll: true }); else card.focus({ preventScroll: true });
      return true;
    }
    if (!listSheet) return false;
    var ok = openSheet(listSheet, opener);
    if (ok) setTimeout(function () {
      var f = listSheet.querySelector('[name="email"]');
      /* Phones: no keyboard jump on open; the sheet is the cue. Larger screens: ready to type. */
      if (window.innerWidth > 640 && f && !f.disabled) f.focus({ preventScroll: true });
      else listSheet.focus({ preventScroll: true });
    }, reduce.matches ? 0 : 60);
    return ok;
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest('[data-os-list],[data-focus-signup],a[href="/#list"],a[href="#list"]');
    if (!a || e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (openList(a)) e.preventDefault();
  });


  /* Keep deliberate section navigation smooth without animating browser history restoration.
     Modal-menu links stay with their own close-and-navigate logic. */
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (document.querySelector("dialog[open]")) return;
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || a.hasAttribute("data-os-top")) return;
    var hash = a.getAttribute("href");
    if (!hash || hash.length < 2) return;
    var id;
    try { id = decodeURIComponent(hash.slice(1)); } catch (err) { return; }
    var target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    if (location.hash !== hash) history.pushState(null, "", hash);
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: reduce.matches ? "instant" : "smooth", block: "start" });
  });

  /* ---------- Back to top ---------- */
  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-os-top]");
    if (!a) return;
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: reduce.matches ? "auto" : "smooth" });
    var target = document.querySelector("main,#main") || document.body;
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    setTimeout(function () { target.focus({ preventScroll: true }); }, reduce.matches ? 0 : 500);
  });

  /* ---------- The footer logo ---------- */
  [].slice.call(document.querySelectorAll("[data-osf-logo]")).forEach(function (logo) {
    var glyphs = [].slice.call(logo.querySelectorAll(".osf-g"));
    var centres = [], raf = 0, px = 0, py = 0, flipped = false;
    function settle() { logo.classList.add("is-settled"); }
    if ("IntersectionObserver" in window && !reduce.matches) {
      var io = new IntersectionObserver(function (en) {
        if (!en[0].isIntersecting) return;
        logo.classList.add("is-in"); io.disconnect();
        setTimeout(settle, 1300);
      }, { threshold: 0.4 });
      io.observe(logo);
    } else { logo.classList.add("is-in"); settle(); }
    if (reduce.matches) return;
    function measure() {
      centres = glyphs.map(function (g) { var b = g.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, Math.max(b.width, b.height)]; });
    }
    function paint() {
      raf = 0;
      var size = logo.getBoundingClientRect().height || 1;
      glyphs.forEach(function (g, i) {
        var c = centres[i], dx = px - c[0], dy = py - c[1], d = Math.sqrt(dx * dx + dy * dy);
        var pull = Math.max(0, 1 - d / (size * 0.42));
        g.style.setProperty("--ty", (-pull * size * 0.07).toFixed(2) + "px");
        g.style.setProperty("--rot", (pull * (dx > 0 ? -6 : 6)).toFixed(2) + "deg");
        g.style.setProperty("--sc", (1 + pull * 0.08).toFixed(3));
        g.classList.toggle("is-hot", pull > 0.55);
        g.classList.toggle("is-warm", pull > 0.2 && pull <= 0.55);
      });
    }
    function reset() {
      glyphs.forEach(function (g) { g.style.removeProperty("--ty"); g.style.removeProperty("--rot"); g.style.removeProperty("--sc"); g.classList.remove("is-hot", "is-warm"); });
      flipped = false;
    }
    logo.addEventListener("pointerenter", function (e) {
      if (e.pointerType !== "mouse") return;
      measure();
      if (!flipped) { flipped = true; logo.classList.remove("is-flip"); void logo.offsetWidth; logo.classList.add("is-flip"); }
      var foot = logo.closest(".osf"); if (foot) foot.dispatchEvent(new CustomEvent("osf:energy"));
    });
    logo.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse" || !logo.classList.contains("is-settled")) return;
      px = e.clientX; py = e.clientY;
      if (!raf) raf = requestAnimationFrame(paint);
    });
    logo.addEventListener("pointerleave", reset);
    /* First touch follows the logo's normal link while playing a decorative wave. */
    logo.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse") return;
      logo.classList.remove("is-wave"); void logo.offsetWidth; logo.classList.add("is-wave");
    }, { passive: true });
    logo.addEventListener("animationend", function (e) {
      if (e.target === glyphs[glyphs.length - 1]) logo.classList.remove("is-wave");
      if (e.target === glyphs[2]) logo.classList.remove("is-flip", "is-nod");
    });
    /* When the tagline ties its knot, the flipped f nods back. */
    var home = logo.closest(".osf");
    if (home) home.addEventListener("osf:tied", function () {
      if (!logo.classList.contains("is-settled")) return;
      logo.classList.remove("is-nod"); void logo.offsetWidth; logo.classList.add("is-nod");
    });
  });

  /* ---------- The footer tagline: "Beyond the usual. Into connection." ----------
     Act 1: letters near the pointer drift off the baseline and the red pen strikes out "usual".
     Act 2: the pen rings "connection" and a thread ties its two o's. Touch: a tap plays both acts.
     Screen readers get the plain sentence; the animated copy is hidden from them. */
  [].slice.call(document.querySelectorAll(".osf-tag")).forEach(function (tag) {
    if (reduce.matches || tag.classList.contains("is-live")) return;
    var foot = tag.closest(".osf");
    var plain = [].map.call(tag.childNodes, function (x) { return x.nodeType === 3 ? x.textContent : " "; }).join("").replace(/\s+/g, " ").trim();
    if (!/beyond the usual/i.test(plain) || !/into connection/i.test(plain)) return;
    var SVG = "http://www.w3.org/2000/svg", n = 0;
    function el(name, cls) { var x = document.createElement(name); if (cls) x.className = cls; return x; }
    function pen(cls, viewBox, d) {
      var svg = document.createElementNS(SVG, "svg"), path = document.createElementNS(SVG, "path");
      svg.setAttribute("class", "osf-pen " + cls); svg.setAttribute("viewBox", viewBox);
      svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
      path.setAttribute("pathLength", "1"); path.setAttribute("d", d); svg.appendChild(path); return svg;
    }
    function word(text, cls) {
      var w = el("span", "osf-w" + (cls ? " " + cls : ""));
      text.split("").forEach(function (ch) { var l = el("span", "osf-l"); l.textContent = ch; l.style.setProperty("--i", n++); w.appendChild(l); });
      return w;
    }
    function line(cls, parts) {
      var ln = el("span", "osf-tl " + cls);
      parts.forEach(function (p, i) { if (i) ln.appendChild(document.createTextNode(" ")); ln.appendChild(p); });
      return ln;
    }
    var usual = word("usual.", "osf-w--usual");
    usual.appendChild(pen("osf-pen--strike", "0 0 200 40", "M4 26C30 14 52 30 78 18s50 12 74 0 38 10 44 4M10 20C48 24 96 12 190 22"));
    var conn = word("connection.", "osf-w--conn");
    var os = [].slice.call(conn.querySelectorAll(".osf-l")).filter(function (l) { return l.textContent === "o"; });
    os.forEach(function (o) { o.classList.add("osf-l--o"); });
    conn.appendChild(pen("osf-pen--ring", "0 0 300 120", "M24 64C30 30 104 12 168 13s124 20 120 52c-4 32-82 46-150 44C66 107 12 94 16 62 20 36 70 24 112 20"));
    var thread = pen("osf-pen--thread", "0 0 100 30", "M2 2C22 30 78 30 98 2");
    var knot = el("span", "osf-knot");
    conn.appendChild(thread); conn.appendChild(knot);
    var live = el("span"); live.setAttribute("aria-hidden", "true");
    live.appendChild(line("osf-tl--1", [word("Beyond"), word("the"), usual]));
    live.appendChild(line("osf-tl--2", [word("Into"), conn]));
    var said = el("span", "os-visually-hidden"); said.textContent = plain;
    tag.textContent = ""; tag.appendChild(said); tag.appendChild(live); tag.classList.add("is-live");
    var letters = [].slice.call(live.querySelectorAll(".osf-l"));
    var lastFirst = [].slice.call(live.querySelectorAll(".osf-tl--1 .osf-l")).pop();

    /* Place the thread between the two o's (after fonts load and on resize). */
    function placeThread() {
      if (os.length < 2) return;
      var a = os[0].offsetLeft + os[0].offsetWidth / 2, b = os[os.length - 1].offsetLeft + os[os.length - 1].offsetWidth / 2;
      thread.style.left = a + "px"; thread.style.width = (b - a) + "px";
      knot.style.left = ((a + b) / 2) + "px";
    }
    placeThread();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeThread);
    window.addEventListener("resize", placeThread);

    var centres = [], raf = 0, px = 0, py = 0, tied = false, timer = 0;
    function measure() {
      centres = letters.map(function (l) { var b = l.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    }
    function paint() {
      raf = 0;
      var size = tag.getBoundingClientRect().height || 1;
      letters.forEach(function (l, i) {
        if (l.closest(".osf-w--usual") && tag.classList.contains("is-off")) { ["--lx", "--ly", "--lr"].forEach(function (v) { l.style.removeProperty(v); }); l.classList.remove("is-hot", "is-warm"); return; }
        var c = centres[i], dx = px - c[0], dy = py - c[1], d = Math.sqrt(dx * dx + dy * dy);
        var pull = Math.max(0, 1 - d / (size * 0.75));
        var side = i % 2 ? 1 : -1;
        /* Off script: each letter leaves the line its own way, away from the pointer. */
        l.style.setProperty("--ly", (-pull * size * (0.14 + (i % 3) * 0.05)).toFixed(2) + "px");
        l.style.setProperty("--lx", (pull * (dx > 0 ? -1 : 1) * size * 0.05).toFixed(2) + "px");
        l.style.setProperty("--lr", (pull * side * 11).toFixed(2) + "deg");
        l.classList.toggle("is-hot", pull > 0.6);
        l.classList.toggle("is-warm", pull > 0.25 && pull <= 0.6);
      });
    }
    function calm() {
      letters.forEach(function (l) { ["--lx", "--ly", "--lr"].forEach(function (v) { l.style.removeProperty(v); }); l.classList.remove("is-hot", "is-warm"); });
    }
    function tie() {
      if (tied) return; tied = true;
      tag.classList.add("is-tied");
      setTimeout(function () { if (tied && foot) foot.dispatchEvent(new CustomEvent("osf:tied")); }, 650);
    }
    function untie() { tied = false; tag.classList.remove("is-off", "is-tied"); }
    function play(hold) {
      clearTimeout(timer); calm();
      tag.classList.add("is-off");
      setTimeout(tie, 520);
      timer = setTimeout(untie, hold);
    }

    tag.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") { clearTimeout(timer); measure(); } });
    tag.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse") return;
      px = e.clientX; py = e.clientY;
      if (!centres.length) measure();
      var r = tag.getBoundingClientRect(), onFirst = py < r.top + r.height / 2;
      if (onFirst) tag.classList.add("is-off");
      else { tag.classList.add("is-off"); tie(); }
      if (!raf) raf = requestAnimationFrame(paint);
    });
    tag.addEventListener("pointerleave", function (e) {
      if (e.pointerType !== "mouse") return;
      calm(); clearTimeout(timer); timer = setTimeout(untie, 900);
    });
    tag.addEventListener("pointerdown", function (e) { if (e.pointerType !== "mouse") play(2600); }, { passive: true });
    window.addEventListener("scroll", function () { centres = []; }, { passive: true });

    /* The logo hands its energy to the first line. */
    if (foot) foot.addEventListener("osf:energy", function () {
      tag.classList.remove("is-ripple"); void tag.offsetWidth; tag.classList.add("is-ripple");
    });
    tag.addEventListener("animationend", function (e) { if (e.target === lastFirst) tag.classList.remove("is-ripple"); });

    /* First time the footer comes into view, after the logo has risen: one short performance. */
    if ("IntersectionObserver" in window) {
      var seen = new IntersectionObserver(function (en) {
        if (!en[0].isIntersecting) return; seen.disconnect();
        setTimeout(function () { if (!tag.matches(":hover")) play(2200); }, 1500);
      }, { threshold: 0.6 });
      seen.observe(tag);
    }
  });

  window.OffScriptUI = { openSheet: openSheet, closeSheet: closeSheet, wireSheet: wireSheet, openList: openList, bindSignup: bindSignup };
})();

/* OffScript shared behaviour: header, menu, list links, reveals, motion control.
   Built into every OffScript page. No dependencies. */
(function () {
  var doc = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  doc.classList.add("js");

  /* Current page in the navigation. */
  var page = document.body.getAttribute("data-page");
  if (page) document.querySelectorAll('[data-nav="' + page + '"]').forEach(function (a) { a.setAttribute("aria-current", "page"); });

  /* Header: always there (it never hides while you read), a little more compact after the first scroll,
     with a thin red line that shows how far down the page you are. */
  var header = document.querySelector("[data-site-header]");
  var progress = header && header.querySelector(".scroll-progress");
  var ticking = false;
  function onScroll() {
    ticking = false;
    var y = window.scrollY, max = doc.scrollHeight - window.innerHeight;
    if (header) header.classList.toggle("is-scrolled", y > 8);
    if (progress) progress.style.transform = "scaleX(" + (max > 0 ? Math.min(1, y / max) : 0) + ")";
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  /* Coming back with the browser's Back button restores the page from memory: refresh its state. */
  window.addEventListener("pageshow", function () { onScroll(); window.dispatchEvent(new Event("offscript:return")); });
  onScroll();

  /* Menu sheet: a native modal dialog, so focus stays inside and Escape closes it. */
  var menuBtn = document.querySelector(".menu-btn"), menu = document.getElementById("site-menu");
  function closeMenu(restore) {
    if (!menu || !menu.open) return;
    menu.classList.remove("is-open");
    menuBtn.setAttribute("aria-expanded", "false");
    document.body.classList.remove("menu-open");
    var done = function () { if (menu.open) menu.close(); if (restore !== false) menuBtn.focus(); };
    if (reduce.matches) done(); else setTimeout(done, 180);
  }
  if (menuBtn && menu && typeof menu.showModal === "function") {
    menuBtn.addEventListener("click", function () {
      if (menu.open) { closeMenu(); return; }
      menu.showModal();
      /* Focus the sheet itself, not the first link, so no focus ring is drawn around the logo on open.
         Tab still moves straight into the links. */
      menu.focus({ preventScroll: true });
      requestAnimationFrame(function () { menu.classList.add("is-open"); });
      menuBtn.setAttribute("aria-expanded", "true");
      document.body.classList.add("menu-open");
    });
    menu.querySelector(".menu-close").addEventListener("click", function () { closeMenu(); });
    /* Another sheet can close the menu; keep the button and page in step. */
    menu.addEventListener("close", function () { menu.classList.remove("is-open"); menuBtn.setAttribute("aria-expanded", "false"); document.body.classList.remove("menu-open"); });
    menu.addEventListener("cancel", function (e) { e.preventDefault(); closeMenu(); });
    menu.addEventListener("click", function (e) {
      if (e.target === menu) closeMenu();
      else if (e.target.closest("a") && !e.target.closest("[data-os-list],[data-os-board]")) closeMenu(false);
    });
    window.matchMedia("(min-width: 901px)").addEventListener("change", function (m) { if (m.matches) closeMenu(false); });
  }

  var UI = window.OffScriptUI;

  /* Connection Board: opens right here. The form starts loading the moment you show interest
     (hover, focus, touch) or when a board button scrolls near, so it is usually ready on open. */
  var board = document.getElementById("os-board");
  if (UI && board) {
    UI.wireSheet(board);
    var frame = board.querySelector("iframe"), started = false;
    function warm() {
      if (started) return;
      started = true;
      frame.addEventListener("load", function () { board.classList.add("is-ready"); });
      frame.src = frame.getAttribute("data-src");
    }
    var triggers = [].slice.call(document.querySelectorAll("[data-os-board]"));
    triggers.forEach(function (t) {
      ["pointerenter", "focus", "touchstart"].forEach(function (ev) { t.addEventListener(ev, warm, { passive: true }); });
    });
    if ("IntersectionObserver" in window) {
      var near = new IntersectionObserver(function (en) {
        if (en.some(function (x) { return x.isIntersecting; })) { near.disconnect(); (window.requestIdleCallback || setTimeout)(warm); }
      }, { rootMargin: "500px 0px" });
      triggers.forEach(function (t) { if (!t.closest("dialog")) near.observe(t); });
    }
    document.addEventListener("click", function (e) {
      var t = e.target.closest("[data-os-board]");
      if (!t || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      warm();
      if (UI.openSheet(board, t)) e.preventDefault();
    });
    if (location.hash === "#board") { warm(); UI.openSheet(board); }
  }

  /* Prop viewer: tap a prop to see it large, flip through the rest, then take it to the Prop Studio. */
  var viewer = document.getElementById("os-viewer");
  if (UI && viewer) {
    UI.wireSheet(viewer);
    var names = ["Hear me out.", "I'm the friend.", "Who's pitching me?", "My friend is a catch.", "Show me the green flags.", "I brought receipts.", "Pitch accepted.", "The jury is still out.", "I rest my case.", "Make your case."];
    var stage = viewer.querySelector("[data-viewer-stage]"), use = stage.querySelector("use");
    var nameEl = viewer.querySelector(".os-viewer-name"), countEl = viewer.querySelector("[data-viewer-count]"), go = viewer.querySelector("[data-viewer-go]");
    var list = [], at = 0;
    function propOf(a) { var m = /[?&]prop=(\d+)/.exec(a.getAttribute("href") || ""); return m ? Number(m[1]) : 0; }
    function show(i, dir) {
      at = (i + list.length) % list.length;
      var n = list[at];
      var apply = function () {
        use.setAttribute("href", "#prop-" + n);
        nameEl.textContent = names[n - 1];
        countEl.textContent = String(at + 1).padStart(2, "0") + " / " + String(list.length).padStart(2, "0");
        go.href = "/events/pitch-night-001/props.html?prop=" + n;
        stage.classList.remove("is-swapping");
      };
      if (!dir || reduce.matches) { apply(); return; }
      stage.style.setProperty("--dir", dir);
      stage.classList.add("is-swapping");
      setTimeout(apply, 160);
    }
    document.addEventListener("click", function (e) {
      var a = e.target.closest('a[href*="props.html?prop="]');
      if (!a || a.closest("dialog") || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (e.defaultPrevented) return;
      var n = propOf(a);
      if (!n || !document.getElementById("prop-" + n)) return;
      list = [];
      document.querySelectorAll('a[href*="props.html?prop="]').forEach(function (x) { var k = propOf(x); if (k && list.indexOf(k) < 0 && document.getElementById("prop-" + k)) list.push(k); });
      list.sort(function (p, q) { return p - q; });
      e.preventDefault();
      show(list.indexOf(n));
      UI.openSheet(viewer, a);
    });
    viewer.querySelectorAll("[data-viewer-step]").forEach(function (b) {
      b.addEventListener("click", function () { var d = Number(b.getAttribute("data-viewer-step")); show(at + d, d); });
    });
    viewer.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") show(at + 1, 1); else if (e.key === "ArrowLeft") show(at - 1, -1);
    });
    var sx = null;
    stage.addEventListener("pointerdown", function (e) { sx = e.clientX; });
    stage.addEventListener("pointerup", function (e) { if (sx === null) return; var dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 40) show(at + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); });
  }

  /* Gentle entrances. Content is visible without JavaScript and with reduced motion. */
  var reveals = document.querySelectorAll("[data-reveal]");
  if ("IntersectionObserver" in window && !reduce.matches) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    reveals.forEach(function (el) { io.observe(el); });
  } else reveals.forEach(function (el) { el.classList.add("is-in"); });

  /* Looping rails: duplicate the items once so the loop is seamless. The copy is hidden from assistive tech. */
  if (!reduce.matches) document.querySelectorAll("[data-loop]").forEach(function (track) {
    [].slice.call(track.children).forEach(function (li) {
      var copy = li.cloneNode(true);
      copy.setAttribute("aria-hidden", "true");
      copy.querySelectorAll("a,button").forEach(function (el) { el.tabIndex = -1; });
      track.appendChild(copy);
    });
    track.classList.add("is-looping");
  });

  /* One switch pauses every looping animation on the page (WCAG 2.2.2). */
  var toggles = document.querySelectorAll("[data-motion-toggle]");
  function setPaused(paused) {
    doc.classList.toggle("motion-paused", paused);
    toggles.forEach(function (b) {
      b.setAttribute("aria-pressed", String(paused));
      b.querySelector("use").setAttribute("href", paused ? "#i-play" : "#i-pause");
      b.querySelector(".visually-hidden").textContent = paused ? "Play moving text" : "Pause moving text";
    });
    try { localStorage.setItem("offscript-motion-paused", paused ? "1" : "0"); } catch (e) {}
    document.dispatchEvent(new Event("offscript:motionchange"));
  }
  toggles.forEach(function (b) { b.addEventListener("click", function () { setPaused(b.getAttribute("aria-pressed") !== "true"); }); });
  try { if (localStorage.getItem("offscript-motion-paused") === "1") setPaused(true); } catch (e) {}

  /* Only warm Pitch Night when a visitor shows navigation intent and data saving is off. */
  (function(){
    var warmed=false,target="/events/pitch-night-001/";
    function warm(){
      var net=navigator.connection||navigator.mozConnection||navigator.webkitConnection;
      if(warmed||location.pathname.indexOf(target)===0||document.hidden||net&&(net.saveData||/2g/.test(net.effectiveType||"")))return;
      warmed=true;
      var link=document.createElement("link");link.rel="prefetch";link.as="document";link.href=target;document.head.appendChild(link);
    }
    function intent(e){
      if(e.target.closest&&e.target.closest('a[href="/events/pitch-night-001/"]'))warm();
    }
    document.addEventListener("pointerover",intent,{passive:true});
    document.addEventListener("focusin",intent);
    document.addEventListener("touchstart",intent,{passive:true});
  })();

})();
