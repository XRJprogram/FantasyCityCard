// Worldbuilding constants: Nine Factions, Six Attributes, Districts, Timelines, Rarities, and Pack Catalog.
// Strictly zero Emoji; faithful to "Fantasy City: Forgotten Abilities".

export const TOTAL_ARCHIVE = 10_000_000;

export const ATTRIBUTES = [
  { key: 'talent', name: '天赋', desc: '先天能力胶质亲和度与高维法则共鸣潜力' },
  { key: 'endurance', name: '耐力', desc: '持续维持能力场、承受反噬与持久战的体魄韧性' },
  { key: 'wisdom', name: '智慧', desc: '战术推演、能力机制拆解与局势洞察力' },
  { key: 'burst', name: '爆发', desc: '瞬时能级倾泻、决胜一击与极限压制输出' },
  { key: 'social', name: '社交', desc: '学园人脉、小队默契、黑市斡旋与号召力' },
  { key: 'fame', name: '名气', desc: '在选战榜、幻想学园与城邦传说中的传颂度' },
];

export const RARITIES = [
  { id: 'N', tier: 0, label: 'N', name: '寻常微光', color: '#9aa3b5', accent: '#6d778d', glow: [0.55, 0.60, 0.72], weight: 620, threshold: 0 },
  { id: 'R', tier: 1, label: 'R', name: '初露锋芒', color: '#58b4ff', accent: '#2574d8', glow: [0.35, 0.70, 1.00], weight: 270, threshold: 100 },
  { id: 'SR', tier: 2, label: 'SR', name: '学园翘楚', color: '#c48aff', accent: '#7b3fe4', glow: [0.76, 0.52, 1.00], weight: 88, threshold: 122 },
  { id: 'SSR', tier: 3, label: 'SSR', name: '名震全城', color: '#ffbe55', accent: '#d97a16', glow: [1.00, 0.75, 0.34], weight: 20, threshold: 144 },
  { id: 'UR', tier: 4, label: 'UR', name: '原初法则', color: '#ff6e9f', accent: '#ffcf6e', glow: [1.00, 0.56, 0.72], weight: 2, threshold: 164 },
];

export const FACTIONS = [
  {
    id: '意念系',
    code: 'MIND_FORCE',
    short: '意念',
    color: '#ff9e5e',
    bg: '#311a14',
    desc: '以精神波动直接作用于物质与光能形态，攻防兼备的直觉系能力。',
  },
  {
    id: '影响系',
    code: 'FIELD_MOD',
    short: '影响',
    color: '#f38db8',
    bg: '#2f1627',
    desc: '直接干涉他人或环境的能力场结构，擅长增幅、削弱与法则改写。',
  },
  {
    id: '亚空间系',
    code: 'SUBSPACE',
    short: '亚空',
    color: '#73b3ff',
    bg: '#132038',
    desc: '撬动表层现实之下的物理常数，操纵引力、声波、流体与动量。',
  },
  {
    id: '空间系',
    code: 'SPACE',
    short: '空间',
    color: '#5ee0d4',
    bg: '#102b2d',
    desc: '折叠、锚定或放逐空间坐标，掌控机动、突袭与战场格局。',
  },
  {
    id: '时间系',
    code: 'TIME',
    short: '时间',
    color: '#ffd978',
    bg: '#2c2312',
    desc: '稀少而危险的时序干涉者，能够迟滞、静止或收敛局部时间流。',
  },
  {
    id: '心灵系',
    code: 'PSYCHE',
    short: '心灵',
    color: '#c496ff',
    bg: '#221738',
    desc: '潜入意识海与情绪共振，擅长念话、记忆锚定与群体调停。',
  },
  {
    id: '物质系',
    code: 'MATTER',
    short: '物质',
    color: '#6ce08e',
    bg: '#13291b',
    desc: '重塑元素排列与自然造物，驱动烈焰、极寒、草木与气体转换。',
  },
  {
    id: '电磁系',
    code: 'ELECTRO',
    short: '电磁',
    color: '#6ee7ff',
    bg: '#112633',
    desc: '驾驭电荷、磁场与等离电弧，拥有城邦顶尖的速度与精密引导。',
  },
  {
    id: '特殊能力',
    code: 'SPECIAL',
    short: '特殊',
    color: '#ffe2a8',
    bg: '#2b1b2b',
    desc: '无法被常规九系归类的孤本能力，往往直指因果、生死与法则本源。',
  },
];

export const FACTION_MAP = Object.fromEntries(FACTIONS.map((f) => [f.id, f]));

export const DISTRICTS = [
  { id: 'academy', name: '幻想学园', scene: 'academy', desc: '能力者新星聚集的最高学府，选战与羁绊的起点。', weight: 34 },
  { id: 'tower', name: '幻想之塔', scene: 'tower', desc: '矗立于城邦中央的法则锚点，维系全城屏障与胶质循环。', weight: 14 },
  { id: 'sakura', name: '樱街旧区', scene: 'sakura', desc: '落樱纷飞的古老街巷，潜藏着早期创城者的余温。', weight: 20 },
  { id: 'market', name: '黑市暗巷', scene: 'alley', desc: '游离于官方秩序之外的佣兵与情报集散地。', weight: 12 },
  { id: 'arena', name: '选战演武场', scene: 'arena', desc: '决定城邦排名与席位归属的公开试炼场。', weight: 12 },
  { id: 'lab', name: 'IV号实验所', scene: 'lab', desc: '封存着异常能力胶质与禁忌实验档案的禁区。', weight: 5 },
  { id: 'rift', name: '亚空间夹层', scene: 'rift', desc: '只有空间与亚空间能力者能抵达的静谧安全屋。', weight: 3 },
];

