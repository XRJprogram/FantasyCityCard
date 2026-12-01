// Deterministic Card Generator for both Canon Characters and Procedural Fantasy City Residents.
// Computes the 6 attributes (天赋, 耐力, 智慧, 爆发, 社交, 名气), 0.01~0.99 ability rating,
// rarity tier, district, timeline, traits, wishes, and visual appearance parameters.

import {
  TOTAL_ARCHIVE,
  ATTRIBUTES,
  RARITIES,
  FACTIONS,
  FACTION_MAP,
  DISTRICTS,
  TIMELINES,
} from '../data/factions.js';
import { CANON_CARDS, CANON_BY_ID } from '../data/characters.js';
import {
  CITIZEN_TWO_CHAR_HEADS,
  CITIZEN_TWO_CHAR_TAILS,
  CITIZEN_THREE_CHAR_TRANSLIT,
  CITIZEN_SURNAMES,
  CITIZEN_GIVEN_NAMES,
  CITIZEN_CODENAMES,
  CITIZEN_ROLES,
  MINOR_ABILITIES_BY_FACTION,
  CITIZEN_TRAITS,
  CITIZEN_WISHES,
} from '../data/citizen_pool.js';
import { rngFor, pick, pickWeighted, clamp, fnv1a32 } from './rng.js';

const CANON_NAME_SET = new Set(CANON_CARDS.map((c) => c.charKey));

const SKIN_PALETTES = ['#f9dcc4', '#f4ceb0', '#ecc19c', '#dfb08a', '#f7e1d0'];
const HAIR_PALETTES = [
  '#232736', '#33292a', '#4d372f', '#5d536b', '#3e5473',
  '#70574a', '#917464', '#b89472', '#d2c2d9', '#6e8c9e',
];
const OUTFIT_PALETTES = [
  '#252c44', '#2c3d4f', '#382a47', '#263b32', '#422c2c',
  '#303542', '#213640', '#3d3042', '#3a3425',
];

export function rarityByTier(tier) {
  return RARITIES[clamp(tier, 0, RARITIES.length - 1)];
}

export function districtById(id) {
  return DISTRICTS.find((d) => d.id === id) || DISTRICTS[0];
}

export function timelineById(id) {
  return TIMELINES.find((t) => t.id === id) || TIMELINES[3];
}

// Compute composite score & rarity percentile from the 6 attributes
export function computeCardScore(stats, tierHint = null) {
  const vals = ATTRIBUTES.map((a) => clamp(Number(stats[a.key] ?? 40), 5, 99));
  const avg = vals.reduce((s, v) => s + v, 0) / vals.length;
  const maxStat = Math.max(...vals);
  const base = avg * 0.72 + maxStat * 0.35;
  if (tierHint !== null) {
    const floor = tierHint === 4 ? 95 : tierHint === 3 ? 86 : tierHint === 2 ? 73 : tierHint === 1 ? 56 : 22;
    return clamp(Math.round(Math.max(base, floor)), 15, 99);
  }
  return clamp(Math.round(base), 15, 99);
}

// Build a full normalized Card object from a Canon entry
export function buildCanonCard(canon, customKey = null) {
  const rarityObj = RARITIES.find((r) => r.id === canon.rarity) || RARITIES[2];
  const factionObj = FACTION_MAP[canon.faction] || FACTIONS[0];
  const distObj = districtById(canon.district);
  const timeObj = timelineById(canon.timeline);
  const rng = rngFor(canon.id, 101);
  const score = computeCardScore(canon.stats, rarityObj.tier);

  return {
    key: customKey || canon.id,
    id: canon.id,
    isCanon: true,
    charKey: canon.charKey,
    name: canon.name,
    stage: canon.stage,
    title: canon.title,
    faction: canon.faction,
    factionColor: factionObj.color,
    abilityName: canon.abilityName,
    abilityDesc: canon.abilityDesc,
    numberCode: canon.numberCode || `#${Math.floor(rng() * 14) + 1}`,
    rating: Number(canon.rating.toFixed(2)),
    tier: rarityObj.tier,
    rarity: rarityObj.id,
    rarityName: rarityObj.name,
    district: distObj.id,
    districtName: distObj.name,
    scene: distObj.scene,
    timeline: timeObj.id,
    timelineName: timeObj.name,
    bio: canon.bio,
    wish: canon.wish,
    trait: canon.trait,
    stats: { ...canon.stats },
    score,
    visual: {
      themeColor: canon.themeColor || factionObj.color,
      hairColor: canon.hairColor || pick(HAIR_PALETTES, rng),
      outfitColor: canon.outfitColor || factionObj.bg,
      skinColor: SKIN_PALETTES[Math.floor(rng() * SKIN_PALETTES.length)],
      seed: fnv1a32(canon.id),
    },
  };
}

