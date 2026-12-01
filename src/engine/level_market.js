// Progression, EXP/Leveling, Rotating Market, and Trophy Achievements.

import { FACTIONS, PACK_KINDS } from '../data/factions.js';
import { resolveCardByKey } from './generator.js';
import { rngFor } from './rng.js';

export const EXP_BY_TIER = [3, 8, 22, 65, 180];
export const SHARDS_NEW_BY_TIER = [4, 10, 26, 70, 180];
export const SHARDS_DUP_BY_TIER = [8, 20, 50, 140, 360];

export function expNeededForLevel(lv) {
  return Math.round(24 + lv * 10 + Math.pow(lv, 1.32) * 3);
}

export function levelRewardsFor(lv) {
  const rewards = ['base'];
  if (lv % 2 === 0) {
    const fac = FACTIONS[(lv / 2 - 1) % FACTIONS.length];
    rewards.push(`faction_${fac.code.toLowerCase()}`);
  } else {
    rewards.push(lv % 3 === 0 ? 'academy' : 'market');
  }
  if (lv % 5 === 0) {
    rewards.push(lv % 10 === 0 ? 'gold' : 'tower');
  }
  if (lv % 6 === 0) {
    rewards.push('pastLife');
  }
  return rewards;
}

export function applyDrawnCardsToSave(save, drawnCards) {
  const newlyCollected = [];
  let expGain = 0;
  let shardGain = 0;
  let hitUr = false;
  let hitSrPlus = false;

  for (const card of drawnCards) {
    const isNew = !save.counts[card.key];
    if (isNew) {
      save.cards.push(card.key);
      newlyCollected.push(card.key);
    }
    save.counts[card.key] = (save.counts[card.key] || 0) + 1;
    expGain += EXP_BY_TIER[card.tier] ?? 3;
    shardGain += isNew ? (SHARDS_NEW_BY_TIER[card.tier] ?? 4) : (SHARDS_DUP_BY_TIER[card.tier] ?? 8);
    if (card.tier === 4) hitUr = true;
    if (card.tier >= 2) hitSrPlus = true;
  }

  save.stats.packsOpened = (save.stats.packsOpened || 0) + 1;
  save.stats.cardsDrawn = (save.stats.cardsDrawn || 0) + drawnCards.length;
  save.shards = (save.shards || 0) + shardGain;

  save.urPity = hitUr ? 0 : (save.urPity || 0) + 1;
  save.dramaCounter = hitSrPlus ? 0 : (save.dramaCounter || 0) + 1;

  // Level up loop
  save.level.exp += expGain;
  const levelUps = [];
  while (save.level.exp >= expNeededForLevel(save.level.lv)) {
    save.level.exp -= expNeededForLevel(save.level.lv);
    save.level.lv += 1;
    const rewardPacks = levelRewardsFor(save.level.lv);
    for (const pk of rewardPacks) {
      save.packs[pk] = (save.packs[pk] || 0) + 1;
    }
    levelUps.push({ level: save.level.lv, packs: rewardPacks });
  }

  return { newlyCollected, expGain, shardGain, levelUps };
}

// Rotating Market (refreshes every 10 minutes)
export const MARKET_INTERVAL_MS = 10 * 60 * 1000;
export const FREE_PACK_COOLDOWN_MS = 3 * 60 * 1000;

const MARKET_CATALOG = [
  { key: 'academy', cost: 40, tag: '学园补给' },
  { key: 'market', cost: 65, tag: '暗巷密档' },
  { key: 'lab', cost: 75, tag: '禁区样本' },
  { key: 'tower', cost: 95, tag: '高塔共鸣' },
  { key: 'pastLife', cost: 70, tag: '因果溯源' },
  { key: 'namesake', cost: 60, tag: '平行残影' },
  { key: 'gold', cost: 180, tag: '至高法则' },
  ...FACTIONS.map((f) => ({
    key: `faction_${f.code.toLowerCase()}`,
    cost: 55,
    tag: f.short + '定向',
  })),
];

export function getMarketState(save, now = Date.now()) {
  const epoch = Math.floor(now / MARKET_INTERVAL_MS);
  const nextRefreshAt = (epoch + 1) * MARKET_INTERVAL_MS;

  if (save.market.epoch !== epoch || !Array.isArray(save.market.items) || save.market.items.length === 0) {
    const rng = rngFor(`market:${epoch}`, 901);
    const pool = [...MARKET_CATALOG];
    const items = [];
    while (items.length < 4 && pool.length > 0) {
      const idx = Math.floor(rng() * pool.length);
      items.push(pool.splice(idx, 1)[0]);
    }
    save.market.epoch = epoch;
    save.market.items = items;
    save.market.purchased = {};
  }

  const lastFree = save.stats.lastFreePackAt || 0;
  const freeReady = now - lastFree >= FREE_PACK_COOLDOWN_MS;
  const freeRemainingMs = Math.max(0, FREE_PACK_COOLDOWN_MS - (now - lastFree));

  const nextGoldMilestone = (save.market.goldClaimMilestone || 0) + 5;
  const goldReady = save.level.lv >= nextGoldMilestone;

  return {
    epoch,
    nextRefreshAt,
    items: save.market.items.map((item, idx) => ({
      ...item,
      slotId: `${epoch}_${idx}`,
      pack: PACK_KINDS[item.key] || PACK_KINDS.base,
      bought: !!save.market.purchased[`${epoch}_${idx}`],
    })),
    freeReady,
    freeRemainingMs,
    nextGoldMilestone,
    goldReady,
  };
}

