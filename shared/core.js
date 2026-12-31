/* Shared engine: scroll-to-swipe progress, music, video, confetti.
   Each site calls Show.start({ cards, render, colors, onStep }). */
(function () {
  const S = window.STORY, N = S.memories.length, base = "shared/";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const REST = 0.42; // share of each scroll step where the card holds still to be read

  function media(m) {
    const el = document.createElement("div");
    el.className = "media" + (m.photos && m.photos.length > 1 ? " pair" : "");
    if (m.video) {
      const v = document.createElement("video");
      Object.assign(v, { src: base + m.video, poster: base + m.poster, muted: true, loop: true, playsInline: true, preload: "auto" });
      v.setAttribute("aria-label", m.alt);
      v.style.objectPosition = m.focus;
      el.append(v);
    } else m.photos.forEach((p, k) => {
      const i = new Image();
      i.src = base + p; i.alt = k ? "" : m.alt; i.draggable = false;
      i.style.objectPosition = m.focus;
      el.append(i);
    });
    return el;
  }

  /* ---- music ---- */
  const audio = new Audio(base + "song.m4a");
  audio.loop = true; audio.preload = "auto"; audio.volume = 0.8;
  let soundBtn;
  const syncSound = () => {
    document.documentElement.classList.toggle("playing", !audio.paused);
    if (soundBtn) soundBtn.textContent = audio.paused ? "Play song" : "Pause song";
  };
  audio.addEventListener("play", syncSound);
  audio.addEventListener("pause", syncSound);
  const play = () => audio.play().catch(syncSound);

  /* ---- confetti ---- */
  let bits = [], canvas, ctx, running = false, last = 0, dpr = 1, colors = ["#fff"];
  function sizeCanvas() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
  }
  function burst(x, y, count, angle, spread, power) {
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - .5) * spread, v = power * (.35 + Math.random() * .75);
      bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 6 + Math.random() * 7, h: 9 + Math.random() * 8,
        r: Math.random() * 6.3, vr: (Math.random() - .5) * 9, f: Math.random() * 6.3, vf: 5 + Math.random() * 9,
        c: colors[i % colors.length], round: Math.random() < .25, sway: Math.random() * 6.3 });
    }
    if (!running) { running = true; last = performance.now(); requestAnimationFrame(tickBits); }
  }
  function tickBits(t) {
    const dt = Math.min((t - last) / 1000, .04); last = t;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    bits = bits.filter(b => b.y < innerHeight + 30);
    for (const b of bits) {
      const drag = Math.exp(-1.7 * dt);
      b.vx *= drag; b.vy = b.vy * drag + 420 * dt;
      b.sway += 2.4 * dt; b.x += (b.vx + Math.sin(b.sway) * 34) * dt; b.y += b.vy * dt;
      b.r += b.vr * dt; b.f += b.vf * dt;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.scale(1, Math.cos(b.f)); ctx.fillStyle = b.c;
      if (b.round) { ctx.beginPath(); ctx.arc(0, 0, b.w / 2, 0, 6.3); ctx.fill(); } else ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.restore();
    }
    if (bits.length) requestAnimationFrame(tickBits); else { running = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
  }
  let timers = [];
  function celebrate() {
    const w = innerWidth, h = innerHeight, p = Math.max(h, 700) * 1.9, up = -Math.PI / 2;
    if (calm) return burst(w / 2, -10, 40, Math.PI / 2, 3, 200);
    burst(w / 2, h * .55, 150, up, 6.3, p * .55);
    burst(0, h, 90, up + .42, .7, p); burst(w, h, 90, up - .42, .7, p);
    timers.push(setTimeout(() => { burst(0, h, 70, up + .3, .8, p); burst(w, h, 70, up - .3, .8, p); }, 700));
    timers.push(setTimeout(() => burst(w / 2, h, 120, up, 1.3, p), 1500));
  }

  function start(o) {
    colors = o.colors;
    history.scrollRestoration = "manual"; scrollTo(0, 0);
    document.documentElement.classList.add("locked");
    const track = $(".track"), gate = $(".gate");
    track.style.height = (N + 1) * 100 + "vh";
    canvas = document.createElement("canvas"); canvas.id = "confetti"; canvas.setAttribute("aria-hidden", "true");
    ctx = canvas.getContext("2d"); document.body.append(canvas); sizeCanvas();

    soundBtn = document.createElement("button"); soundBtn.className = "sound"; soundBtn.type = "button";
    soundBtn.onclick = () => audio.paused ? play() : audio.pause();
    document.body.append(soundBtn); syncSound();

    play(); // works where the browser allows it; otherwise the opening tap starts it
    $(".gate button").onclick = () => {
      play(); gate.classList.add("open"); gate.inert = true;
      document.documentElement.classList.remove("locked");
    };

    const span = () => (track.offsetHeight - innerHeight) / N;
    const target = () => clamp(scrollY / span(), 0, N);
    const shaped = raw => { // hold, then swipe
      const i = Math.min(Math.floor(raw), N - 1), f = raw - i;
      const e = clamp((f - REST / 2) / (1 - REST));
      return i + e * e * (3 - 2 * e);
    };
    const goTo = i => scrollTo({ top: Math.round(clamp(i, 0, N) * span()), behavior: calm ? "auto" : "smooth" });

    let cur = 0, step = -1, fired = false;
    function draw() {
      const p = shaped(cur), now = Math.round(p);
      o.cards.forEach((c, i) => {
        if (calm) { const on = i === now; c.style.opacity = on ? 1 : 0; o.render(c, i, on ? 0 : -1, on ? i : p, true); if (!on) c.style.visibility = "hidden"; else c.style.visibility = "visible"; }
        else o.render(c, i, p - i, p, false);
      });
      if (now !== step) {
        step = now;
        o.cards.forEach((c, i) => c.setAttribute("aria-hidden", i !== now));
        document.querySelectorAll("video").forEach(v => v.closest("[data-i]").dataset.i == now ? v.play().catch(() => {}) : v.pause());
        $(".finale").inert = now !== N;
        document.documentElement.classList.toggle("ended", now === N);
        o.onStep && o.onStep(now);
      }
      if (p > N - .06 && !fired) { fired = true; celebrate(); }
      if (p < N - .6 && fired) { fired = false; timers.forEach(clearTimeout); timers = []; }
    }
    (function loop() {
      const t = target(), d = t - cur;
      if (Math.abs(d) > .0004) { cur += calm ? d : d * .16; if (Math.abs(t - cur) <= .0004) cur = t; draw(); }
      requestAnimationFrame(loop);
    })();
    draw();
    addEventListener("resize", () => { sizeCanvas(); draw(); });

    addEventListener("keydown", e => {
      if (document.documentElement.classList.contains("locked")) return;
      const k = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[e.key];
      if (k) { e.preventDefault(); goTo(Math.round(target()) + k); }
    });
    let tx, ty, from; // sideways swipes work too
    addEventListener("touchstart", e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; from = Math.round(target()); }, { passive: true });
    addEventListener("touchend", e => {
      if (document.documentElement.classList.contains("locked")) return;
      const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) goTo(from + (dx < 0 ? 1 : -1));
    }, { passive: true });

    $(".more").onclick = celebrate;
    $(".again").onclick = () => goTo(0);
  }

  /* fill any element marked data-t="finale.title" etc. from memories.js */
  document.querySelectorAll("[data-t]").forEach(e => { e.textContent = e.dataset.t.split(".").reduce((a, k) => a[k], S); });
  window.Show = { start, media, clamp, N, memories: S.memories, calm };
})();
