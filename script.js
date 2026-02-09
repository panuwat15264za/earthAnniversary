const CONFIG = {
  holdDurationMs: 1600,
  afterFullDelayMs: 750,

  particlesCount: 44,
  sparkleCount: 18,

  bgmSrc: "assets/audio/lovethree.mp3",
  bgmStartVolume: 0.55,

  keepProgressOnRelease: true,
  decaySpeed: 0.8,

  videoMp4Src: "assets/video/video.mp4",
};

const heartBtn = document.getElementById("heartBtn");
const fillRect = document.getElementById("fillRect");
const pctEl = document.getElementById("pct");
const hintEl = document.getElementById("hint");
const musicToggle = document.getElementById("musicToggle");
const volume = document.getElementById("volume");
const bgm = document.getElementById("bgm");
const screen1 = document.getElementById("screen1");
const screen2 = document.getElementById("screen2");
const backToTop = document.getElementById("backToTop");
const localVideo = document.getElementById("localVideo");
const screen3 = document.getElementById("screen3");
const toScreen3 = document.getElementById("toScreen3");
const backToScreen2 = document.getElementById("backToScreen2");

let audioUnlocked = false;

if (CONFIG.bgmSrc) bgm.src = CONFIG.bgmSrc;
bgm.volume = CONFIG.bgmStartVolume;
volume.value = String(CONFIG.bgmStartVolume);
if (CONFIG.videoMp4Src) localVideo.src = CONFIG.videoMp4Src;

function setupAudioUnlock() {
  if (!CONFIG.bgmSrc) return;

  bgm.src = CONFIG.bgmSrc;
  bgm.loop = true;
  bgm.preload = "auto";
  bgm.volume = CONFIG.bgmStartVolume;
  volume.value = String(CONFIG.bgmStartVolume);

  musicToggle.textContent = "🔈 แตะเพื่อเปิดเสียง";

  const unlock = async () => {
    if (audioUnlocked) return;
    try {
      bgm.muted = false;
      bgm.volume = Number(volume.value);
      await bgm.play();
      audioUnlocked = true;
      musicToggle.textContent = "🔇 ปิดเพลง";
    } catch {
      musicToggle.textContent = "🔊 เปิดเพลง";
    }
  };

  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("touchstart", unlock, { once: true });
  window.addEventListener("click", unlock, { once: true });
}

window.addEventListener("load", setupAudioUnlock);

const clamp01 = (n) => Math.max(0, Math.min(1, n));
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);

let holding = false;
let startedAt = 0;
let rafId = 0;
let progress = 0;
let completed = false;

const HEART_D = `M100 172
C85 160 40 132 40 88
C40 62 58 46 78 46
C90 46 98 52 100 58
C102 52 110 46 122 46
C142 46 160 62 160 88
C160 132 115 160 100 172 Z`;

let areaCutY = null;
let totalArea = 0;

function buildHeartAreaMap() {
  const W = 200,
    H = 200;

  const off = document.createElement("canvas");
  off.width = W;
  off.height = H;
  const c = off.getContext("2d", { willReadFrequently: true });

  const heart = new Path2D(HEART_D);

  c.clearRect(0, 0, W, H);
  c.fillStyle = "#000";
  c.fill(heart);

  const img = c.getImageData(0, 0, W, H).data;

  const inside = new Uint8Array(W * H);
  let t = 0;
  for (let i = 0; i < W * H; i++) {
    const a = img[i * 4 + 3];
    if (a > 0) {
      inside[i] = 1;
      t++;
    }
  }
  totalArea = t;

  areaCutY = new Uint32Array(H + 1);
  for (let cutY = 0; cutY <= H; cutY++) {
    let acc = 0;
    for (let y = cutY; y < H; y++) {
      const row = y * W;
      for (let x = 0; x < W; x++) {
        acc += inside[row + x];
      }
    }
    areaCutY[cutY] = acc;
  }
}

function cutYForAreaRatio(ratio) {
  if (!areaCutY || !totalArea) return 200 * (1 - ratio);
  ratio = Math.max(0, Math.min(1, ratio));
  const target = Math.round(totalArea * ratio);

  let lo = 0,
    hi = 200;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (areaCutY[mid] >= target) lo = mid + 1;
    else hi = mid;
  }
  const cut = Math.max(0, Math.min(200, lo - 1));
  return cut;
}

buildHeartAreaMap();

function setProgress(p) {
  progress = clamp01(p);

  const cutY = cutYForAreaRatio(progress);

  const h = 200 - cutY;
  fillRect.setAttribute("y", String(cutY));
  fillRect.setAttribute("height", String(h));

  const pct = Math.round(progress * 100);
  pctEl.textContent = `${pct}%`;
}

