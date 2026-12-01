// Procedural 84x44 isometric pixel diorama renderer for Fantasy City districts & characters.
// Renders animated miniature pixel scenes directly on canvas without external image assets.

import { rngFor } from '../engine/rng.js';

export const PX_W = 84;
export const PX_H = 44;

const ISO_OX = 42;
const ISO_OY = -7;

function hexToRgb(hex) {
  const clean = String(hex || '#888888').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function mixHex(a, b, t) {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const bl = Math.round(b1 + (b2 - b1) * t);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

const isoX = (gx, gy) => Math.round(ISO_OX + (gx - gy) * 4);
const isoY = (gx, gy, z = 0) => Math.round(ISO_OY + (gx + gy) * 2 - z);

function setPixel(buf, x, y, rgb, alpha = 255) {
  if (x < 0 || x >= PX_W || y < 0 || y >= PX_H) return;
  const idx = (y * PX_W + x) * 4;
  if (alpha >= 255) {
    buf[idx] = rgb[0];
    buf[idx + 1] = rgb[1];
    buf[idx + 2] = rgb[2];
    buf[idx + 3] = 255;
  } else if (alpha > 0) {
    const a = alpha / 255;
    const inv = 1 - a;
    buf[idx] = Math.round(buf[idx] * inv + rgb[0] * a);
    buf[idx + 1] = Math.round(buf[idx + 1] * inv + rgb[1] * a);
    buf[idx + 2] = Math.round(buf[idx + 2] * inv + rgb[2] * a);
    buf[idx + 3] = 255;
  }
}

function drawIsoBox(buf, gx, gy, w, d, h, topCol, leftCol, rightCol) {
  const top = hexToRgb(topCol);
  const left = hexToRgb(leftCol);
  const right = hexToRgb(rightCol);

  // Top face
  for (let ix = 0; ix < w; ix += 0.25) {
    for (let iy = 0; iy < d; iy += 0.25) {
      setPixel(buf, isoX(gx + ix, gy + iy), isoY(gx + ix, gy + iy, h), top);
    }
  }
  // Left face (y + d)
  for (let ix = 0; ix < w; ix += 0.25) {
    for (let iz = 0; iz < h; iz += 0.5) {
      setPixel(buf, isoX(gx + ix, gy + d), isoY(gx + ix, gy + d, iz), left);
    }
  }
  // Right face (x + w)
  for (let iy = 0; iy < d; iy += 0.25) {
    for (let iz = 0; iz < h; iz += 0.5) {
      setPixel(buf, isoX(gx + w, gy + iy), isoY(gx + w, gy + iy, iz), right);
    }
  }
}

function drawGroundDiamond(buf, c1, c2, lipCol) {
  const rgb1 = hexToRgb(c1);
  const rgb2 = hexToRgb(c2);
  const lip = hexToRgb(lipCol);
  for (let gx = 0; gx < 11; gx += 1) {
    for (let gy = 0; gy < 11; gy += 1) {
      const col = (gx + gy) % 2 === 0 ? rgb1 : rgb2;
      for (let ix = 0; ix < 1; ix += 0.25) {
        for (let iy = 0; iy < 1; iy += 0.25) {
          setPixel(buf, isoX(gx + ix, gy + iy), isoY(gx + ix, gy + iy, 0), col);
        }
      }
    }
  }
  // Rim thickness
  for (let i = 0; i <= 11; i += 0.25) {
    setPixel(buf, isoX(i, 11), isoY(i, 11, -1), lip);
    setPixel(buf, isoX(11, i), isoY(11, i, -1), lip);
  }
}

const SCENE_PALETTES = {
  academy: {
    skyTop: '#1c2642',
    skyBot: '#334570',
    g1: '#49735a',
    g2: '#3f664f',
    lip: '#29382f',
    bTop: '#d7cdb8',
    bLeft: '#b3a794',
    bRight: '#8f8475',
    accent: '#7ee8c7',
  },
  tower: {
    skyTop: '#161129',
    skyBot: '#2e2254',
    g1: '#35314d',
    g2: '#2c2842',
    lip: '#1a1729',
    bTop: '#7669a3',
    bLeft: '#53487d',
    bRight: '#3c335e',
    accent: '#d89eff',
  },
  sakura: {
    skyTop: '#241a33',
    skyBot: '#472c4d',
    g1: '#6b6473',
    g2: '#5d5666',
    lip: '#36303b',
    bTop: '#e3cdd5',
    bLeft: '#b89da8',
    bRight: '#8f7782',
    accent: '#ffa3c2',
  },
  alley: {
    skyTop: '#12101a',
    skyBot: '#261e2e',
    g1: '#383440',
    g2: '#2e2a36',
    lip: '#1a1720',
    bTop: '#6e5c52',
    bLeft: '#52423a',
    bRight: '#3b2e28',
    accent: '#ffb35c',
  },
  arena: {
    skyTop: '#1a1d30',
    skyBot: '#363354',
    g1: '#75685a',
    g2: '#665a4e',
    lip: '#3d342d',
    bTop: '#b0a18c',
    bLeft: '#8c7e6c',
    bRight: '#6b6052',
    accent: '#ffcf6b',
  },
  lab: {
    skyTop: '#0d1924',
    skyBot: '#183045',
    g1: '#344757',
    g2: '#2b3c4a',
    lip: '#18222b',
    bTop: '#7d98ad',
    bLeft: '#576f82',
    bRight: '#3e5261',
    accent: '#6be3ff',
  },
  rift: {
    skyTop: '#0e0b21',
    skyBot: '#241a4a',
    g1: '#2f3e59',
    g2: '#25314a',
    lip: '#151c2e',
    bTop: '#5b76a6',
    bLeft: '#405680',
    bRight: '#2b3b5c',
    accent: '#6ef2e1',
  },
};

function drawCharacterSprite(buf, cx, cy, visual, accentCol, phase) {
  const skin = hexToRgb(visual.skinColor || '#f4ceb0');
  const hair = hexToRgb(visual.hairColor || '#33292a');
  const outfit = hexToRgb(visual.outfitColor || '#2c3d4f');
  const theme = hexToRgb(visual.themeColor || accentCol);
  const dark = [28, 24, 34];

  const bob = Math.sin(phase * 2.2) > 0.35 ? -1 : 0;
  const y0 = cy + bob;

  // Ground shadow
  for (let dx = -2; dx <= 2; dx += 1) {
    setPixel(buf, cx + dx, cy + 1, dark, 140);
  }

  // Legs
  setPixel(buf, cx - 1, y0, dark);
  setPixel(buf, cx + 1, y0, dark);
  setPixel(buf, cx - 1, y0 - 1, outfit);
  setPixel(buf, cx + 1, y0 - 1, outfit);

  // Torso & cloak/accent
  for (let dy = -4; dy <= -2; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      setPixel(buf, cx + dx, y0 + dy, outfit);
    }
  }
  setPixel(buf, cx, y0 - 3, theme);
  setPixel(buf, cx - 2, y0 - 3, outfit);
  setPixel(buf, cx + 2, y0 - 3, outfit);

  // Head & eyes
  for (let dy = -7; dy <= -5; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      setPixel(buf, cx + dx, y0 + dy, skin);
    }
  }
  setPixel(buf, cx - 1, y0 - 6, dark);
  setPixel(buf, cx + 1, y0 - 6, dark);

  // Hair crown + side locks
  for (let dx = -2; dx <= 2; dx += 1) {
    setPixel(buf, cx + dx, y0 - 8, hair);
  }
  setPixel(buf, cx - 2, y0 - 7, hair);
  setPixel(buf, cx + 2, y0 - 7, hair);
  setPixel(buf, cx - 2, y0 - 6, hair);
  setPixel(buf, cx + 2, y0 - 6, hair);
  setPixel(buf, cx, y0 - 9, hair);

  // Ability sparkle next to character
  const sx = cx + (Math.sin(phase * 3) > 0 ? 4 : -4);
  const sy = y0 - 5 + Math.round(Math.cos(phase * 2.4));
  setPixel(buf, sx, sy, theme);
}

