// WebGL 3D Foil Pack Renderer with serrated tear strip, pillow bulge,
// dynamic curl on tear progress, Fantasy Tower crest texture, and 2D fallback/thumbnails.

import { PACK_KINDS } from '../data/factions.js';

const PACK_VS = `
attribute vec3 aP;
uniform mat3 uM;
uniform float uTear, uPass, uFly, uAspect, uKappa, uScale;
varying vec2 vUV;
varying float vSide, vTheta;
const float HH = 1.4423;
const float V0 = 0.118;

float pillow(vec2 uv) {
  float x = abs(uv.x * 2.0 - 1.0);
  float fu = pow(max(1.0 - x * x * x, 0.0), 0.7);
  float gv = smoothstep(0.085, 0.22, uv.y) * smoothstep(0.915, 0.78, uv.y);
  return 0.17 * fu * gv + 0.004;
}

void main() {
  vec2 uv = aP.xy;
  vec3 p = vec3(uv.x * 2.0 - 1.0, (1.0 - 2.0 * uv.y) * HH, aP.z * pillow(uv));
  float th = 0.0;
  if (uPass > 0.5) {
    float px = uTear * 2.0 - 1.0;
    float yl = (1.0 - 2.0 * V0) * HH;
    float d = max(0.0, px - p.x);
    float k = max(uKappa, 0.001);
    float h = p.y - yl;
    th = k * d;
    if (d > 0.0) {
      p.xy = vec2(px, yl) + vec2(-sin(th) / k, (1.0 - cos(th)) / k) + h * vec2(sin(th), cos(th));
      p.z += d * 0.24;
    }
    p.xy += uFly * vec2(1.5, 2.4);
    p.z += uFly * 0.9;
  }
  vTheta = th;
  vUV = uv;
  vSide = aP.z;
  vec3 q = uM * (p * uScale);
  float w = 9.0 - q.z;
  gl_Position = vec4(q.x * 4.333 / uAspect, q.y * 4.333, -q.z * 0.3, w);
}
`;

