// Gacha draw engine: handles pack weights, level bonuses, UR pity, drama pacing,
// canon multi-stage matching, and deterministic Past-Life / Namesake packs.

import { TOTAL_ARCHIVE, FACTIONS, PACK_KINDS } from '../data/factions.js';
import { CANON_CARDS } from '../data/characters.js';
import { buildCanonCard, generateCitizenCard } from './generator.js';
import { fnv1a32, rngFor, pick, pickWeighted } from './rng.js';

export function effectivePackWeights(packKind, level = 1, urPity = 0) {
  const base = [...(packKind.weights || [620, 270, 88, 20, 2])];
  const lvStep = Math.max(0, Math.min(40, level - 1));
  // Higher level gently lifts R/SR/SSR/UR shares
  if (base[0] > 0) base[0] = Math.max(180, Math.round(base[0] - lvStep * 4.5));
  base[1] = Math.round(base[1] + lvStep * 2.2);
  base[2] = Math.round(base[2] + lvStep * 1.4);
  base[3] = Math.round(base[3] + lvStep * 0.45);
  // Soft UR pity ramp starting after 25 packs without UR
  const pityBoost = urPity > 25 ? (urPity - 25) * 1.2 : 0;
  base[4] = Math.round(base[4] + lvStep * 0.08 + pityBoost);
  return base;
}

function rollTier(weights, rng) {
  const total = weights.reduce((a, b) => a + Math.max(0, b), 0);
  if (total <= 0) return 0;
  let r = rng() * total;
  for (let i = 0; i < weights.length; i += 1) {
    r -= Math.max(0, weights[i]);
    if (r <= 0) return i;
  }
  return 0;
}

function matchesFilter(canon, filter) {
  if (!filter) return true;
  if (filter.faction && canon.faction !== filter.faction) return false;
  if (filter.district && canon.district !== filter.district) return false;
  return true;
}

function pickCanonCandidate(tier, filter, ownedSet, canonBonus, rng) {
  const tierName = ['N', 'R', 'SR', 'SSR', 'UR'][tier];
  let pool = CANON_CARDS.filter((c) => c.rarity === tierName && matchesFilter(c, filter));
  if (pool.length === 0 && filter) {
    // Fallback to any matching faction/district canon card of adjacent tier
    pool = CANON_CARDS.filter((c) => matchesFilter(c, filter));
  }
  if (pool.length === 0) {
    pool = CANON_CARDS.filter((c) => c.rarity === tierName);
  }
  if (pool.length === 0) return null;

  // Canon probability by tier
  const baseCanonChance = [0, 0.22, 0.46, 0.72, 0.9][tier] ?? 0;
  const chance = Math.min(0.96, baseCanonChance * (canonBonus || 1));
  if (rng() > chance) return null;

  // Prefer unowned canon cards slightly so collection progresses smoothly
  const unowned = pool.filter((c) => !ownedSet.has(c.id));
  const candidates = unowned.length > 0 && rng() < 0.75 ? unowned : pool;
  const chosen = pickWeighted(candidates, (c) => c.fameWeight || 1, rng);
  return chosen ? buildCanonCard(chosen) : null;
}

export function drawOneCard(packKey, saveState, opts = {}) {
  const rng = opts.rng || Math.random;
  const packKind = PACK_KINDS[packKey] || PACK_KINDS.base;
  const ownedSet = new Set(saveState?.cards || []);
  const weights = effectivePackWeights(packKind, saveState?.level?.lv || 1, saveState?.urPity || 0);

  let tier = opts.forceTier !== undefined ? opts.forceTier : rollTier(weights, rng);
  if (opts.minTier !== undefined && tier < opts.minTier) {
    tier = opts.minTier;
  }

  // Try Canon card first for R and above
  if (tier >= 1) {
    const canonCard = pickCanonCandidate(tier, packKind.filter, ownedSet, packKind.canonBonus, rng);
    if (canonCard) return canonCard;
  }

  // Otherwise generate a procedural Fantasy City resident
  const archiveId = Math.floor(rng() * TOTAL_ARCHIVE) + 1;
  return generateCitizenCard(archiveId, {
    tier,
    faction: packKind.filter?.faction,
    district: packKind.filter?.district,
  });
}

