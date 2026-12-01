// SaveStore abstraction: Phase 1 uses LocalSaveStore (localStorage + JSON export/import).
// Designed cleanly for Phase 2 (Approach A2: SakuraLotusBot via Cloudflare Quick Tunnel).

export const STORAGE_KEY = 'fantasy_city_cards_save_v1';

function makeClientId() {
  return `fc_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

export function createInitialSave() {
  return {
    version: 1,
    clientId: makeClientId(),
    mode: 'local',
    bindInfo: null, // Reserved for Phase 2 QQ Bot binding { nickname, sessionToken }
    packs: {
      base: 4,
      academy: 2,
      tower: 1,
      pastLife: 1,
    },
    currentPack: 'base',
    level: {
      lv: 1,
      exp: 0,
    },
    shards: 120,
    urPity: 0,
    dramaCounter: 0,
    cards: [],          // Array of unique collected card keys (in acquisition order)
    counts: {},         // Map: cardKey -> draw count
    favorites: {},      // Map: cardKey -> true
    trophies: {},       // Map: trophyId -> unlockedTimestamp
    market: {
      epoch: -1,
      items: [],
      purchased: {},
      freeClaimedEpoch: -1,
      goldClaimMilestone: 0,
    },
    stats: {
      packsOpened: 0,
      cardsDrawn: 0,
      lastFreePackAt: 0,
      createdAt: Date.now(),
    },
    sound: true,
  };
}

export function normalizeSave(raw) {
  const base = createInitialSave();
  if (!raw || typeof raw !== 'object') return base;

  const out = {
    ...base,
    ...raw,
    level: { ...base.level, ...(raw.level || {}) },
    packs: { ...base.packs, ...(raw.packs || {}) },
    counts: { ...(raw.counts || {}) },
    favorites: { ...(raw.favorites || {}) },
    trophies: { ...(raw.trophies || {}) },
    market: { ...base.market, ...(raw.market || {}), purchased: { ...(raw.market?.purchased || {}) } },
    stats: { ...base.stats, ...(raw.stats || {}) },
  };

  if (!Array.isArray(out.cards)) out.cards = [];
  // Ensure every pack count is a non-negative integer
  for (const k of Object.keys(out.packs)) {
    out.packs[k] = Math.max(0, Math.floor(Number(out.packs[k]) || 0));
  }
  return out;
}

export class LocalSaveStore {
  constructor(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    this.storage = storage;
  }

  load() {
    if (!this.storage) return createInitialSave();
    try {
      const txt = this.storage.getItem(STORAGE_KEY);
      if (!txt) return createInitialSave();
      return normalizeSave(JSON.parse(txt));
    } catch {
      return createInitialSave();
    }
  }

  save(state) {
    if (!this.storage) return false;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  reset() {
    const fresh = createInitialSave();
    this.save(fresh);
    return fresh;
  }

  exportJson(state) {
    return JSON.stringify(state, null, 2);
  }

  importJson(text) {
    const parsed = JSON.parse(text);
    const normalized = normalizeSave(parsed);
    this.save(normalized);
    return normalized;
  }
}

// Phase 2 A2 Discovery Hook: checks ./endpoint.json when hosted on GitHub Pages
export async function probeTunnelEndpoint(url = './endpoint.json') {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return { mode: 'local', apiBaseUrl: '' };
    const cfg = await res.json();
    if (cfg && cfg.apiBaseUrl) {
      return { mode: cfg.mode || 'tunnel', apiBaseUrl: String(cfg.apiBaseUrl).replace(/\/+$/, '') };
    }
  } catch {
    // Fallback silently to local mode
  }
  return { mode: 'local', apiBaseUrl: '' };
}

// Manual cloud upload: sends local save to the user's PC Bot API and receives a short-lived QQ bind/sync code.
export async function uploadSaveToCloud(apiBaseUrl, saveState, timeoutMs = 8000) {
  const base = String(apiBaseUrl || '').trim().replace(/\/+$/, '');
  if (!base) {
    return { ok: false, reason: 'NO_ENDPOINT', message: '尚未配置本地电脑端同步地址（endpoint.json 仍为本地模式）' };
  }
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetch(`${base}/api/fcards/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: saveState.clientId || '',
        save: saveState,
      }),
      signal: ctrl?.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return { ok: false, reason: 'API_ERROR', message: data.error || `服务端返回异常 (${res.status})` };
    }
    return {
      ok: true,
      code: String(data.code || ''),
      expiresIn: Number(data.expiresIn || 300),
      command: `同步 ${String(data.code || '')}`,
    };
  } catch (err) {
    return {
      ok: false,
      reason: 'NETWORK_ERROR',
      message: err?.name === 'AbortError' ? '连接电脑端超时，请确认 SakuraLotusBot 与内网穿透已启动' : '无法连接到电脑端接口，请确认本地服务是否已开启',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