const PACK_FS = `
precision highp float;
uniform sampler2D uTex, uTexB;
uniform mat3 uM;
uniform float uTear, uPass, uTime, uAlpha, uFoil;
uniform vec3 uGlow;
varying vec2 vUV;
varying float vSide, vTheta;
const float HH = 1.4423;
const float V0 = 0.118;

float tri(float x) { return abs(fract(x) - 0.5) * 2.0; }

float pillow(vec2 uv) {
  float x = abs(uv.x * 2.0 - 1.0);
  float fu = pow(max(1.0 - x * x * x, 0.0), 0.7);
  float gv = smoothstep(0.085, 0.22, uv.y) * smoothstep(0.915, 0.78, uv.y);
  return 0.17 * fu * gv + 0.004;
}

float height(vec2 uv) {
  float h = pillow(uv);
  float seal = 1.0 - smoothstep(0.083, 0.092, uv.y) * smoothstep(0.917, 0.908, uv.y);
  h += seal * 0.0055 * sin(uv.x * 276.46);
  float dS = min(abs(uv.y - 0.09), abs(uv.y - 0.91));
  h += (1.0 - seal) * 0.0024 * sin(uv.x * 58.0 + sin(uv.y * 9.0) * 1.6) * exp(-dS * 11.0);
  h += 0.0035 * sin(uv.x * 7.0 + uv.y * 5.0 + sin(uv.y * 11.0) * 2.0);
  return h;
}

void main() {
  vec2 uv = vUV;
  float zz = 0.011 * tri(uv.x * 26.0);
  if (uv.y < zz || uv.y > 1.0 - zz) discard;
  float jag = V0 + 0.008 * (tri(uv.x * 23.7) - 0.5) + 0.005 * (tri(uv.x * 61.3 + 0.3) - 0.5);
  bool strip = uv.y < jag;
  if (uPass < 0.5) {
    if (strip && uv.x < uTear) discard;
  } else {
    if (!strip || uv.x > uTear) discard;
  }

  float e = 0.0022;
  float hx = (height(uv + vec2(e, 0.0)) - height(uv - vec2(e, 0.0))) / (4.0 * e);
  float hy = -(height(uv + vec2(0.0, e)) - height(uv - vec2(0.0, e))) / (4.0 * e * HH);
  vec3 N = normalize(vec3(-hx, -hy, 1.0));
  if (uPass > 0.5) {
    float c = cos(vTheta), s = sin(vTheta);
    N.xy = vec2(N.x * c + N.y * s, -N.x * s + N.y * c);
  }
  if (vSide < 0.0) N = -N;
  vec3 Nw = normalize(uM * N);
  bool inner = Nw.z < 0.0;
  if (inner) Nw = -Nw;

  vec3 alb = vSide > 0.0 ? texture2D(uTex, uv).rgb : texture2D(uTexB, vec2(1.0 - uv.x, uv.y)).rgb;
  vec3 L1 = normalize(vec3(-0.5, 0.75, 0.8));
  vec3 L2 = normalize(vec3(0.75, 0.15, 0.5));
  vec3 V = vec3(0.0, 0.0, 1.0);

  float diff = 0.52 + 0.48 * max(dot(Nw, L1), 0.0) + 0.14 * max(dot(Nw, L2), 0.0);
  float sp = pow(max(dot(Nw, normalize(L1 + V)), 0.0), 64.0) * 1.05 + pow(max(dot(Nw, normalize(L2 + V)), 0.0), 22.0) * 0.22;
  vec3 R = reflect(-V, Nw);
  float env = pow(0.5 + 0.5 * sin(R.y * 7.0 + R.x * 3.5 + 1.2), 6.0) * 0.25;
  float fres = pow(1.0 - Nw.z, 3.0);

  vec3 col = alb * diff + (sp + env) * vec3(1.0, 0.97, 0.92) + fres * uGlow * 0.42;
  if (uFoil > 0.5 && vSide > 0.0) {
    float holo = 0.5 + 0.5 * sin(uv.x * 16.0 - uv.y * 12.0 + uTime * 1.8 + Nw.x * 4.0);
    col += mix(uGlow, vec3(0.95, 0.9, 1.0), holo) * 0.14 * (0.4 + fres);
  }
  if (inner) {
    col = vec3(0.74, 0.76, 0.9) * (0.3 + 0.45 * diff) + uGlow * 0.75 + sp * 0.3;
  }
  float edge = smoothstep(0.0055, 0.0, abs(uv.y - jag)) * step(uv.x, uTear + 0.004);
  col = mix(col, vec3(0.96, 0.95, 1.0), edge * 0.85);
  gl_FragColor = vec4(col * uAlpha, uAlpha);
}
`;

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(s) || 'Shader error');
  }
  return s;
}

function buildGridMesh(gl, nx = 44, ny = 64) {
  const verts = [];
  const idx = [];
  for (const side of [1, -1]) {
    const base = verts.length / 3;
    for (let j = 0; j <= ny; j += 1) {
      const v = j / ny;
      for (let i = 0; i <= nx; i += 1) {
        const u = i / nx;
        verts.push(u, v, side);
      }
    }
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        const a = base + j * (nx + 1) + i;
        const b = a + 1;
        const c = a + nx + 1;
        const d = c + 1;
        if (side > 0) {
          idx.push(a, c, b, b, c, d);
        } else {
          idx.push(a, b, c, b, d, c);
        }
      }
    }
  }
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);

  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

  return { vbo, ibo, count: idx.length };
}

function rotMat(yaw, pitch, roll) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cx = Math.cos(pitch), sx = Math.sin(pitch);
  const cz = Math.cos(roll), sz = Math.sin(roll);
  // M = Ry * Rx * Rz (column major)
  return new Float32Array([
    cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz,
    -cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz,
    sy * cx, -sx, cy * cx,
  ]);
}

