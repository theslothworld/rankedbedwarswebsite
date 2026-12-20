const RANKS = [
  { key: 'coal', name: 'Coal', min: 0, roleId: '1583885585397850223', win: 35, loss: 10, mvp: 15 },
  { key: 'iron', name: 'Iron', min: 100, roleId: '1583885568151003248', win: 30, loss: 10, mvp: 15 },
  { key: 'gold', name: 'Gold', min: 200, roleId: '1583885546093023313', win: 30, loss: 15, mvp: 15 },
  { key: 'diamond', name: 'Diamond', min: 300, roleId: '1583885522726555718', win: 25, loss: 15, mvp: 10 },
  { key: 'emerald', name: 'Emerald', min: 400, roleId: '1583885498378616854', win: 25, loss: 20, mvp: 10 },
  { key: 'sapphire', name: 'Sapphire', min: 500, roleId: '1583885467038916649', win: 20, loss: 20, mvp: 10 },
  { key: 'ruby', name: 'Ruby', min: 600, roleId: '1583885438798798918', win: 20, loss: 25, mvp: 5 },
  { key: 'crystal', name: 'Crystal', min: 700, roleId: '1583885415117758504', win: 15, loss: 25, mvp: 5 },
  { key: 'opal', name: 'Opal', min: 800, roleId: '1583885395660116019', win: 15, loss: 30, mvp: 5 },
  { key: 'amethyst', name: 'Amethyst', min: 900, roleId: '1583885332003422340', win: 10, loss: 30, mvp: 5 },
  { key: 'obsidian', name: 'Obsidian', min: 1000, roleId: '1583885300868841544', win: 10, loss: 35, mvp: 5 },
  { key: 'aquamarine', name: 'Aquamarine', min: 1100, roleId: '1583886730208223232', win: 10, loss: 35, mvp: 5 },
  { key: 'aventurine', name: 'Aventurine', min: 1200, roleId: '1583885267729776712', win: 10, loss: 35, mvp: 5 },
  { key: 'onyx', name: 'Onyx', min: 1300, roleId: '1583885232237580409', win: 10, loss: 40, mvp: 5 },
  { key: 'quartz', name: 'Quartz', min: 1400, roleId: '1583885205821853789', win: 5, loss: 45, mvp: 5 },
  { key: 'topaz', name: 'Topaz', min: 1500, roleId: '1583885173722841250', win: 5, loss: 50, mvp: 5 },
  { key: 'zircon', name: 'Zircon', min: 1600, roleId: '1583885144178163864', win: 5, loss: 55, mvp: 5 },
  { key: 'pearl', name: 'Pearl', min: 1700, roleId: '1583885114218123315', win: 5, loss: 60, mvp: 5 },
  { key: 'moonstone', name: 'Moonstone', min: 1800, roleId: '1583885073835360317', win: 5, loss: 65, mvp: 5 },
  { key: 'celestite', name: 'Celestite', min: 1900, roleId: '1583885034597785843', win: 5, loss: 70, mvp: 5 },
  { key: 'elite', name: 'Elite', min: 2000, roleId: '1583884979216064703', win: 5, loss: 75, mvp: 5 }
];

const RULE_CATEGORIES = {
  all: { title: 'Allowed All Game ✅', emoji: '✅' },
  emerald: { title: 'Allowed after Emerald II 💚', emoji: '🟨' },
  bedbreak: { title: 'Allowed after Bed Break 🛏️', emoji: '🟨' },
  banned: { title: 'Not Allowed ❌', emoji: '❌' }
};

const DEFAULT_RULES = {
  all: [
    'Ladders',
    'Packed Ice',
    'Blue Side Island',
    'Diamond Armour',
    'Diamond Sword',
    'Water (only at your base)'
  ],
  emerald: ['Invis Potion'],
  bedbreak: [
    'Yellow Side Island',
    'Jump Potion',
    'Speed Potion',
    'Bridge Eggs',
    'Fireballing Diamonds',
    'Knockback Sticks',
    'Pearls'
  ],
  banned: ['Obsidian', 'Bows', 'Punch Bows', 'Pop-Up Towers']
};

module.exports = { RANKS, RULE_CATEGORIES, DEFAULT_RULES };
