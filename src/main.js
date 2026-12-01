// Main application entry point: wires UI views, 3D WebGL tear physics,
// card reveal ceremony, market, trophies, binder, and LocalSaveStore.

import { FACTIONS, RARITIES, PACK_KINDS } from './data/factions.js';
import { CANON_CARDS } from './data/characters.js';
import { resolveCardByKey } from './engine/generator.js';
import { openPackDraw, effectivePackWeights } from './engine/gacha.js';
import {
  expNeededForLevel,
  applyDrawnCardsToSave,
  getMarketState,
  TROPHIES,
  evaluateTrophies,
} from './engine/level_market.js';
import { LocalSaveStore, probeTunnelEndpoint, uploadSaveToCloud } from './storage/store.js';
import { sound } from './audio/synth.js';
import { SkyAndFx } from './render/sky_fx.js';
import { Pack3DRenderer, renderPackThumb } from './render/pack3d.js';
import { renderFullCard, renderBinderMiniCard, attachCardTilt } from './render/card_view.js';

const $ = (id) => document.getElementById(id);

const store = new LocalSaveStore();
let save = store.load();
sound.setEnabled(save.sound !== false);

// Views & Elements
const views = {
  home: $('homeView'),
  result: $('resultView'),
  market: $('marketView'),
  trophy: $('trophyView'),
  binder: $('binderView'),
};

const fxEngine = new SkyAndFx($('sky'), $('fx'), $('ribbons'));
const pack3d = new Pack3DRenderer($('pack3d'));
attachCardTilt($('personCard'));

let currentView = 'home';
let returnViewFromResult = 'home';
let revealQueue = [];
let revealIndex = 0;
let revealSummary = null;
let binderScope = 'all'; // 'all' | 'fav' | 'canon'
let binderRarity = 'ALL';
let binderFaction = 'ALL';
let pendingNamedPack = null;
let tunnelBaseUrl = '';

// Toast notifications
let toastTimer = 0;
function showToast(msg, duration = 2600) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, duration);
}

function persist() {
  store.save(save);
  updateHeaderStats();
}

function updateHeaderStats() {
  $('shardsBadge').textContent = `胶质结晶: ${save.shards || 0}`;
  $('pityBadge').textContent = `UR 保底计数: ${save.urPity || 0}/60`;
  $('soundBtn').textContent = save.sound !== false ? '音效: 开' : '音效: 关';

  const lv = save.level?.lv || 1;
  const exp = save.level?.exp || 0;
  const need = expNeededForLevel(lv);
  $('levelNum').textContent = `LV.${lv}`;
  $('levelFill').style.width = `${Math.min(100, Math.round((exp / need) * 100))}%`;
  $('levelExpTxt').textContent = `${exp} / ${need} EXP`;
}

function getOwnedPackKeys() {
  return Object.keys(save.packs || {}).filter((k) => (save.packs[k] || 0) > 0 && PACK_KINDS[k]);
}

function ensureActivePack() {
  const owned = getOwnedPackKeys();
  if (owned.length === 0) {
    save.currentPack = 'base';
    return null;
  }
  if (!owned.includes(save.currentPack)) {
    save.currentPack = owned[0];
  }
  return save.currentPack;
}