export function paintPackLabel(packKey, back = false) {
  const kind = PACK_KINDS[packKey] || PACK_KINDS.base;
  const [c1, c2, c3] = kind.colors || ['#1b2342', '#3a4f8f', '#89b4ff'];
  const w = 512;
  const h = 738;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Foil background gradient
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, c1);
  grad.addColorStop(0.52, c2);
  grad.addColorStop(1, c1);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle geometric lattice
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1.5;
  for (let i = -h; i < w + h; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h * 0.6, h);
    ctx.stroke();
  }

  // Seal bands top & bottom
  ctx.fillStyle = 'rgba(7,7,13,0.42)';
  ctx.fillRect(0, 0, w, 78);
  ctx.fillRect(0, h - 66, w, 66);

  ctx.strokeStyle = c3;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(24, 88);
  ctx.lineTo(w - 24, 88);
  ctx.stroke();

  if (back) {
    ctx.fillStyle = 'rgba(242,234,219,0.85)';
    ctx.font = '600 26px system-ui, "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FANTASY CITY ARCHIVE', w / 2, h * 0.42);
    ctx.font = '400 20px system-ui, "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(242,234,219,0.58)';
    ctx.fillText('幻想城 · 遗落的能力', w / 2, h * 0.48);
    ctx.fillText('能力者档案封装包', w / 2, h * 0.54);
    return canvas;
  }

  // Central Fantasy Tower / Core Crest
  const cx = w / 2;
  const cy = h * 0.41;
  const aura = ctx.createRadialGradient(cx, cy, 12, cx, cy, 155);
  aura.addColorStop(0, `${c3}cc`);
  aura.addColorStop(0.45, `${c2}44`);
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, 155, 0, Math.PI * 2);
  ctx.fill();

  // Outer crystal rings
  ctx.strokeStyle = c3;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.stroke();

  // Stylized Fantasy Tower Spire inside crest
  ctx.fillStyle = '#f5eee1';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 78);
  ctx.lineTo(cx + 22, cy + 44);
  ctx.lineTo(cx + 38, cy + 68);
  ctx.lineTo(cx - 38, cy + 68);
  ctx.lineTo(cx - 22, cy + 44);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = c1;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 42);
  ctx.lineTo(cx + 9, cy + 28);
  ctx.lineTo(cx - 9, cy + 28);
  ctx.closePath();
  ctx.fill();

  // Pack title banner
  ctx.fillStyle = 'rgba(7, 7, 13, 0.65)';
  ctx.fillRect(36, h * 0.63, w - 72, 118);
  ctx.strokeStyle = c3;
  ctx.lineWidth = 2;
  ctx.strokeRect(36, h * 0.63, w - 72, 118);

  ctx.fillStyle = '#f5eee1';
  ctx.textAlign = 'center';
  ctx.font = '700 34px system-ui, "Microsoft YaHei", sans-serif';
  ctx.fillText(kind.name, cx, h * 0.63 + 52);

  ctx.fillStyle = c3;
  ctx.font = '500 20px system-ui, "Microsoft YaHei", sans-serif';
  ctx.fillText(`内含 ${kind.cards || 3} 份能力者档案`, cx, h * 0.63 + 92);

  ctx.fillStyle = 'rgba(245,238,225,0.75)';
  ctx.font = '500 18px system-ui, "Microsoft YaHei", sans-serif';
  ctx.fillText('1 IN 10,000,000 · FANTASY CITY', cx, 50);

  return canvas;
}