// Deterministically generate a procedural Fantasy City resident by numeric archive ID & optional overrides
export function generateCitizenCard(archiveId, opts = {}) {
  const numId = Math.max(1, Math.min(TOTAL_ARCHIVE, Math.floor(Number(archiveId) || 1)));
  const rng = rngFor(numId, opts.salt ?? 0x4643);

  const tier = opts.tier ?? 0;
  const rarityObj = rarityByTier(tier);

  // Always roll default faction and district to keep RNG stream invariant across overrides
  const rolledFaction = pickWeighted(
    FACTIONS,
    (f) => (f.id === '时间系' ? 4 : f.id === '特殊能力' ? 5 : 14),
    rng,
  );
  const factionObj = opts.faction ? (FACTION_MAP[opts.faction] || rolledFaction) : rolledFaction;

  const rolledDistrict = pickWeighted(DISTRICTS, (d) => d.weight, rng);
  const distObj = opts.district ? districtById(opts.district) : rolledDistrict;

  const timeObj = opts.timeline
    ? timelineById(opts.timeline)
    : pick(TIMELINES, rng);

  const roles = CITIZEN_ROLES[distObj.id] || CITIZEN_ROLES.academy;
  const roleTitle = pick(roles, rng);

  // Novel-faithful naming distribution: ~78% two-char names/aliases, ~15% three-char names, ~7% two-char + codename
  const nameModeRoll = rng();
  const twoCharGiven = pick(CITIZEN_GIVEN_NAMES, rng);
  let twoCharCombo = `${pick(CITIZEN_TWO_CHAR_HEADS, rng)}${pick(CITIZEN_TWO_CHAR_TAILS, rng)}`;
  if (twoCharCombo[0] === twoCharCombo[1] || CANON_NAME_SET.has(twoCharCombo)) {
    twoCharCombo = twoCharGiven;
  }
  const twoCharBase = rng() < 0.45 && !CANON_NAME_SET.has(twoCharGiven) ? twoCharGiven : twoCharCombo;
  const surname = pick(CITIZEN_SURNAMES, rng);
  const translit = pick(CITIZEN_THREE_CHAR_TRANSLIT, rng);
  const codename = pick(CITIZEN_CODENAMES, rng);

  let generatedName = twoCharBase;
  if (nameModeRoll >= 0.78 && nameModeRoll < 0.93) {
    generatedName = rng() < 0.3 ? translit : `${surname}${twoCharGiven}`;
  } else if (nameModeRoll >= 0.93) {
    generatedName = `${twoCharBase} · ${codename}`;
  }
  const displayName = opts.customName || generatedName;

  const minorPool = MINOR_ABILITIES_BY_FACTION[factionObj.id] || MINOR_ABILITIES_BY_FACTION['意念系'];
  const minor = pick(minorPool, rng);
  const traitObj = pick(CITIZEN_TRAITS, rng);
  const wish = pick(CITIZEN_WISHES, rng);

  // Ability rating strictly within 0.01 ~ 0.99 according to rarity tier
  const ratingBands = [
    [0.08, 0.42], // N
    [0.43, 0.65], // R
    [0.66, 0.82], // SR
    [0.83, 0.93], // SSR
    [0.94, 0.98], // UR
  ];
  const [rMin, rMax] = ratingBands[tier] || ratingBands[0];
  const rating = Number((rMin + rng() * (rMax - rMin)).toFixed(2));

  // Generate 6 attributes tailored to rarity + faction flavor
  const baseMid = [32, 52, 68, 82, 91][tier] || 32;
  const spread = [18, 16, 14, 12, 7][tier] || 18;
  const rollStat = (bias = 0) => clamp(Math.round(baseMid + bias + (rng() - 0.5) * 2 * spread), 8, 98);

  const facBias = {
    意念系: { burst: 8, talent: 4 },
    影响系: { wisdom: 8, talent: 6 },
    亚空间系: { endurance: 6, burst: 6 },
    空间系: { wisdom: 7, social: 4 },
    时间系: { talent: 10, wisdom: 8 },
    心灵系: { social: 9, wisdom: 6 },
    物质系: { endurance: 8, burst: 5 },
    电磁系: { burst: 9, endurance: 3 },
    特殊能力: { talent: 10, fame: 6 },
  }[factionObj.id] || {};

  const stats = {
    talent: rollStat(facBias.talent || 0),
    endurance: rollStat(facBias.endurance || 0),
    wisdom: rollStat(facBias.wisdom || 0),
    burst: rollStat(facBias.burst || 0),
    social: rollStat(facBias.social || 0),
    fame: rollStat((facBias.fame || 0) + (distObj.id === 'arena' ? 6 : -4)),
  };

  const score = computeCardScore(stats, tier);
  const archiveCode = String(numId).padStart(7, '0');
  const key = opts.customKey || `n:${numId}:${tier}:${factionObj.code}:${distObj.id}`;

  return {
    key,
    id: `citizen_${numId}`,
    archiveId: numId,
    archiveCode,
    isCanon: false,
    charKey: displayName,
    name: displayName,
    stage: roleTitle,
    title: roleTitle,
    faction: factionObj.id,
    factionColor: factionObj.color,
    abilityName: minor.name,
    abilityDesc: minor.desc,
    numberCode: `#${(numId % 15) + 1}`,
    rating,
    tier,
    rarity: rarityObj.id,
    rarityName: rarityObj.name,
    district: distObj.id,
    districtName: distObj.name,
    scene: distObj.scene,
    timeline: timeObj.id,
    timelineName: timeObj.name,
    bio: `${timeObj.name}登记在册的${distObj.name}能力者（档案编号 FC-${archiveCode}）。常凭借「${minor.name}」在日常与选战中自保，兼具「${traitObj.name}」特质：${traitObj.desc}`,
    wish,
    trait: traitObj.name,
    stats,
    score,
    visual: {
      themeColor: factionObj.color,
      hairColor: pick(HAIR_PALETTES, rng),
      outfitColor: pick(OUTFIT_PALETTES, rng),
      skinColor: pick(SKIN_PALETTES, rng),
      seed: numId,
    },
  };
}