function renderTrayAndStage() {
  const activeKey = ensureActivePack();
  const owned = getOwnedPackKeys();
  const totalCount = owned.reduce((sum, k) => sum + (save.packs[k] || 0), 0);
  $('trayTotalTxt').textContent = `共 ${totalCount} 包`;

  const packWrap = $('packWrap');
  const emptyActions = $('emptyPackActions');
  const pouchHit = $('pouchHit');
  const tearGuide = $('tearGuide');

  if (!activeKey) {
    packWrap.classList.add('empty');
    pouchHit.disabled = true;
    tearGuide.hidden = true;
    emptyActions.hidden = false;
    $('activePackName').textContent = '卡包托盘已空';
    $('activePackSub').textContent = '前往补给市场免费领取基础包或兑换主题卡包';
    pack3d.setPack('base');
  } else {
    packWrap.classList.remove('empty');
    pouchHit.disabled = false;
    tearGuide.hidden = false;
    emptyActions.hidden = true;
    const kind = PACK_KINDS[activeKey];
    const cnt = save.packs[activeKey] || 0;
    $('activePackName').textContent = kind.name;
    $('activePackSub').textContent = `${kind.subtitle} · 剩余 ${cnt} 包`;
    pack3d.setPack(activeKey);
  }

  const tray = $('tray');
  tray.innerHTML = '';
  for (const key of owned) {
    const kind = PACK_KINDS[key];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `tray-item ${key === activeKey ? 'active' : ''}`;
    btn.setAttribute('role', 'listitem');
    btn.innerHTML = `
      <canvas></canvas>
      <span class="tray-name">${kind.name}</span>
      <span class="tray-count">${save.packs[key]}</span>
    `;
    renderPackThumb(btn.querySelector('canvas'), key);
    btn.addEventListener('click', () => {
      sound.playSelect();
      save.currentPack = key;
      persist();
      renderTrayAndStage();
    });
    tray.appendChild(btn);
  }
}

function switchView(name) {
  currentView = name;
  for (const [k, el] of Object.entries(views)) {
    el.hidden = k !== name;
  }
  document.querySelectorAll('.dock-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === name);
  });

  if (name === 'home') renderTrayAndStage();
  if (name === 'market') renderMarket();
  if (name === 'trophy') renderTrophies();
  if (name === 'binder') renderBinder();
}

// =============================================================================
// 3D Pack Animation Loop & Tear Gesture Physics
// =============================================================================
let tearing = false;
let animTearActive = false;
let gripState = null;

function stageLoop(now) {
  if (currentView === 'home') {
    pack3d.render(now);
  }
  requestAnimationFrame(stageLoop);
}
requestAnimationFrame(stageLoop);

function startOpeningPack(packKey, customName = '') {
  if ((save.packs[packKey] || 0) <= 0 || animTearActive) return;

  const kind = PACK_KINDS[packKey];
  if (kind.namedMode && !customName) {
    openNamedDialog(packKey);
    return;
  }

  animTearActive = true;
  sound.tearStart();
  const start = performance.now();
  const tearDur = 520;
  const flyDur = 320;

  const step = (now) => {
    const dt = now - start;
    if (dt < tearDur) {
      const p = dt / tearDur;
      pack3d.tear = Math.min(1, p);
      sound.tearDrive(16, pack3d.tear);
      fxEngine.emitTearSparks(pack3d.tear, kind.glow);
      requestAnimationFrame(step);
    } else if (dt < tearDur + flyDur) {
      sound.tearStop();
      const fp = (dt - tearDur) / flyDur;
      pack3d.tear = 1;
      pack3d.fly = fp;
      requestAnimationFrame(step);
    } else {
      pack3d.tear = 0;
      pack3d.fly = 0;
      animTearActive = false;
      commitAndRevealPack(packKey, customName);
    }
  };
  requestAnimationFrame(step);
}

function commitAndRevealPack(packKey, customName = '') {
  if ((save.packs[packKey] || 0) <= 0) return;
  save.packs[packKey] -= 1;
  if (save.packs[packKey] <= 0) delete save.packs[packKey];

  const drawn = openPackDraw(packKey, save, { customName });
  const summary = applyDrawnCardsToSave(save, drawn);
  const { newlyUnlocked } = evaluateTrophies(save);
  persist();

  if (summary.levelUps.length > 0) {
    const topLv = summary.levelUps[summary.levelUps.length - 1].level;
    setTimeout(() => {
      sound.playLevelUp();
      showToast(`升级至 LV.${topLv}，获得新卡包补给`);
    }, 350);
  }

  if (newlyUnlocked.length > 0) {
    setTimeout(() => {
      sound.playTrophy();
      showToast(`解锁奖杯: ${newlyUnlocked.map((t) => t.name).join('、')}`);
    }, 900);
  }

  revealQueue = drawn;
  revealIndex = 0;
  revealSummary = summary;
  returnViewFromResult = 'home';
  switchView('result');
  showRevealCard(0);
}

