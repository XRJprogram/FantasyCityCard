// Card DOM builder, 6-axis SVG radar chart (天赋/耐力/智慧/爆发/社交/名气),
// and interactive 3D pointer tilt. Strictly zero Emoji.

import { ATTRIBUTES, RARITIES } from '../data/factions.js';
import { mountDiorama } from './diorama.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildRadarSvg(stats, accent = '#7e57c2') {
  const cx = 80;
  const cy = 78;
  const rMax = 46;
  const n = ATTRIBUTES.length;

  const pt = (idx, ratio) => {
    const ang = -Math.PI / 2 + (idx * Math.PI * 2) / n;
    return [cx + Math.cos(ang) * rMax * ratio, cy + Math.sin(ang) * rMax * ratio];
  };

  const rings = [0.33, 0.66, 1.0].map((ratio) => {
    const pts = ATTRIBUTES.map((_, i) => pt(i, ratio).map((v) => v.toFixed(1)).join(',')).join(' ');
    return `<polygon points="${pts}" fill="none" stroke="rgba(34,27,37,0.13)" stroke-width="1"/>`;
  });

  const axes = ATTRIBUTES.map((_, i) => {
    const [x, y] = pt(i, 1.0);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(34,27,37,0.12)" stroke-width="1"/>`;
  });

  const dataPts = ATTRIBUTES.map((attr, i) => {
    const val = Math.max(8, Math.min(99, Number(stats?.[attr.key] ?? 40)));
    return pt(i, val / 100).map((v) => v.toFixed(1)).join(',');
  }).join(' ');

  const labels = ATTRIBUTES.map((attr, i) => {
    const [lx, ly] = pt(i, 1.24);
    const val = Math.round(Number(stats?.[attr.key] ?? 40));
    return `<text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="#4f4354" font-weight="600">${attr.name} ${val}</text>`;
  });

  return `
    <svg class="radar-svg" viewBox="0 0 160 156" aria-label="六维属性雷达图">
      ${rings.join('')}
      ${axes.join('')}
      <polygon points="${dataPts}" fill="${esc(accent)}44" stroke="${esc(accent)}" stroke-width="2" stroke-linejoin="round"/>
      ${labels.join('')}
    </svg>
  `;
}

export function renderFullCard(articleEl, card, opts = {}) {
  if (!articleEl || !card) return;
  const rarityObj = RARITIES[card.tier] || RARITIES[0];
  articleEl.className = `card tier-${card.rarity.toLowerCase()} ${opts.animate ? 'is-entering' : ''}`;
  articleEl.style.setProperty('--card-accent', card.factionColor || rarityObj.color);
  articleEl.style.setProperty('--tier-color', rarityObj.color);

  const ratingStr = Number(card.rating).toFixed(2);
  const badgeTag = card.isCanon ? '原著档案' : '城邦居民';
  const countBadge = opts.count > 1 ? `<span class="dup-badge">已收录 x${opts.count}</span>` : '<span class="new-badge">NEW</span>';

  articleEl.innerHTML = `
    <div class="card-foil" aria-hidden="true"></div>
    <div class="card-inner">
      <header class="card-head">
        <div class="card-meta-left">
          <span class="rarity-pill tier-${card.rarity.toLowerCase()}">${esc(card.rarity)}</span>
          <span class="faction-pill" style="--fac-col:${esc(card.factionColor)}">${esc(card.faction)}</span>
          <span class="source-pill">${badgeTag}</span>
        </div>
        <div class="card-meta-right">
          ${opts.showNewBadge ? countBadge : ''}
          <span class="rating-pill" title="能力评定等级">LV.${ratingStr}</span>
        </div>
      </header>

      <div class="card-identity">
        <div class="card-title-row">
          <h3 class="card-name">${esc(card.name)}</h3>
          <span class="card-code">${esc(card.numberCode || '')}</span>
        </div>
        <p class="card-stage">${esc(card.stage)} · ${esc(card.title)}</p>
      </div>

      <div class="diorama-frame">
        <canvas class="diorama-canvas"></canvas>
        <div class="diorama-overlay">
          <span>${esc(card.districtName)}</span>
          <span>${esc(card.timelineName)}</span>
        </div>
      </div>

      <section class="ability-box">
        <div class="ability-top">
          <span class="ability-label">核心能力</span>
          <strong class="ability-name">${esc(card.abilityName)}</strong>
          <span class="trait-tag">${esc(card.trait)}</span>
        </div>
        <p class="ability-desc">${esc(card.abilityDesc)}</p>
      </section>

      <section class="stats-section">
        <div class="radar-wrap">
          ${buildRadarSvg(card.stats, card.factionColor)}
        </div>
        <div class="score-panel">
          <div class="score-row">
            <span class="score-label">综合评定</span>
            <strong class="score-num">${card.score}</strong>
          </div>
          <div class="score-row">
            <span class="score-label">能力值</span>
            <strong class="rating-num">${ratingStr}</strong>
          </div>
          <div class="rating-bar" aria-hidden="true">
            <i style="width:${Math.min(100, Math.round(card.rating * 100))}%"></i>
          </div>
          <p class="card-bio">${esc(card.bio)}</p>
        </div>
      </section>

      <footer class="wish-box">
        <span class="wish-label">心愿</span>
        <p class="wish-text">“${esc(card.wish)}”</p>
      </footer>
    </div>
  `;

  const canvas = articleEl.querySelector('.diorama-canvas');
  mountDiorama(canvas, card);
}

export function renderBinderMiniCard(card, count, isFav) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `mini-card tier-${card.rarity.toLowerCase()}`;
  el.style.setProperty('--fac-col', card.factionColor);
  el.innerHTML = `
    <div class="mini-top">
      <span class="rarity-pill tier-${card.rarity.toLowerCase()}">${esc(card.rarity)}</span>
      <span class="mini-rating">${Number(card.rating).toFixed(2)}</span>
    </div>
    <canvas class="mini-diorama"></canvas>
    <div class="mini-info">
      <strong class="mini-name">${esc(card.name)}</strong>
      <span class="mini-sub">${esc(card.stage)}</span>
      <div class="mini-foot">
        <span>${esc(card.faction)}</span>
        <span>${isFav ? '[藏] ' : ''}x${count}</span>
      </div>
    </div>
  `;
  const canvas = el.querySelector('.mini-diorama');
  mountDiorama(canvas, card);
  return el;
}

export function attachCardTilt(cardEl) {
  if (!cardEl) return;
  const handleMove = (clientX, clientY) => {
    const rect = cardEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    const rx = (0.5 - ny) * 14;
    const ry = (nx - 0.5) * 16;
    cardEl.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    cardEl.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
    cardEl.style.setProperty('--mx', `${(nx * 100).toFixed(1)}%`);
    cardEl.style.setProperty('--my', `${(ny * 100).toFixed(1)}%`);
  };
  const reset = () => {
    cardEl.style.setProperty('--rx', '0deg');
    cardEl.style.setProperty('--ry', '0deg');
    cardEl.style.setProperty('--mx', '50%');
    cardEl.style.setProperty('--my', '50%');
  };

  cardEl.addEventListener('pointermove', (e) => handleMove(e.clientX, e.clientY));
  cardEl.addEventListener('pointerleave', reset);
}