// Resolve any saved card key back into a full Card object (keeps binder lightweight)
export function resolveCardByKey(key) {
  if (!key || typeof key !== 'string') return null;

  // 1. Canon card
  if (CANON_BY_ID[key]) {
    return buildCanonCard(CANON_BY_ID[key], key);
  }

  // 2. Named Past-Life / Namesake card: "named:<mode>:<tier>:<factionCode>:<archiveId>:<encodedName>"
  if (key.startsWith('named:')) {
    const parts = key.split(':');
    if (parts.length >= 6) {
      const mode = parts[1];
      const tier = Number(parts[2]) || 0;
      const factionCode = parts[3];
      const archiveId = Number(parts[4]) || 1;
      const customName = decodeURIComponent(parts.slice(5).join(':'));
      const fac = FACTIONS.find((f) => f.code === factionCode);
      const card = generateCitizenCard(archiveId, {
        tier,
        faction: fac?.id,
        customName,
        customKey: key,
        salt: mode === 'pastLife' ? 0x91a2b3 : fnv1a32(key),
      });
      card.stage = mode === 'pastLife' ? '因果回响档案' : '平行残影档案';
      return card;
    }
  }

  // 3. Procedural citizen card: "n:<archiveId>:<tier>:<factionCode>:<districtId>"
  if (key.startsWith('n:')) {
    const [, idStr, tierStr, factionCode, districtId] = key.split(':');
    const archiveId = Number(idStr) || 1;
    const tier = Number(tierStr) || 0;
    const fac = FACTIONS.find((f) => f.code === factionCode);
    return generateCitizenCard(archiveId, {
      tier,
      faction: fac?.id,
      district: districtId || undefined,
      customKey: key,
    });
  }

  // Legacy procedural format: "n_<archiveId>_<tier>_<factionCode>"
  if (key.startsWith('n_')) {
    const parts = key.split('_');
    const archiveId = Number(parts[1]) || 1;
    const tier = Number(parts[2]) || 0;
    const factionCode = parts.slice(3).join('_') || '';
    const fac = FACTIONS.find((f) => f.code === factionCode);
    return generateCitizenCard(archiveId, {
      tier,
      faction: fac?.id,
      customKey: key,
    });
  }

  return null;
}

export function getAllCanonCards() {
  return CANON_CARDS.map((c) => buildCanonCard(c));
}