export const TIMELINES = [
  { id: 'founding', name: '旧城初建期', range: [0, 10], desc: '异能者共同构筑幻想城法则净土的黎明时代。' },
  { id: 'coexistence', name: '双雄共治期', range: [11, 20], desc: '老管理者执掌秩序，城邦和平表象下的暗流期。' },
  { id: 'tower_era', name: '高塔立威期', range: [21, 35], desc: '未来建起幻想之塔，以等级压制维系绝对战备。' },
  { id: 'storm_eve', name: '选战暗涌期', range: [36, 55], desc: '新生代“飓风”崛起，旧日恩怨与潜伏势力逐渐浮出水面。' },
  { id: 'afterglow', name: '塔崩余晖期', range: [56, 75], desc: '高塔倾覆、法则屏障摇摇欲坠，守夜人与外部异能者直面风暴。' },
];

export const PACK_KINDS = {
  base: {
    id: 'base',
    name: '幻想城基础包',
    subtitle: '全城千万能力者随机档案',
    cards: 3,
    foil: false,
    colors: ['#1b2342', '#3a4f8f', '#89b4ff'],
    glow: [0.55, 0.68, 0.98],
    weights: [620, 270, 88, 20, 2],
    canonBonus: 1,
    filter: null,
  },
  academy: {
    id: 'academy',
    name: '幻想学园招生包',
    subtitle: '学园新生与高年级前辈集结',
    cards: 3,
    foil: false,
    colors: ['#1b3530', '#387d6d', '#7ee8c7'],
    glow: [0.46, 0.92, 0.78],
    weights: [540, 320, 112, 25, 3],
    canonBonus: 1.4,
    filter: { district: 'academy' },
  },
  tower: {
    id: 'tower',
    name: '幻想之塔高能包',
    subtitle: '胶质共鸣，高概率解锁原著核心角色',
    cards: 3,
    foil: true,
    colors: ['#2b1846', '#6b36b8', '#e0a9ff'],
    glow: [0.82, 0.56, 1.0],
    weights: [0, 580, 310, 96, 14],
    canonBonus: 2.4,
    filter: null,
  },
  market: {
    id: 'market',
    name: '黑市暗巷密卷包',
    subtitle: '佣兵、情报贩与游离秩序之外的强者',
    cards: 3,
    foil: true,
    colors: ['#2e1d18', '#8a4c2a', '#ffb978'],
    glow: [1.0, 0.66, 0.42],
    weights: [220, 480, 230, 62, 8],
    canonBonus: 2.0,
    filter: { district: 'market' },
  },
  lab: {
    id: 'lab',
    name: 'IV号实验所档案包',
    subtitle: '封存的特殊与高危能力样本',
    cards: 3,
    foil: true,
    colors: ['#16242f', '#2e5d7c', '#7ce7ff'],
    glow: [0.48, 0.88, 1.0],
    weights: [180, 470, 260, 78, 12],
    canonBonus: 2.2,
    filter: { district: 'lab' },
  },
  gold: {
    id: 'gold',
    name: '原初光能典藏包',
    subtitle: '保底 SR 以上，凝聚城邦至高法则',
    cards: 3,
    foil: true,
    colors: ['#38240a', '#b87b1e', '#ffe999'],
    glow: [1.0, 0.84, 0.44],
    weights: [0, 0, 720, 240, 40],
    canonBonus: 3.0,
    filter: null,
  },
  pastLife: {
    id: 'pastLife',
    name: '因果回响之包',
    subtitle: '输入姓名，定位你在幻想城的专属因果档案',
    cards: 1,
    foil: true,
    colors: ['#3a182d', '#a6386e', '#ff9ec7'],
    glow: [1.0, 0.56, 0.78],
    weights: [260, 400, 240, 84, 16],
    canonBonus: 1,
    namedMode: 'pastLife',
  },
  namesake: {
    id: 'namesake',
    name: '平行残影之包',
    subtitle: '以己之名，在随机能力系别中觉醒全新档案',
    cards: 1,
    foil: true,
    colors: ['#1e2645', '#4c5eb8', '#b8c8ff'],
    glow: [0.64, 0.72, 1.0],
    weights: [320, 410, 200, 60, 10],
    canonBonus: 1,
    namedMode: 'namesake',
  },
};

// Dynamically register 9 Faction Packs
for (const fac of FACTIONS) {
  const key = `faction_${fac.code.toLowerCase()}`;
  PACK_KINDS[key] = {
    id: key,
    name: `${fac.id}共鸣包`,
    subtitle: `定向抽取${fac.id}能力者与原著代表人物`,
    cards: 3,
    foil: fac.id === '时间系' || fac.id === '特殊能力',
    colors: [fac.bg, fac.color, '#f7f1e3'],
    glow: [0.7, 0.78, 1.0],
    weights: [380, 390, 170, 52, 8],
    canonBonus: 1.8,
    filter: { faction: fac.id },
  };
}