function buildStaticBackdrop(card) {
  const pal = SCENE_PALETTES[card.scene] || SCENE_PALETTES.academy;
  const buf = new Uint8ClampedArray(PX_W * PX_H * 4);
  const rng = rngFor(card.visual?.seed || card.id, 55);

  // Sky gradient
  for (let y = 0; y < PX_H; y += 1) {
    const col = hexToRgb(mixHex(pal.skyTop, pal.skyBot, y / PX_H));
    for (let x = 0; x < PX_W; x += 1) {
      setPixel(buf, x, y, col);
    }
  }

  // Stars in upper sky
  const starRgb = hexToRgb('#f4ecd8');
  for (let i = 0; i < 12; i += 1) {
    const sx = Math.floor(rng() * PX_W);
    const sy = Math.floor(rng() * 14);
    setPixel(buf, sx, sy, starRgb, 120 + Math.floor(rng() * 110));
  }

  // Isometric ground tile diamond
  drawGroundDiamond(buf, pal.g1, pal.g2, pal.lip);

  // District-specific landmarks (drawn back-to-front)
  if (card.scene === 'tower') {
    drawIsoBox(buf, 1, 1, 2.2, 2.2, 11, pal.accent, pal.bLeft, pal.bRight);
    drawIsoBox(buf, 7, 2, 1.5, 1.5, 4, pal.bTop, pal.bLeft, pal.bRight);
  } else if (card.scene === 'academy') {
    drawIsoBox(buf, 1, 1, 3, 2, 5, pal.bTop, pal.bLeft, pal.bRight);
    drawIsoBox(buf, 2, 7, 1.4, 1.4, 3, '#4c8057', '#386342', '#284a30');
  } else if (card.scene === 'sakura') {
    drawIsoBox(buf, 1, 2, 2.5, 2, 4, pal.bTop, pal.bLeft, pal.bRight);
    // Sakura tree canopy
    drawIsoBox(buf, 7, 2, 0.8, 0.8, 2.5, '#6e4c41', '#54382f', '#3d2821');
    drawIsoBox(buf, 6.2, 1.2, 2.2, 2.2, 2.2, '#ffb8cf', '#e88fad', '#c76d8d');
  } else if (card.scene === 'alley') {
    drawIsoBox(buf, 1, 1, 2.4, 2.4, 6, pal.bTop, pal.bLeft, pal.bRight);
    drawIsoBox(buf, 7, 1, 2, 2, 4.5, pal.bTop, pal.bLeft, pal.bRight);
  } else if (card.scene === 'arena') {
    drawIsoBox(buf, 1, 1, 1.4, 1.4, 4, pal.bTop, pal.bLeft, pal.bRight);
    drawIsoBox(buf, 8, 1, 1.4, 1.4, 4, pal.bTop, pal.bLeft, pal.bRight);
  } else if (card.scene === 'lab') {
    drawIsoBox(buf, 1, 1, 2.6, 2.2, 5, pal.bTop, pal.bLeft, pal.bRight);
    drawIsoBox(buf, 7.5, 2, 1.4, 1.4, 3.5, pal.accent, pal.bLeft, pal.bRight);
  } else {
    // rift
    drawIsoBox(buf, 1.5, 1.5, 1.6, 1.6, 5, pal.accent, pal.bLeft, pal.bRight);
    drawIsoBox(buf, 7.2, 2.2, 1.4, 1.4, 3.5, pal.bTop, pal.bLeft, pal.bRight);
  }

  return { buf, pal, seed: card.visual?.seed || 1 };
}