export class Pack3DRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = null;
    this.prog = null;
    this.mesh = null;
    this.texFront = null;
    this.texBack = null;
    this.labelCache = new Map();

    this.packKey = 'base';
    this.tear = 0;
    this.fly = 0;
    this.yaw = 0;
    this.pitch = -0.04;
    this.roll = -0.04;
    this.hoverYaw = 0;
    this.hoverPitch = 0;
    this.glow = [0.55, 0.68, 0.98];
    this.foil = 0;

    this.ok = this.initGL();
    if (this.ok) {
      this.setPack(this.packKey);
    }
  }

  initGL() {
    try {
      const gl = this.canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
      if (!gl) return false;
      const vs = compileShader(gl, gl.VERTEX_SHADER, PACK_VS);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, PACK_FS);
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;

      gl.useProgram(prog);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      this.gl = gl;
      this.prog = prog;
      this.mesh = buildGridMesh(gl);
      this.texFront = gl.createTexture();
      this.texBack = gl.createTexture();
      this.loc = {
        aP: gl.getAttribLocation(prog, 'aP'),
        uM: gl.getUniformLocation(prog, 'uM'),
        uTear: gl.getUniformLocation(prog, 'uTear'),
        uPass: gl.getUniformLocation(prog, 'uPass'),
        uFly: gl.getUniformLocation(prog, 'uFly'),
        uAspect: gl.getUniformLocation(prog, 'uAspect'),
        uKappa: gl.getUniformLocation(prog, 'uKappa'),
        uScale: gl.getUniformLocation(prog, 'uScale'),
        uTime: gl.getUniformLocation(prog, 'uTime'),
        uAlpha: gl.getUniformLocation(prog, 'uAlpha'),
        uFoil: gl.getUniformLocation(prog, 'uFoil'),
        uGlow: gl.getUniformLocation(prog, 'uGlow'),
        uTex: gl.getUniformLocation(prog, 'uTex'),
        uTexB: gl.getUniformLocation(prog, 'uTexB'),
      };
      return true;
    } catch {
      return false;
    }
  }

  getTextures(packKey) {
    if (!this.labelCache.has(packKey)) {
      this.labelCache.set(packKey, {
        front: paintPackLabel(packKey, false),
        back: paintPackLabel(packKey, true),
      });
    }
    return this.labelCache.get(packKey);
  }

  uploadTexture(tex, sourceCanvas) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
  }

  setPack(packKey) {
    this.packKey = packKey;
    const kind = PACK_KINDS[packKey] || PACK_KINDS.base;
    this.glow = kind.glow || [0.55, 0.68, 0.98];
    this.foil = kind.foil ? 1.0 : 0.0;
    if (this.ok) {
      const pair = this.getTextures(packKey);
      this.uploadTexture(this.texFront, pair.front);
      this.uploadTexture(this.texBack, pair.back);
    } else {
      this.draw2DFallback();
    }
  }

  draw2DFallback() {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(220, Math.round(rect.width || 280));
    const h = Math.max(310, Math.round(rect.height || 390));
    this.canvas.width = w;
    this.canvas.height = h;
    const { front } = this.getTextures(this.packKey);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(front, 0, 0, w, h);
  }

  render(nowMs) {
    if (!this.ok) return;
    const gl = this.gl;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round((rect.width || 300) * dpr));
    const h = Math.max(1, Math.round((rect.height || 420) * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const t = nowMs / 1000;
    const idleYaw = 0.24 * Math.sin(t * 0.9);
    const idlePitch = 0.07 * Math.sin(t * 0.65 + 1.0) - 0.04;
    const mat = rotMat(idleYaw + this.hoverYaw, idlePitch + this.hoverPitch, this.roll);

    gl.useProgram(this.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh.vbo);
    gl.enableVertexAttribArray(this.loc.aP);
    gl.vertexAttribPointer(this.loc.aP, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.mesh.ibo);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texFront);
    gl.uniform1i(this.loc.uTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texBack);
    gl.uniform1i(this.loc.uTexB, 1);

    gl.uniformMatrix3fv(this.loc.uM, false, mat);
    gl.uniform1f(this.loc.uTear, this.tear);
    gl.uniform1f(this.loc.uFly, this.fly);
    gl.uniform1f(this.loc.uAspect, w / h);
    gl.uniform1f(this.loc.uKappa, 1.35 + this.tear * 1.4);
    gl.uniform1f(this.loc.uScale, 1.05);
    gl.uniform1f(this.loc.uTime, t);
    gl.uniform1f(this.loc.uAlpha, Math.max(0, 1 - this.fly * 0.9));
    gl.uniform1f(this.loc.uFoil, this.foil);
    gl.uniform3fv(this.loc.uGlow, this.glow);

    // Pass 0: Main pouch body
    gl.uniform1f(this.loc.uPass, 0.0);
    gl.drawElements(gl.TRIANGLES, this.mesh.count, gl.UNSIGNED_SHORT, 0);

    // Pass 1: Torn curling top strip
    if (this.tear > 0.01) {
      gl.uniform1f(this.loc.uPass, 1.0);
      gl.drawElements(gl.TRIANGLES, this.mesh.count, gl.UNSIGNED_SHORT, 0);
    }
  }
}

const thumbCache = new Map();
export function renderPackThumb(canvas, packKey) {
  if (!canvas) return;
  let src = thumbCache.get(packKey);
  if (!src) {
    src = paintPackLabel(packKey, false);
    thumbCache.set(packKey, src);
  }
  canvas.width = 110;
  canvas.height = 158;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
}
