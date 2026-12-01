import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ATTRIBUTES, FACTIONS, PACK_KINDS } from '../src/data/factions.js';
import { CANON_CARDS } from '../src/data/characters.js';
import { generateCitizenCard, resolveCardByKey, buildCanonCard } from '../src/engine/generator.js';
import { openPackDraw, drawPastLifeCard } from '../src/engine/gacha.js';
import { applyDrawnCardsToSave, getMarketState, evaluateTrophies } from '../src/engine/level_market.js';
import { LocalSaveStore, createInitialSave, uploadSaveToCloud } from '../src/storage/store.js';

test('Worldbuilding schema: 6 attributes and 9 factions intact', () => {
  assert.deepEqual(
    ATTRIBUTES.map((a) => a.name),
    ['天赋', '耐力', '智慧', '爆发', '社交', '名气'],
  );
  assert.equal(FACTIONS.length, 9);
  assert.ok(CANON_CARDS.length >= 70);
  const ids = new Set(CANON_CARDS.map((c) => c.id));
  assert.equal(ids.size, CANON_CARDS.length);
});

test('Deterministic citizen generation and key round-trip resolution', () => {
  const card = generateCitizenCard(1234567, { tier: 1, faction: '空间系' });
  assert.equal(card.rarity, 'R');
  assert.equal(card.faction, '空间系');
  assert.ok(card.rating >= 0.01 && card.rating <= 0.99);

  const resolved = resolveCardByKey(card.key);
  assert.ok(resolved);
  assert.equal(resolved.name, card.name);
  assert.equal(resolved.abilityName, card.abilityName);
  assert.deepEqual(resolved.stats, card.stats);
});

test('Pack draws round-trip identically through resolveCardByKey across all pack types', () => {
  const save = createInitialSave();
  for (const packKey of ['base', 'academy', 'faction_mind_force', 'faction_field_mod', 'namesake', 'pastLife']) {
    const cards = openPackDraw(packKey, save, { customName: '测试旅人' });
    for (const c of cards) {
      const r = resolveCardByKey(c.key);
      assert.ok(r, `Failed to resolve ${c.key}`);
      assert.equal(r.name, c.name);
      assert.equal(r.faction, c.faction);
      assert.equal(r.district, c.district);
      assert.equal(r.rating, c.rating);
      assert.equal(r.abilityName, c.abilityName);
      assert.equal(r.wish, c.wish);
      assert.deepEqual(r.stats, c.stats);
    }
  }
});

test('Canon card resolution preserves multi-stage forms', () => {
  const h043 = resolveCardByKey('c_hanyi_043');
  const hMax = resolveCardByKey('c_hanyi_complete');
  assert.ok(h043 && hMax);
  assert.equal(h043.charKey, hMax.charKey);
  assert.notEqual(h043.stage, hMax.stage);
  assert.equal(h043.rating, 0.43);
  assert.equal(hMax.rarity, 'UR');
});

test('PastLife pack is strictly deterministic for same input name', () => {
  const a = drawPastLifeCard('星野测试员');
  const b = drawPastLifeCard('星野测试员');
  assert.equal(a.key, b.key);
  assert.equal(a.faction, b.faction);
  assert.equal(a.abilityName, b.abilityName);

  const canonMatch = drawPastLifeCard('樱莲');
  assert.equal(canonMatch.isCanon, true);
  assert.equal(canonMatch.charKey, '樱莲');
});

test('UR pity guarantees UR on 60th missed pack', () => {
  const save = createInitialSave();
  save.urPity = 60;
  const drawn = openPackDraw('base', save);
  assert.equal(drawn.length, PACK_KINDS.base.cards);
  assert.ok(drawn.some((c) => c.tier === 4));
});

test('Progression, market refresh, trophies, and LocalSaveStore work cleanly', () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
  };
  const store = new LocalSaveStore(mockStorage);
  const save = store.load();

  const drawn = [buildCanonCard(CANON_CARDS[0])]; // UR 樱莲
  const res = applyDrawnCardsToSave(save, drawn);
  assert.equal(res.newlyCollected.length, 1);
  assert.equal(save.urPity, 0);
  assert.ok(save.level.lv >= 2);

  const trophyRes = evaluateTrophies(save);
  assert.ok(trophyRes.newlyUnlocked.some((t) => t.id === 'first_pack'));
  assert.ok(trophyRes.newlyUnlocked.some((t) => t.id === 'first_ur'));

  const market = getMarketState(save, Date.now());
  assert.equal(market.items.length, 4);
  assert.equal(market.freeReady, true);

  store.save(save);
  const reloaded = store.load();
  assert.deepEqual(reloaded.cards, save.cards);
  assert.equal(reloaded.level.lv, save.level.lv);
});

test('Procedural citizen naming favors two-char novel style and avoids canon collisions', () => {
  const canonSet = new Set(CANON_CARDS.map((c) => c.charKey));
  let twoCharCount = 0;
  const sampleSize = 200;
  for (let i = 1; i <= sampleSize; i += 1) {
    const c = generateCitizenCard(i * 7919, { tier: 0 });
    assert.equal(canonSet.has(c.name), false, `Citizen name collided with canon: ${c.name}`);
    if (c.name.length === 2) twoCharCount += 1;
  }
  assert.ok(twoCharCount >= 120, `Expected >= 60% two-char names, got ${twoCharCount}/${sampleSize}`);
});

test('Manual cloud upload gracefully reports unconfigured endpoint', async () => {
  const save = createInitialSave();
  assert.ok(save.clientId && save.clientId.startsWith('fc_'));
  const res = await uploadSaveToCloud('', save);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'NO_ENDPOINT');
});

test('Strict Zero-Emoji check across all source files', () => {
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const scanDir = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        scanDir(full);
      } else if (/\.(html|css|js|mjs|json|md)$/i.test(entry.name)) {
        const content = fs.readFileSync(full, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Found Emoji in ${full}`);
      }
    }
  };
  scanDir(path.resolve('.'));
});