function showRevealCard(idx) {
  const card = revealQueue[idx];
  if (!card) return;
  const isNew = revealSummary?.newlyCollected?.includes(card.key);

  renderFullCard($('personCard'), card, {
    animate: true,
    count: save.counts[card.key] || 1,
    showNewBadge: true,
  });

  // Update UR/SSR burst ceremony
  const rect = $('personCard').getBoundingClientRect();
  const cx = rect.left + rect.width / 2 || window.innerWidth / 2;
  const cy = rect.top + rect.height / 2 || window.innerHeight * 0.45;
  fxEngine.burst(cx, cy, card.tier);
  sound.playReveal(card.tier);

  if (card.tier === 4) {
    const flash = $('urFlash');
    flash.classList.add('active');
    setTimeout(() => flash.classList.remove('active'), 480);
  }

  $('resultProgress').hidden = revealQueue.length <= 1;
  $('resultProgress').textContent = `${idx + 1} / ${revealQueue.length}${isNew ? ' · 新档案' : ''}`;

  updateFavBtn(card.key);
  const nextBtn = $('nextCardBtn');
  if (idx < revealQueue.length - 1) {
    nextBtn.textContent = `下一张 (${idx + 2}/${revealQueue.length})`;
  } else {
    nextBtn.textContent = '收入档案并返回';
  }
}

function updateFavBtn(cardKey) {
  const fav = !!save.favorites[cardKey];
  const btn = $('favBtn');
  btn.textContent = fav ? '已收藏' : '收藏档案';
  btn.classList.toggle('fav-active', fav);
  btn.dataset.key = cardKey;
}

// Pointer / Touch Drag-to-Tear or Click-to-Open
const pouchHit = $('pouchHit');
pouchHit.addEventListener('pointerdown', (e) => {
  const activeKey = ensureActivePack();
  if (!activeKey || animTearActive) return;
  const kind = PACK_KINDS[activeKey];
  if (kind.namedMode) {
    openNamedDialog(activeKey);
    return;
  }
  pouchHit.setPointerCapture(e.pointerId);
  const rect = pouchHit.getBoundingClientRect();
  gripState = {
    pointerId: e.pointerId,
    startX: e.clientX,
    lastX: e.clientX,
    width: rect.width || 240,
    dragged: false,
    packKey: activeKey,
  };
  tearing = true;
  sound.tearStart();
});

pouchHit.addEventListener('pointermove', (e) => {
  const rect = pouchHit.getBoundingClientRect();
  if (!gripState && rect.width) {
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    pack3d.hoverYaw = nx * 0.36;
    pack3d.hoverPitch = -ny * 0.24;
    return;
  }
  if (!gripState || e.pointerId !== gripState.pointerId) return;

  const dx = e.clientX - gripState.startX;
  const vx = e.clientX - gripState.lastX;
  gripState.lastX = e.clientX;

  if (Math.abs(dx) > 8) gripState.dragged = true;
  const progress = Math.max(0, Math.min(1, dx / (gripState.width * 0.68)));
  pack3d.tear = progress;
  sound.tearDrive(vx, progress);
  if (progress > 0.05) {
    const kind = PACK_KINDS[gripState.packKey] || PACK_KINDS.base;
    fxEngine.emitTearSparks(progress, kind.glow);
  }

  if (progress >= 0.92) {
    const pk = gripState.packKey;
    gripState = null;
    tearing = false;
    sound.tearStop();
    pack3d.tear = 1;
    animTearActive = true;
    const flyStart = performance.now();
    const finishFly = (now) => {
      const fp = Math.min(1, (now - flyStart) / 260);
      pack3d.fly = fp;
      if (fp < 1) {
        requestAnimationFrame(finishFly);
      } else {
        pack3d.tear = 0;
        pack3d.fly = 0;
        animTearActive = false;
        commitAndRevealPack(pk);
      }
    };
    requestAnimationFrame(finishFly);
  }
});

const releaseGrip = (e) => {
  if (!gripState || (e && e.pointerId !== gripState.pointerId)) return;
  const { dragged, packKey } = gripState;
  gripState = null;
  tearing = false;
  sound.tearStop();

  if (!dragged) {
    // Simple click/tap: run full tear animation
    startOpeningPack(packKey);
  } else if (pack3d.tear > 0.55) {
    startOpeningPack(packKey);
  } else {
    // Spring back
    const startVal = pack3d.tear;
    const t0 = performance.now();
    const spring = (now) => {
      const p = Math.min(1, (now - t0) / 180);
      pack3d.tear = startVal * (1 - p);
      if (p < 1 && !tearing) requestAnimationFrame(spring);
    };
    requestAnimationFrame(spring);
  }
};