async function tryPlayMusic() {
  if (!CONFIG.bgmSrc) return;

  try {
    bgm.muted = false;
    bgm.volume = Number(volume.value);
    await bgm.play();
    audioUnlocked = true;
    musicToggle.textContent = "🔇 ปิดเพลง";
  } catch {
    musicToggle.textContent = "🔈 แตะเพื่อเปิดเสียง";
  }
}

function onHoldStart() {
  if (completed) return;
  holding = true;

  startedAt = performance.now() - progress * CONFIG.holdDurationMs;

  hintEl.textContent = "อย่าปล่อยนะ… กำลังเติมหัวใจ 💗";
  tryPlayMusic();

  heartBtn.classList.remove("pulse");
  heartBtn.classList.add("is-holding");

  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(tick);
}

function onHoldEnd() {
  if (completed) return;
  holding = false;

  heartBtn.classList.remove("is-holding");
  if (!completed) heartBtn.classList.add("pulse");

  hintEl.textContent = "กดค้างที่หัวใจให้เต็มนะ…";

  cancelAnimationFrame(rafId);
  if (!CONFIG.keepProgressOnRelease && progress > 0) {
    rafId = requestAnimationFrame(decayTick);
  }
}

function tick(now) {
  if (!holding || completed) return;

  const elapsed = now - startedAt;
  const raw = elapsed / CONFIG.holdDurationMs;

  const p = clamp01(raw);
  setProgress(p);

  if (progress >= 1) {
    onCompleted();
    return;
  }
  rafId = requestAnimationFrame(tick);
}

function decayTick() {
  if (holding || completed) return;
  const next = progress - 0.016 * CONFIG.decaySpeed;
  setProgress(next);
  if (progress > 0) rafId = requestAnimationFrame(decayTick);
}

function onCompleted() {
  completed = true;
  holding = false;
  cancelAnimationFrame(rafId);
  setProgress(1);

  hintEl.textContent = "เต็มแล้ววว! 💖";
  heartBtn.classList.remove("pulse");
  heartBtn.classList.add("pop");

  burstPremiumFromElement(heartBtn);

  setTimeout(() => {
    goToScreen2();
  }, CONFIG.afterFullDelayMs);
}

heartBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  try {
    heartBtn.setPointerCapture(e.pointerId);
  } catch {}
  onHoldStart();
});

heartBtn.addEventListener("pointerup", (e) => {
  e.preventDefault();
  onHoldEnd();
});
heartBtn.addEventListener("pointercancel", (e) => {
  e.preventDefault();
  onHoldEnd();
});
heartBtn.addEventListener("pointerleave", () => {
  if (holding) onHoldEnd();
});

musicToggle.addEventListener("click", async () => {
  if (!CONFIG.bgmSrc) {
    musicToggle.textContent = "❌ ยังไม่ได้ใส่เพลง";
    return;
  }

  if (bgm.paused) {
    try {
      bgm.muted = false;
      bgm.volume = Number(volume.value);
      await bgm.play();
      audioUnlocked = true;
      musicToggle.textContent = "🔇 ปิดเพลง";
    } catch {
      musicToggle.textContent = "🔊 เปิดเพลง";
    }
  } else {
    bgm.pause();
    musicToggle.textContent = "🔊 เปิดเพลง";
  }
});

volume.addEventListener("input", () => {
  bgm.volume = Number(volume.value);
});

function goToScreen2() {
  document.body.style.overflow = "auto";
  document.body.style.touchAction = "pan-y";

  screen1.classList.add("hidden");
  screen2.classList.remove("hidden");

  window.scrollTo({ top: 0, behavior: "smooth" });

  startTypewriters(screen2);

  tryPlayVideo();
}

function goToScreen3() {
  document.body.style.overflow = "auto";
  document.body.style.touchAction = "pan-y";

  screen2.classList.add("hidden");
  screen3.classList.remove("hidden");

  window.scrollTo({ top: 0, behavior: "smooth" });

  tryPlayVideo();
}