// Achievements / Trophies
export const TROPHIES = [
  {
    id: 'first_pack',
    name: '初入幻想城',
    desc: '开启第 1 包能力者档案',
    rewardPack: 'academy',
    rewardShards: 30,
    check: (ctx) => ctx.packsOpened >= 1,
  },
  {
    id: 'ten_packs',
    name: '档案收集者',
    desc: '累计开启 10 包档案',
    rewardPack: 'tower',
    rewardShards: 60,
    check: (ctx) => ctx.packsOpened >= 10,
  },
  {
    id: 'all_factions',
    name: '九系共鸣',
    desc: '集齐九大能力系别至少各 1 张卡牌',
    rewardPack: 'gold',
    rewardShards: 120,
    check: (ctx) => ctx.factionCount >= 9,
  },
  {
    id: 'first_canon',
    name: '原著初遇',
    desc: '首次抽到《遗落的能力》原著有名角色',
    rewardPack: 'academy',
    rewardShards: 40,
    check: (ctx) => ctx.canonCount >= 1,
  },
  {
    id: 'hurricane_squad',
    name: '飓风新星',
    desc: '同时收录“飓风”成员中的至少 3 位（皮尔/华安/冰泉/安德/瑞比）',
    rewardPack: 'tower',
    rewardShards: 90,
    check: (ctx) => ['皮尔', '华安', '冰泉', '安德', '瑞比'].filter((n) => ctx.charKeys.has(n)).length >= 3,
  },
  {
    id: 'dual_forms',
    name: '命运的双面',
    desc: '同时拥有同一位原著角色的 2 种不同时期形态（如涵影、樱莲、未来、极夜、芙楠）',
    rewardPack: 'pastLife',
    rewardShards: 100,
    check: (ctx) => ctx.hasDualStage,
  },
  {
    id: 'high_rating',
    name: '0.90+ 法则临界',
    desc: '收录任意评定等级达到 0.90 及以上的档案',
    rewardPack: 'tower',
    rewardShards: 80,
    check: (ctx) => ctx.maxRating >= 0.90,
  },
  {
    id: 'first_ur',
    name: '原初之光',
    desc: '首次抽到 UR 稀有度档案',
    rewardPack: 'gold',
    rewardShards: 200,
    check: (ctx) => ctx.urCount >= 1,
  },
  {
    id: 'collection_30',
    name: '学园名录',
    desc: '图鉴去重收录达到 30 张',
    rewardPack: 'market',
    rewardShards: 90,
    check: (ctx) => ctx.uniqueCards >= 30,
  },
  {
    id: 'favorite_5',
    name: '珍藏瞬间',
    desc: '在图鉴中收藏至少 5 张心仪档案',
    rewardPack: 'namesake',
    rewardShards: 50,
    check: (ctx) => ctx.favoriteCount >= 5,
  },
];

export function evaluateTrophies(save) {
  const resolved = save.cards.map((k) => resolveCardByKey(k)).filter(Boolean);
  const factions = new Set(resolved.map((c) => c.faction));
  const charKeys = new Set(resolved.filter((c) => c.isCanon).map((c) => c.charKey));
  const stageCounts = {};
  let canonCount = 0;
  let urCount = 0;
  let maxRating = 0;

  for (const c of resolved) {
    if (c.isCanon) {
      canonCount += 1;
      stageCounts[c.charKey] = (stageCounts[c.charKey] || 0) + 1;
    }
    if (c.tier === 4) urCount += 1;
    if (c.rating > maxRating) maxRating = c.rating;
  }

  const ctx = {
    packsOpened: save.stats.packsOpened || 0,
    uniqueCards: resolved.length,
    factionCount: factions.size,
    canonCount,
    charKeys,
    hasDualStage: Object.values(stageCounts).some((n) => n >= 2),
    maxRating,
    urCount,
    favoriteCount: Object.keys(save.favorites || {}).filter((k) => save.favorites[k]).length,
  };

  const newlyUnlocked = [];
  for (const t of TROPHIES) {
    if (!save.trophies[t.id] && t.check(ctx)) {
      save.trophies[t.id] = Date.now();
      if (t.rewardPack) {
        save.packs[t.rewardPack] = (save.packs[t.rewardPack] || 0) + 1;
      }
      if (t.rewardShards) {
        save.shards = (save.shards || 0) + t.rewardShards;
      }
      newlyUnlocked.push(t);
    }
  }
  return { ctx, newlyUnlocked };
}