// Deterministic Past-Life resonance: same typed name ALWAYS produces the same card!
export function drawPastLifeCard(rawName) {
  const clean = String(rawName || '').trim() || '无名旅人';
  // If the player entered an exact canon character name, resonate with one of their forms
  const exactCanon = CANON_CARDS.filter((c) => c.name === clean || c.charKey === clean);
  if (exactCanon.length > 0) {
    const pickRng = rngFor(`past_canon:${clean}`, 77);
    const chosen = exactCanon[Math.floor(pickRng() * exactCanon.length)];
    return buildCanonCard(chosen);
  }

  const seed = fnv1a32(`pastLife:${clean}`);
  const rng = rngFor(seed, 313);
  const fac = FACTIONS[Math.floor(rng() * FACTIONS.length)];
  const archiveId = (seed % TOTAL_ARCHIVE) + 1;

  // Deterministic tier skewed generously for special named packs
  const roll = rng();
  const tier = roll > 0.97 ? 4 : roll > 0.85 ? 3 : roll > 0.52 ? 2 : roll > 0.16 ? 1 : 0;
  const key = `named:pastLife:${tier}:${fac.code}:${archiveId}:${encodeURIComponent(clean)}`;
  const card = generateCitizenCard(archiveId, {
    tier,
    faction: fac.id,
    customName: clean,
    customKey: key,
    salt: 0x91a2b3,
  });
  card.stage = '因果回响档案';
  return card;
}

// Namesake pack: creates a new parallel resident carrying the typed name
export function drawNamesakeCard(rawName, saveState, rng = Math.random) {
  const clean = String(rawName || '').trim() || '无名新生';
  const packKind = PACK_KINDS.namesake;
  const weights = effectivePackWeights(packKind, saveState?.level?.lv || 1, saveState?.urPity || 0);
  const tier = rollTier(weights, rng);
  const fac = FACTIONS[Math.floor(rng() * FACTIONS.length)];
  const archiveId = Math.floor(rng() * TOTAL_ARCHIVE) + 1;
  const key = `named:namesake:${tier}:${fac.code}:${archiveId}:${encodeURIComponent(clean)}`;
  const card = generateCitizenCard(archiveId, {
    tier,
    faction: fac.id,
    customName: clean,
    customKey: key,
    salt: fnv1a32(key),
  });
  card.stage = '平行残影档案';
  return card;
}

export function openPackDraw(packKey, saveState, opts = {}) {
  const packKind = PACK_KINDS[packKey] || PACK_KINDS.base;
  const rng = opts.rng || Math.random;

  if (packKind.namedMode === 'pastLife') {
    const card = drawPastLifeCard(opts.customName);
    return [card];
  }
  if (packKind.namedMode === 'namesake') {
    const card = drawNamesakeCard(opts.customName, saveState, rng);
    return [card];
  }

  const count = packKind.cards || 3;
  const cards = [];
  const tempOwned = new Set(saveState?.cards || []);
  const urGuaranteed = (saveState?.urPity || 0) >= 60;
  const dramaGuaranteed = (saveState?.dramaCounter || 0) >= 3;

  for (let i = 0; i < count; i += 1) {
    const drawOpts = { rng };
    if (i === count - 1) {
      if (urGuaranteed && !cards.some((c) => c.tier === 4)) {
        drawOpts.forceTier = 4;
      } else if (dramaGuaranteed && !cards.some((c) => c.tier >= 2)) {
        drawOpts.minTier = 2;
      }
    }
    const card = drawOneCard(packKey, { ...saveState, cards: [...tempOwned] }, drawOpts);
    tempOwned.add(card.key);
    cards.push(card);
  }

  // Sort weakest -> strongest so the final card reveal builds excitement
  cards.sort((a, b) => a.tier - b.tier || a.score - b.score);
  return cards;
}