function goBackToScreen2() {
  screen3.classList.add("hidden");
  screen2.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

toScreen3?.addEventListener("click", goToScreen3);
backToScreen2?.addEventListener("click", goBackToScreen2);

async function tryPlayVideo() {
  if (!localVideo || !CONFIG.videoMp4Src) return;
  try {
    localVideo.muted = true;
    localVideo.loop = true;
    localVideo.autoplay = true;
    await localVideo.play();
  } catch {}
}

function startTypewriters(scopeEl = document) {
  const items = scopeEl.querySelectorAll(".typewriter");
  items.forEach((el) => {
    const full = el.getAttribute("data-text") ?? "";
    const speed = Number(el.getAttribute("data-speed") || 24);
    const delay = Number(el.getAttribute("data-delay") || 0);

    el.classList.remove("done");
    el.textContent = "";

    let i = 0;
    const tick = () => {
      el.textContent = full.slice(0, i);
      i++;
      if (i <= full.length) {
        setTimeout(tick, speed);
      } else {
        el.classList.add("done");
      }
    };

    setTimeout(tick, delay);
  });
}

backToTop?.addEventListener("click", () => {
  completed = false;
  holding = false;
  heartBtn.classList.remove("pop", "is-holding");

  screen2.classList.add("hidden");
  screen3?.classList.add("hidden");
  screen1.classList.remove("hidden");

  document.body.style.overflow = "hidden";
  document.body.style.touchAction = "none";

  setProgress(0);
  hintEl.textContent = "กดค้างที่หัวใจให้เต็มนะ…";
  pctEl.textContent = "0%";
});

setProgress(0);

const canvas = document.getElementById("fx");
const ctx = canvas.getContext("2d");
let particles = [];
let rings = [];
let sparkles = [];
let animating = false;

function resizeCanvas() {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = window.innerWidth + "px";
  canvas.style.height = window.innerHeight + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function burstPremiumFromElement(el) {
  const rect = el.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

  rings.push({
    x: cx,
    y: cy,
    r: 0,
    maxR: 140,
    a: 0.8,
    life: 0,
    maxLife: 42,
  });

  const emojis = ["💗", "💖", "💞", "💕", "💘"];
  for (let i = 0; i < CONFIG.particlesCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 2.4 + Math.random() * 4.8;
    const size = 16 + Math.random() * 22;

    particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (1.4 + Math.random() * 2.2),
      g: 0.085 + Math.random() * 0.11,
      rot: Math.random() * 0.8 - 0.4,
      vrot: Math.random() * 0.08 - 0.04,
      life: 0,
      maxLife: 85 + Math.random() * 35,
      size,
      emoji: emojis[(Math.random() * emojis.length) | 0],
      a: 1,
    });
  }

  for (let i = 0; i < CONFIG.sparkleCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.6 + Math.random() * 3.6;
    sparkles.push({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (0.6 + Math.random() * 1.2),
      g: 0.06 + Math.random() * 0.08,
      r: 1.8 + Math.random() * 2.8,
      life: 0,
      maxLife: 55 + Math.random() * 22,
      a: 1,
    });
  }

  if (!animating) {
    animating = true;
    requestAnimationFrame(stepFX);
  }
}

