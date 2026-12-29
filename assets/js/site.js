(() => {
  "use strict";
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Theme */
  const themeBtn = $(".theme-btn");
  const themeColor = $('meta[name="theme-color"]');
  const syncTheme = () => {
    const light = root.dataset.theme === "light";
    themeBtn.setAttribute("aria-label", light ? "Switch to dark theme" : "Switch to light theme");
    themeColor.content = light ? "#f6f8fb" : "#0a0f1a";
  };
  themeBtn.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
    try { localStorage.setItem("theme", root.dataset.theme); } catch { /* storage blocked */ }
    syncTheme();
  });
  syncTheme();

  /* Mobile menu */
  const menuBtn = $(".menu-btn");
  const links = $(".nav-links");
  const setMenu = (open) => {
    links.classList.toggle("open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
  };
  menuBtn.addEventListener("click", () => setMenu(menuBtn.getAttribute("aria-expanded") !== "true"));
  links.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menuBtn.getAttribute("aria-expanded") === "true") { setMenu(false); menuBtn.focus(); }
  });

  /* Current section in the navigation */
  const navFor = new Map($$("a", links).map((a) => [a.hash.slice(1), a]));
  const spy = new IntersectionObserver((entries) => entries.forEach((e) => {
    const a = navFor.get(e.target.id);
    if (e.isIntersecting) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
  }), { rootMargin: "-45% 0px -54%" });
  navFor.forEach((_, id) => spy.observe(document.getElementById(id)));

  /* Scroll progress */
  const bar = $(".progress");
  let queued = false;
  const paintProgress = () => {
    queued = false;
    const max = root.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
  };
  addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(paintProgress); } }, { passive: true });

  /* Lay out the whole page on first interaction, so anchors and scroll positions are exact */
  const events = ["scroll", "pointermove", "pointerdown", "touchstart", "keydown"];
  const onFirst = (fn) => {
    const run = () => { events.forEach((n) => removeEventListener(n, run)); fn(); };
    events.forEach((n) => addEventListener(n, run, { passive: true }));
  };
  onFirst(() => root.classList.remove("lazy"));

  if (still) return;

  /* Hero graph: data pulses along the links */
  const graph = $(".graph");
  const svg = $("svg", graph);
  const move = $(".move", svg);
  let pulses = [];
  const buildPulses = () => { pulses = $$(".edge", svg).map((edge, i) => {
    const len = edge.getTotalLength();
    const points = Array.from({ length: 61 }, (_, k) => edge.getPointAtLength((len * k) / 60));
    const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    dot.setAttribute("r", "5");
    dot.setAttribute("class", "pulse");
    $(".pulses", svg).append(dot);
    const nodes = edge.dataset.link.split(" ").map((n) => $(`[data-node="${n}"]`, svg));
    return { dot, points, nodes, dur: 1500 + len * 5, offset: i * 0.37 };
  }); };
  let raf = 0, last = 0, clock = 0, onScreen = false, paused = false;
  const frame = (now) => {
    clock += Math.min(50, now - (last || now));
    last = now;
    const hot = new Set();
    for (const p of pulses) {
      // Travel out, then back: request and response
      const phase = (clock / p.dur + p.offset) % 2;
      const at = (phase < 1 ? phase : 2 - phase) * 60;
      const k = Math.min(59, Math.floor(at)), f = at - k, a = p.points[k], b = p.points[k + 1];
      p.dot.setAttribute("transform", `translate(${a.x + (b.x - a.x) * f} ${a.y + (b.y - a.y) * f})`);
      if (at < 5) hot.add(p.nodes[0]);
      if (at > 55) hot.add(p.nodes[1]);
    }
    for (const p of pulses) p.nodes.forEach((n) => n.classList.toggle("hot", hot.has(n)));
    raf = requestAnimationFrame(frame);
  };
  const run = () => {
    const go = onScreen && !paused;
    if (go && !raf) { last = 0; raf = requestAnimationFrame(frame); }
    if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  // Decorative, so wait until the page is loaded and the main thread is free
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
  const startGraph = () => idle(() => {
    buildPulses();
    new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; run(); }).observe(graph);
  });
  if (document.readyState === "complete") startGraph(); else addEventListener("load", startGraph, { once: true });
  const pauseBtn = $(".icon-btn", graph);
  pauseBtn.style.display = "grid";
  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.classList.toggle("paused", paused);
    pauseBtn.setAttribute("aria-label", paused ? "Play diagram animation" : "Pause diagram animation");
    run();
  });

  /* Impact numbers count up once */
  const counter = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    counter.unobserve(target);
    const to = Number(target.dataset.count);
    let start = 0;
    const step = (now) => {
      start = start || now;
      const t = Math.min(1, (now - start) / 1000);
      target.textContent = Math.round(to * (1 - (1 - t) ** 3));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }));
  $$("[data-count]").forEach((el) => counter.observe(el));

  /* Scroll motion needs GSAP, fetched on first interaction. Until then, or if it fails, content is simply visible. */
  const load = (src) => new Promise((ok, fail) => {
    const el = document.createElement("script");
    el.src = src; el.onload = ok; el.onerror = fail;
    document.head.append(el);
  });
  onFirst(() => {
    load("assets/js/vendor/gsap.min.js").then(() => load("assets/js/vendor/ScrollTrigger.min.js")).then(scrollMotion).catch(() => {});
  });

  function scrollMotion() {
    gsap.registerPlugin(ScrollTrigger);

    if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
      const x = gsap.quickTo(move, "x", { duration: 0.6, ease: "power2.out" });
      const y = gsap.quickTo(move, "y", { duration: 0.6, ease: "power2.out" });
      $(".hero").addEventListener("pointermove", (e) => {
        if (paused) return;
        x((e.clientX / innerWidth - 0.5) * 18);
        y((e.clientY / innerHeight - 0.5) * 18);
      });
    }

    const below = (el) => el.getBoundingClientRect().top > innerHeight * 0.92;
    const reveal = $$("[data-reveal]").filter(below);
    gsap.set(reveal, { opacity: 0, y: 16 });
    ScrollTrigger.batch(reveal, {
      start: "top 92%", once: true,
      onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 0.55, stagger: 0.08, ease: "power2.out", clearProps: "transform,opacity" }),
    });

    gsap.from(".timeline-line", {
      scaleY: 0, ease: "none",
      scrollTrigger: { trigger: ".timeline", start: "top 70%", end: "bottom 70%", scrub: 0.4 },
    });

    $$(".diagram svg").filter(below).forEach((d) => {
      const lines = $$(".d-hot", d);
      if (!lines.length) return;
      lines.forEach((l) => { const n = l.getTotalLength(); gsap.set(l, { strokeDasharray: n, strokeDashoffset: n }); });
      gsap.to(lines, {
        strokeDashoffset: 0, duration: 0.7, stagger: 0.12, ease: "power1.inOut",
        scrollTrigger: { trigger: d, start: "top 75%", once: true },
      });
    });

    $$("details").forEach((d) => d.addEventListener("toggle", () => ScrollTrigger.refresh()));
  }
})();