pouchHit.addEventListener('pointerup', releaseGrip);
pouchHit.addEventListener('pointercancel', releaseGrip);
pouchHit.addEventListener('pointerleave', () => {
  pack3d.hoverYaw = 0;
  pack3d.hoverPitch = 0;
});

// Named pack dialog
function openNamedDialog(packKey) {
  pendingNamedPack = packKey;
  const kind = PACK_KINDS[packKey];
  $('namedDialogTitle').textContent = kind.name;
  $('namedDialogDesc').textContent = kind.id === 'pastLife'
    ? '相同的名字在因果回响中永远对应同一位能力者；若输入原著角色名将产生直接共鸣。'
    : '输入任意名字，在幻想城九大能力系别中觉醒全新平行档案。';
  $('namedInput').value = '';
  $('namedDialog').showModal();
  $('namedInput').focus();
}

$('namedCancelBtn').addEventListener('click', () => $('namedDialog').close());
$('namedConfirmBtn').addEventListener('click', () => {
  const val = $('namedInput').value.trim() || '无名旅人';
  $('namedDialog').close();
  if (pendingNamedPack) {
    const pk = pendingNamedPack;
    pendingNamedPack = null;
    startOpeningPack(pk, val);
  }
});

// Result controls
$('nextCardBtn').addEventListener('click', () => {
  if (revealIndex < revealQueue.length - 1) {
    revealIndex += 1;
    sound.playFlip();
    showRevealCard(revealIndex);
  } else {
    sound.playClick();
    switchView(returnViewFromResult);
  }
});

$('resultBackBtn').addEventListener('click', () => {
  sound.playClick();
  switchView(returnViewFromResult);
});

$('favBtn').addEventListener('click', () => {
  const key = $('favBtn').dataset.key;
  if (!key) return;
  if (save.favorites[key]) {
    delete save.favorites[key];
  } else {
    save.favorites[key] = true;
  }
  sound.playSelect();
  const { newlyUnlocked } = evaluateTrophies(save);
  persist();
  updateFavBtn(key);
  if (newlyUnlocked.length > 0) {
    sound.playTrophy();
    showToast(`解锁奖杯: ${newlyUnlocked.map((t) => t.name).join('、')}`);
  }
});