const backdropCache = new Map();
const liveCanvases = new Map();
let animHandle = 0;

function ensureAnimLoop() {
  if (animHandle || typeof requestAnimationFrame === 'undefined') return;
  const tick = (now) => {
    const t = now / 1000;
    for (const [canvas, info] of liveCanvases.entries()) {
      if (!canvas.isConnected) {
        liveCanvases.delete(canvas);
        continue;
      }
      renderDioramaFrame(canvas, info.card, info.base, t);
    }
    if (liveCanvases.size > 0) {
      animHandle = requestAnimationFrame(tick);
    } else {
      animHandle = 0;
    }
  };
  animHandle = requestAnimationFrame(tick);
}

function renderDioramaFrame(canvas, card, base, t) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const frame = new Uint8ClampedArray(base.buf);
  const accentRgb = hexToRgb(card.visual?.themeColor || base.pal.accent);

  // Ambient floating particles (sakura petals, tower motes, rift sparks)
  const rng = rngFor(base.seed, 19);
  for (let i = 0; i < 6; i += 1) {
    const bx = Math.floor(rng() * PX_W);
    const by = Math.floor(rng() * 28);
    const dx = Math.round(Math.sin(t * 1.4 + i) * 3);
    const dy = Math.round(((t * 4 + i * 5) % 12) - 6);
    setPixel(frame, (bx + dx + PX_W) % PX_W, Math.max(2, Math.min(PX_H - 4, by + dy)), accentRgb, 200);
  }

  // Character center at grid (5.5, 5.5)
  const cx = isoX(5.5, 5.5);
  const cy = isoY(5.5, 5.5, 0);
  drawCharacterSprite(frame, cx, cy, card.visual || {}, base.pal.accent, t + (base.seed % 7));

  const imgData = new ImageData(frame, PX_W, PX_H);
  ctx.putImageData(imgData, 0, 0);
}

export function mountDiorama(canvas, card) {
  if (!canvas || !card) return;
  canvas.width = PX_W;
  canvas.height = PX_H;

  let base = backdropCache.get(card.key);
  if (!base) {
    base = buildStaticBackdrop(card);
    if (backdropCache.size > 160) {
      const oldest = backdropCache.keys().next().value;
      backdropCache.delete(oldest);
    }
    backdropCache.set(card.key, base);
  }

  liveCanvases.set(canvas, { card, base });
  renderDioramaFrame(canvas, card, base, performance.now() / 1000);
  ensureAnimLoop();
}
