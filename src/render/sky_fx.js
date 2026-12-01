// Starry Fantasy City sky backdrop + tear light ribbons + particle burst ceremony FX.

const RARITY_FX_COLORS = [
  ['#a3adc2', '#d7dfef', '#76829c'],
  ['#58b4ff', '#9bd3ff', '#3176e0'],
  ['#c48aff', '#e5c4ff', '#8749e6'],
  ['#ffbe55', '#ffe7a6', '#e6841a'],
  ['#ff73a5', '#ffd76b', '#8cd2ff', '#ffffff'],
];

export class SkyAndFx {
  constructor(skyCanvas, fxCanvas, ribbonCanvas) {
    this.skyCanvas = skyCanvas;
    this.fxCanvas = fxCanvas;
    this.ribbonCanvas = ribbonCanvas;
    this.skyCtx = skyCanvas.getContext('2d');
    this.fxCtx = fxCanvas.getContext('2d');
    this.ribCtx = ribbonCanvas ? ribbonCanvas.getContext('2d') : null;

    this.stars = [];
    this.particles = [];
    this.rings = [];
    this.ribbons = [];
    this.running = true;
    this.lastTime = performance.now();

    this.resize();
    this.initStars();
    window.addEventListener('resize', () => this.resize());
    requestAnimationFrame((t) => this.loop(t));
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.w = w;
    this.h = h;
    this.dpr = dpr;

    this.skyCanvas.width = Math.max(1, Math.round(w * dpr));
    this.skyCanvas.height = Math.max(1, Math.round(h * dpr));
    this.fxCanvas.width = Math.max(1, Math.round(w * dpr));
    this.fxCanvas.height = Math.max(1, Math.round(h * dpr));

    if (this.ribbonCanvas) {
      const rect = this.ribbonCanvas.parentElement?.getBoundingClientRect();
      const rw = rect?.width || 360;
      const rh = rect?.height || 420;
      this.ribbonCanvas.width = Math.max(1, Math.round(rw * dpr));
      this.ribbonCanvas.height = Math.max(1, Math.round(rh * dpr));
    }
  }

  initStars() {
    const count = 95;
    this.stars = [];
    for (let i = 0; i < count; i += 1) {
      this.stars.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.6 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        speed: 0.4 + Math.random() * 1.2,
        tint: i % 7 === 0 ? '#ffd7a8' : i % 5 === 0 ? '#b7ccff' : '#f2eadb',
      });
    }
  }

  burst(x, y, tier = 0, countMult = 1) {
    const colors = RARITY_FX_COLORS[tier] || RARITY_FX_COLORS[0];
    const count = Math.round(([18, 32, 52, 78, 120][tier] || 24) * countMult);
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * (220 + tier * 75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        r: 1.8 + Math.random() * (2.5 + tier * 0.6),
        life: 0,
        maxLife: 0.65 + Math.random() * (0.55 + tier * 0.14),
        color: colors[i % colors.length],
        star: tier >= 2 && i % 4 === 0,
      });
    }

    const ringCount = tier >= 3 ? 2 : 1;
    for (let k = 0; k < ringCount; k += 1) {
      this.rings.push({
        x,
        y,
        r: 10,
        maxR: 130 + tier * 45 + k * 45,
        life: -k * 0.12,
        maxLife: 0.65 + tier * 0.1,
        color: colors[k % colors.length],
      });
    }
  }

  emitTearSparks(progress, glowRgb = [0.6, 0.75, 1.0]) {
    if (!this.ribCtx || !this.ribbonCanvas) return;
    const rw = this.ribbonCanvas.width / this.dpr;
    const rh = this.ribbonCanvas.height / this.dpr;
    const x = rw * (0.24 + progress * 0.52);
    const y = rh * 0.24;
    const col = `rgb(${Math.round(glowRgb[0] * 255)}, ${Math.round(glowRgb[1] * 255)}, ${Math.round(glowRgb[2] * 255)})`;
    for (let i = 0; i < 3; i += 1) {
      this.ribbons.push({
        x: x + (Math.random() - 0.5) * 12,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 65,
        vy: -30 - Math.random() * 90,
        r: 1.5 + Math.random() * 2.5,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        color: col,
      });
    }
  }

  loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.drawSky(now / 1000);
    this.drawFx(dt);
    this.drawRibbons(dt);

    requestAnimationFrame((t) => this.loop(t));
  }

  drawSky(t) {
    const ctx = this.skyCtx;
    const { w, h, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const grad = ctx.createRadialGradient(w * 0.5, h * 0.32, 30, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
    grad.addColorStop(0, '#14172b');
    grad.addColorStop(0.55, '#0b0c18');
    grad.addColorStop(1, '#06060c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle Fantasy Tower aura silhouette at bottom horizon
    const glow = ctx.createLinearGradient(0, h * 0.72, 0, h);
    glow.addColorStop(0, 'rgba(92, 118, 214, 0)');
    glow.addColorStop(1, 'rgba(98, 72, 168, 0.14)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);

    for (const s of this.stars) {
      const alpha = 0.22 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.tint;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawFx(dt) {
    const ctx = this.fxCtx;
    const { w, h, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const rg = this.rings[i];
      rg.life += dt;
      if (rg.life < 0) continue;
      if (rg.life >= rg.maxLife) {
        this.rings.splice(i, 1);
        continue;
      }
      const p = rg.life / rg.maxLife;
      const ease = 1 - Math.pow(1 - p, 3);
      ctx.globalAlpha = (1 - p) * 0.65;
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = 2.4 * (1 - p) + 0.6;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r + (rg.maxR - rg.r) * ease, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += 150 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.985;
      const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      if (pt.star) {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.life * 4);
        ctx.fillRect(-pt.r, -pt.r * 0.35, pt.r * 2, pt.r * 0.7);
        ctx.fillRect(-pt.r * 0.35, -pt.r, pt.r * 0.7, pt.r * 2);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawRibbons(dt) {
    if (!this.ribCtx || !this.ribbonCanvas) return;
    const ctx = this.ribCtx;
    const rw = this.ribbonCanvas.width / this.dpr;
    const rh = this.ribbonCanvas.height / this.dpr;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, rw, rh);

    for (let i = this.ribbons.length - 1; i >= 0; i -= 1) {
      const rb = this.ribbons[i];
      rb.life += dt;
      if (rb.life >= rb.maxLife) {
        this.ribbons.splice(i, 1);
        continue;
      }
      rb.x += rb.vx * dt;
      rb.y += rb.vy * dt;
      ctx.globalAlpha = 1 - rb.life / rb.maxLife;
      ctx.fillStyle = rb.color;
      ctx.beginPath();
      ctx.arc(rb.x, rb.y, rb.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