function stepFX() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  rings = rings.filter((r) => r.life < r.maxLife);
  for (const r of rings) {
    r.life++;
    const t = r.life / r.maxLife;
    const tt = easeOutQuad(t);
    r.r = tt * r.maxR;
    r.a = 0.8 * (1 - t);

    ctx.save();
    ctx.globalAlpha = Math.max(0, r.a);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = Math.max(0, r.a * 0.55);
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(255, 120, 190, 0.55)";
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r * 0.96, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  sparkles = sparkles.filter((s) => s.life < s.maxLife);
  for (const s of sparkles) {
    s.life++;
    s.vy += s.g;
    s.x += s.vx;
    s.y += s.vy;

    const t = s.life / s.maxLife;
    s.a = 1 - t;

    ctx.save();
    ctx.globalAlpha = Math.max(0, s.a);
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  particles = particles.filter((p) => p.life < p.maxLife);
  for (const p of particles) {
    p.life++;
    p.vy += p.g;
    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.vrot;

    const t = p.life / p.maxLife;
    p.a = 1 - t;

    ctx.save();
    ctx.globalAlpha = Math.max(0, p.a);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.font = `${p.size}px "Nunito", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.emoji, 0, 0);
    ctx.restore();
  }

  if (rings.length || sparkles.length || particles.length) {
    requestAnimationFrame(stepFX);
  } else {
    animating = false;
  }
}

const BG = {
  enabled: true,
  count: 26,
  minSize: 10,
  maxSize: 24,
  minSpeed: 0.35,
  maxSpeed: 1.1,
  sway: 0.9,
  opacity: 0.55,
};

let bgHearts = [];
let bgAnimating = false;

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function makeHeart() {
  return {
    x: rand(0, window.innerWidth),
    y: rand(0, window.innerHeight),
    size: rand(BG.minSize, BG.maxSize),
    vy: rand(BG.minSpeed, BG.maxSpeed),
    vx: rand(-0.25, 0.25),
    phase: rand(0, Math.PI * 2),
    rot: rand(-0.35, 0.35),
    vrot: rand(-0.01, 0.01),
    a: rand(0.18, BG.opacity),
    emoji: ["💗", "💖", "💕", "💞", "💘"][Math.floor(Math.random() * 5)],
  };
}

function initBgHearts() {
  bgHearts = [];
  for (let i = 0; i < BG.count; i++) bgHearts.push(makeHeart());
  if (!bgAnimating) {
    bgAnimating = true;
    requestAnimationFrame(stepBackground);
  }
}

function stepBackground() {
  if (!BG.enabled) {
    bgAnimating = false;
    return;
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (const h of bgHearts) {
    h.phase += 0.02;
    h.rot += h.vrot;

    h.y -= h.vy;
    h.x += Math.sin(h.phase) * BG.sway * 0.6 + h.vx;

    if (h.y < -40) {
      h.y = window.innerHeight + 40;
      h.x = rand(0, window.innerWidth);
      h.size = rand(BG.minSize, BG.maxSize);
      h.vy = rand(BG.minSpeed, BG.maxSpeed);
      h.a = rand(0.18, BG.opacity);
      h.emoji = ["💗", "💖", "💕", "💞", "💘"][Math.floor(Math.random() * 5)];
    }

    ctx.save();
    ctx.globalAlpha = h.a;
    ctx.translate(h.x, h.y);
    ctx.rotate(h.rot);
    ctx.font = `${h.size}px "Nunito", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(h.emoji, 0, 0);
    ctx.restore();
  }

  requestAnimationFrame(stepBackground);
}

// ===== SCREEN 4: BOOK =====
const screen4 = document.getElementById("screen4");
const toScreen4 = document.getElementById("toScreen4");
const backToTop2 = document.getElementById("backToTop2");

const book = document.getElementById("book");
const pages = book
  ? Array.from(book.querySelectorAll(".page")).sort(
      (a, b) => Number(a.dataset.i) - Number(b.dataset.i),
    )
  : [];
const bookDots = document.getElementById("bookDots");

let bookIndex = 0; // 0..pages.length (จำนวน "หน้า" ที่เปิดไปแล้ว)

function renderDots() {
  if (!bookDots) return;
  const totalSteps = pages.length + 1; // 0,1,2 (สำหรับ 2 page -> 3 state)
  bookDots.innerHTML = "";
  for (let i = 0; i < totalSteps; i++) {
    const d = document.createElement("span");
    d.className = "dot" + (i === bookIndex ? " on" : "");
    bookDots.appendChild(d);
  }
}

function applyPageStacking() {
  // ให้หน้าที่ data-i น้อย อยู่บนสุด
  pages.forEach((p, i) => {
    const z = pages.length - i + 2; // +2 ให้สูงกว่า bookBack(z=1)
    p.style.setProperty("--z", String(z));
  });
}

function resetBook() {
  bookIndex = 0;

  // ✅ จัดสแต็กทุกครั้ง (รองรับเพิ่มหน้า 4,5,6,...)
  applyPageStacking();

  pages.forEach((p) => p.classList.remove("flipped"));
  renderDots();
}

function flipNext() {
  if (bookIndex >= pages.length) return;
  pages[bookIndex].classList.add("flipped");
  bookIndex++;
  renderDots();
}

function flipPrev() {
  if (bookIndex <= 0) return;
  bookIndex--;
  pages[bookIndex].classList.remove("flipped");
  renderDots();
}

// แตะซ้าย/ขวาของหนังสือเพื่อย้อน/ถัดไป
book?.addEventListener("click", (e) => {
  const rect = book.getBoundingClientRect();
  const x = e.clientX - rect.left;
  if (x < rect.width * 0.45) flipPrev();
  else flipNext();
});

function goToScreen4() {
  document.body.style.overflow = "auto";
  document.body.style.touchAction = "pan-y";

  screen3.classList.add("hidden");
  screen4.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });

  // reset ทุกครั้งที่เข้า
  requestAnimationFrame(resetBook);
}

toScreen4?.addEventListener("click", goToScreen4);

// กลับหน้าแรกจาก screen4 (ใช้ของเดิมได้)
backToTop2?.addEventListener("click", () => {
  completed = false;
  holding = false;
  heartBtn.classList.remove("pop", "is-holding");

  screen2.classList.add("hidden");
  screen3?.classList.add("hidden");
  screen4?.classList.add("hidden");
  screen1.classList.remove("hidden");

  document.body.style.overflow = "hidden";
  document.body.style.touchAction = "none";

  setProgress(0);
  hintEl.textContent = "กดค้างที่หัวใจให้เต็มนะ…";
  pctEl.textContent = "0%";
});

initBgHearts();

window.addEventListener("resize", () => {
  initBgHearts();
});