// =============================================================================
// Market View
// =============================================================================
function formatCountdown(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function renderMarket() {
  const now = Date.now();
  const state = getMarketState(save, now);
  persist();

  $('marketTimer').textContent = `货架刷新倒计时 ${formatCountdown(state.nextRefreshAt - now)}`;

  const freeBtn = $('claimFreeBtn');
  if (state.freeReady) {
    freeBtn.disabled = false;
    freeBtn.textContent = '免费领取基础包';
    $('freePackInfo').textContent = '当前可免费领取 1 包幻想城基础包';
  } else {
    freeBtn.disabled = true;
    freeBtn.textContent = `冷却中 (${formatCountdown(state.freeRemainingMs)})`;
    $('freePackInfo').textContent = '每次免费补给冷却 3 分钟';
  }

  const goldBtn = $('claimGoldBtn');
  if (state.goldReady) {
    goldBtn.disabled = false;
    goldBtn.textContent = `领取里程碑奖励 (LV.${state.nextGoldMilestone})`;
  } else {
    goldBtn.disabled = true;
    goldBtn.textContent = `需达到 LV.${state.nextGoldMilestone}`;
  }

  const grid = $('marketGrid');
  grid.innerHTML = '';
  for (const item of state.items) {
    const el = document.createElement('div');
    el.className = 'panel-card';
    el.innerHTML = `
      <canvas class="market-thumb"></canvas>
      <strong>${item.pack.name}</strong>
      <span class="section-sub">${item.tag} · ${item.pack.subtitle}</span>
      <button type="button" class="btn-primary" style="margin-top:auto;padding:8px 14px;font-size:13px"
        ${item.bought || (save.shards || 0) < item.cost ? 'disabled' : ''}>
        ${item.bought ? '本轮已兑换' : `兑换 (${item.cost} 结晶)`}
      </button>
    `;
    renderPackThumb(el.querySelector('canvas'), item.key);
    const btn = el.querySelector('button');
    btn.addEventListener('click', () => {
      if (item.bought || (save.shards || 0) < item.cost) return;
      save.shards -= item.cost;
      save.packs[item.key] = (save.packs[item.key] || 0) + 1;
      save.currentPack = item.key;
      save.market.purchased[item.slotId] = true;
      sound.playBuy();
      persist();
      showToast(`已兑换: ${item.pack.name}`);
      renderMarket();
    });
    grid.appendChild(el);
  }
}

$('claimFreeBtn').addEventListener('click', () => {
  const now = Date.now();
  const state = getMarketState(save, now);
  if (!state.freeReady) return;
  save.stats.lastFreePackAt = now;
  save.packs.base = (save.packs.base || 0) + 1;
  save.currentPack = 'base';
  sound.playBuy();
  persist();
  showToast('已领取免费幻想城基础包');
  renderMarket();
});

$('claimGoldBtn').addEventListener('click', () => {
  const state = getMarketState(save);
  if (!state.goldReady) return;
  save.market.goldClaimMilestone = state.nextGoldMilestone;
  save.packs.gold = (save.packs.gold || 0) + 1;
  save.currentPack = 'gold';
  sound.playLevelUp();
  persist();
  showToast('已领取原初光能典藏包');
  renderMarket();
});

setInterval(() => {
  if (currentView === 'market') renderMarket();
}, 1000);

// =============================================================================
// Trophies View
// =============================================================================
function renderTrophies() {
  const { ctx } = evaluateTrophies(save);
  persist();

  const unlockedCount = TROPHIES.filter((t) => !!save.trophies[t.id]).length;
  $('trophySummary').textContent = `已解锁 ${unlockedCount} / ${TROPHIES.length} · 累计开包 ${ctx.packsOpened}`;

  const grid = $('trophyGrid');
  grid.innerHTML = '';
  for (const t of TROPHIES) {
    const unlocked = !!save.trophies[t.id];
    const packName = PACK_KINDS[t.rewardPack]?.name || '卡包';
    const el = document.createElement('div');
    el.className = `panel-card trophy-item ${unlocked ? 'unlocked' : ''}`;
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center">
        <strong>${t.name}</strong>
        <span class="pill-badge">${unlocked ? '已达成' : '未解锁'}</span>
      </div>
      <p class="section-sub" style="margin:0">${t.desc}</p>
      <span class="section-sub" style="margin-top:auto;color:var(--gold)">奖励: ${packName} + ${t.rewardShards} 结晶</span>
    `;
    grid.appendChild(el);
  }
}

// =============================================================================
// Binder View
// =============================================================================
function renderBinder() {
  const allResolved = save.cards.map((k) => resolveCardByKey(k)).filter(Boolean);
  const canonOwned = allResolved.filter((c) => c.isCanon).length;
  $('binderStats').textContent = `已收录 ${allResolved.length} 份档案（原著角色 ${canonOwned} / ${CANON_CARDS.length}）`;

  // Scope + Rarity filters
  const tabRow = $('binderTabRow');
  tabRow.innerHTML = '';
  const scopes = [
    ['all', '全部'],
    ['canon', '仅原著'],
    ['fav', '已收藏'],
  ];
  for (const [id, label] of scopes) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `filter-chip ${binderScope === id ? 'active' : ''}`;
    b.textContent = label;
    b.addEventListener('click', () => {
      binderScope = id;
      renderBinder();
    });
    tabRow.appendChild(b);
  }

  for (const r of ['ALL', 'UR', 'SSR', 'SR', 'R', 'N']) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `filter-chip ${binderRarity === r ? 'active' : ''}`;
    b.textContent = r === 'ALL' ? '全稀有度' : r;
    b.addEventListener('click', () => {
      binderRarity = r;
      renderBinder();
    });
    tabRow.appendChild(b);
  }

  // Faction filter row
  const facRow = $('binderFactionRow');
  facRow.innerHTML = '';
  for (const facId of ['ALL', ...FACTIONS.map((f) => f.id)]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `filter-chip ${binderFaction === facId ? 'active' : ''}`;
    b.textContent = facId === 'ALL' ? '全系别' : facId;
    b.addEventListener('click', () => {
      binderFaction = facId;
      renderBinder();
    });
    facRow.appendChild(b);
  }

  const filtered = allResolved
    .filter((c) => {
      if (binderScope === 'fav' && !save.favorites[c.key]) return false;
      if (binderScope === 'canon' && !c.isCanon) return false;
      if (binderRarity !== 'ALL' && c.rarity !== binderRarity) return false;
      if (binderFaction !== 'ALL' && c.faction !== binderFaction) return false;
      return true;
    })
    .sort((a, b) => b.tier - a.tier || b.rating - a.rating || b.score - a.score);

  const grid = $('binderGrid');
  grid.innerHTML = '';
  if (filtered.length === 0) {
    grid.innerHTML = '<p class="section-sub">当前筛选条件下暂无已收录档案，去开启几包卡包吧。</p>';
    return;
  }

  for (const card of filtered) {
    const mini = renderBinderMiniCard(card, save.counts[card.key] || 1, !!save.favorites[card.key]);
    mini.addEventListener('click', () => {
      sound.playSelect();
      revealQueue = [card];
      revealIndex = 0;
      revealSummary = null;
      returnViewFromResult = 'binder';
      switchView('result');
      renderFullCard($('personCard'), card, {
        animate: true,
        count: save.counts[card.key] || 1,
        showNewBadge: false,
      });
      $('resultProgress').hidden = true;
      $('nextCardBtn').textContent = '返回图鉴';
      updateFavBtn(card.key);
    });
    grid.appendChild(mini);
  }
}

// =============================================================================
// Info, Odds, Save Management & Phase 2 Tunnel Status
// =============================================================================
$('oddsBtn').addEventListener('click', () => {
  const activeKey = ensureActivePack() || 'base';
  const kind = PACK_KINDS[activeKey];
  const weights = effectivePackWeights(kind, save.level.lv, save.urPity);
  const sum = weights.reduce((a, b) => a + b, 0);
  const rows = RARITIES.map((r, i) => {
    const pct = ((weights[i] / sum) * 100).toFixed(2);
    return `<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.08)">
      <span>${r.id} · ${r.name}</span><strong>${pct}%</strong>
    </div>`;
  }).join('');

  $('infoDialogTitle').textContent = `当前卡包几率 (${kind.name})`;
  $('infoDialogBody').innerHTML = `
    <p class="section-sub" style="margin-top:0">全城共收录 ${CANON_CARDS.length} 份《遗落的能力》原著档案（含核心角色多时期形态）及 10,000,000 份程序化能力者居民档案。</p>
    ${rows}
    <p class="section-sub" style="margin-top:10px">
      [保底规则] 连续 60 包未出 UR 时下包必出 UR；连续 4 包未出 SR+ 时自动触发 SR+ 保底。每抽到 1 张重复卡牌可获双倍「胶质结晶」。
    </p>
  `;
  $('infoDialog').showModal();
});

$('uploadCloudBtn').addEventListener('click', () => {
  const defaultUrl = tunnelBaseUrl || (location.hostname === '127.0.0.1' || location.hostname === 'localhost' ? 'http://127.0.0.1:18081' : '');
  $('infoDialogTitle').textContent = '上传云端 · 同步至 QQ 樱莲';
  $('infoDialogBody').innerHTML = `
    <p class="section-sub" style="margin-top:0">
      仅在你手动点击上传时，才会将当前浏览器的本地存档发送至你电脑上的 SakuraLotusBot，并返回一个一次性同步验证码。
    </p>
    <label class="section-sub" for="cloudEndpointInput" style="display:block;margin-top:8px">电脑端同步接口地址</label>
    <input type="text" class="dialog-input" id="cloudEndpointInput" value="${defaultUrl}" placeholder="由 endpoint.json 自动填充，或填 http://127.0.0.1:18081">
    <div id="cloudResultBox" style="margin:8px 0"></div>
    <div class="dialog-actions">
      <button type="button" class="btn-primary" id="doCloudUploadBtn">上传并生成验证码</button>
    </div>
  `;

  $('doCloudUploadBtn').addEventListener('click', async () => {
    const btn = $('doCloudUploadBtn');
    const urlInput = $('cloudEndpointInput').value.trim();
    const box = $('cloudResultBox');
    btn.disabled = true;
    btn.textContent = '正在连接电脑端...';
    box.innerHTML = '';

    const res = await uploadSaveToCloud(urlInput, save);
    btn.disabled = false;
    btn.textContent = '重新生成验证码';

    if (!res.ok) {
      box.innerHTML = `<p class="section-sub" style="color:#ff9fb2;margin:6px 0">${res.message}</p>`;
      return;
    }

    box.innerHTML = `
      <div class="panel-card" style="text-align:center;border-color:var(--gold)">
        <span class="section-sub">请在 QQ 群内发送以下指令完成绑定同步（${Math.round(res.expiresIn / 60)} 分钟内有效）</span>
        <strong style="font-size:24px;letter-spacing:0.14em;color:var(--gold2);margin:4px 0">${res.command}</strong>
        <button type="button" class="btn-ghost" id="copySyncCmdBtn">复制同步指令</button>
      </div>
    `;
    $('copySyncCmdBtn').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(res.command);
        showToast(`已复制: ${res.command}`);
      } catch {
        showToast(`请手动发送: ${res.command}`);
      }
    });
  });

  $('infoDialog').showModal();
});

$('syncBtn').addEventListener('click', () => {
  $('infoDialogTitle').textContent = '存档与联机接入管理';
  $('infoDialogBody').innerHTML = `
    <p class="section-sub" style="margin-top:0">
      当前运行于第一阶段纯前端模式（数据实时保存于浏览器 localStorage）。后续启用方案 A2 时，将通过 SakuraLotusBot 的 Cloudflare Quick Tunnel 同步到你的电脑存储。
    </p>
    <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
      <button type="button" class="btn-ghost" id="exportSaveBtn">导出存档 JSON 备份</button>
      <label class="btn-ghost" style="text-align:center;cursor:pointer">
        导入存档 JSON 恢复
        <input type="file" id="importSaveInput" accept="application/json" hidden>
      </label>
      <button type="button" class="btn-ghost" id="resetSaveBtn" style="color:#ff8ea6;border-color:rgba(255,142,166,0.35)">重置本地存档</button>
    </div>
  `;

  $('exportSaveBtn').addEventListener('click', () => {
    const blob = new Blob([store.exportJson(save)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fantasy_city_cards_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出本地存档 JSON');
  });

  $('importSaveInput').addEventListener('change', async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      save = store.importJson(txt);
      $('infoDialog').close();
      persist();
      switchView('home');
      showToast('存档导入成功');
    } catch {
      showToast('导入失败：JSON 格式无效');
    }
  });

  $('resetSaveBtn').addEventListener('click', () => {
    if (!confirm('确认清空当前浏览器 localStorage 存档并重新开始吗？')) return;
    save = store.reset();
    $('infoDialog').close();
    persist();
    switchView('home');
    showToast('存档已重置');
  });

  $('infoDialog').showModal();
});

$('infoCloseBtn').addEventListener('click', () => $('infoDialog').close());

$('soundBtn').addEventListener('click', () => {
  save.sound = !(save.sound !== false);
  sound.setEnabled(save.sound);
  if (save.sound) sound.playSelect();
  persist();
});

$('goMarketBtn').addEventListener('click', () => {
  sound.playClick();
  switchView('market');
});

document.querySelectorAll('.dock-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.playClick();
    switchView(btn.dataset.view);
  });
});

// Boot
updateHeaderStats();
renderTrayAndStage();
probeTunnelEndpoint().then((cfg) => {
  if (cfg.mode !== 'local' && cfg.apiBaseUrl) {
    tunnelBaseUrl = cfg.apiBaseUrl;
    $('modeBadge').textContent = '已发现云端隧道 (可手动上传)';
  }
});
