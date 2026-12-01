// Données du restaurant : menu affiché et (plus tard) commandes des clients.

export const BRAND = { line1: 'SOUS-MARIN', line2: 'EXPRESS' };

export const MENU = [
  { id: 'jambon', name: 'Jambon forestier', desc: 'Jambon fumé tranché mince', p6: 6.99, p12: 10.99, grille: false },
  { id: 'dinde', name: 'Dinde rôtie', desc: 'Poitrine de dinde rôtie au four', p6: 7.29, p12: 11.49, grille: false },
  { id: 'italien', name: 'Italien épicé', desc: 'Salami, pepperoni, jambon', p6: 7.99, p12: 12.49, grille: false },
  { id: 'club', name: 'Club du comptoir', desc: 'Dinde, jambon, bacon croustillant', p6: 8.49, p12: 12.99, grille: false },
  { id: 'poulet', name: 'Poulet grillé', desc: 'Lanières de poulet grillé', p6: 8.29, p12: 12.79, grille: true },
  { id: 'boulettes', name: 'Boulettes marinara', desc: 'Boulettes de bœuf, sauce tomate', p6: 7.49, p12: 11.79, grille: true },
  { id: 'steak', name: 'Steak et fromage', desc: 'Steak émincé, fromage fondu', p6: 8.99, p12: 13.99, grille: true },
  { id: 'jardinier', name: 'Jardinier', desc: 'Tous les légumes du comptoir', p6: 6.29, p12: 9.99, grille: true },
];

export const BREADS = [
  { id: 'blanc', name: 'Blanc italien', short: 'Blanc', crumb: 0xffffff },
  { id: 'ble', name: 'Blé entier', short: 'Blé entier', crumb: 0xc9a06a },
  { id: 'herbes', name: 'Fines herbes et fromage', short: 'Herbes-fromage', crumb: 0xf2e6b0 },
  { id: 'multigrain', name: 'Multigrain', short: 'Multigrain', crumb: 0xa98558 },
];
export const PAINS = BREADS.map((b) => b.name);

// Contenu des bacs, rangée par rangée (rangée 0 = côté employé).
export const BIN_LAYOUT = {
  froid1: [
    ['jambon', 'dinde', 'salami', 'pepperoni', 'poulet', 'steak', 'boulettes'],
    ['bacon', 'rosbif', 'thon', 'cheddar', 'suisse', 'provolone', 'mozzarella'],
  ],
  froid2: [
    ['laitue', 'tomates', 'concombres', 'oignons', 'poivrons', 'poivronsr', 'olives', 'olivesv'],
    ['cornichons', 'jalapenos', 'epinards', 'bananes', 'carottes', 'champignons', 'avocat', 'mais'],
  ],
};
export const FROMAGES = ['Cheddar', 'Suisse', 'Provolone', 'Mozzarella'];
export const MAX_CREATIONS = 8; // sous-marins créés par le patron, au plus
export const EXTRAS = [
  ['Bacon', 1.5],
  ['Double viande', 2.5],
  ['Double fromage', 1.0],
];
export const A_COTES = [
  ['Trio : croustilles + boisson', 3.49],
  ['Boisson fontaine', 2.29],
  ['Biscuit frais', 1.29],
  ['Soupe du jour', 3.99],
];

export const SAUCES = [
  { id: 'mayo', name: 'Mayonnaise', color: 0xf4efdc, cap: 0xffffff },
  { id: 'moutarde', name: 'Moutarde', color: 0xe9bf1c, cap: 0xf2d24a },
  { id: 'miel', name: 'Moutarde au miel', color: 0xd9a02c, cap: 0xb9791a },
  { id: 'chipotle', name: 'Chipotle', color: 0xd9793a, cap: 0xb8501e },
  { id: 'ranch', name: 'Ranch', color: 0xeef0e2, cap: 0x4f8a3a },
  { id: 'bbq', name: 'Barbecue', color: 0x4a2212, cap: 0x2a1209 },
  { id: 'oignon', name: 'Oignon doux', color: 0xb5651f, cap: 0x7a3f12 },
];

// Viandes de chaque sous-marin et nombre de morceaux pour un 6 pouces (doublé pour un 12 pouces).
export const RECIPES = {
  jambon: { jambon: 4 },
  dinde: { dinde: 4 },
  italien: { salami: 3, pepperoni: 3, jambon: 2 },
  club: { dinde: 2, jambon: 2, bacon: 2 },
  poulet: { poulet: 4 },
  boulettes: { boulettes: 4 },
  steak: { steak: 5 },
  jardinier: {},
};
// Sauces maison : une base, puis un à trois ingrédients. La couleur de la sauce vient du mélange.
export const MAX_SAUCES = 7; // sauces maison : un support complet, derrière celui des sauces de base
export const SAUCE_BASES = [
  { id: 'b_mayo', name: 'Mayonnaise', court: 'Mayo', color: 0xf4efdc },
  { id: 'b_yogourt', name: 'Yogourt', court: 'Yogourt', color: 0xfafaf2 },
  { id: 'b_creme', name: 'Crème sure', court: 'Crème', color: 0xf6f3e6 },
  { id: 'b_huile', name: 'Huile et vinaigre', court: 'Vinaigrette', color: 0xd9c25a },
  { id: 'b_tomate', name: 'Tomate', court: 'Tomate', color: 0xb8301c },
  { id: 'b_moutarde', name: 'Moutarde', court: 'Moutarde', color: 0xe9bf1c },
];
export const SAUCE_INGREDIENTS = [
  { id: 'i_ail', name: 'Ail', color: 0xefe6c4 },
  { id: 'i_miel', name: 'Miel', color: 0xd9a02c },
  { id: 'i_erable', name: 'Sirop d’érable', court: 'Érable', color: 0xa85f1c },
  { id: 'i_piment', name: 'Piment fort', court: 'Piment', color: 0xc81e14 },
  { id: 'i_sriracha', name: 'Sriracha', color: 0xd9431e },
  { id: 'i_paprika', name: 'Paprika fumé', court: 'Paprika', color: 0xa8401c },
  { id: 'i_herbes', name: 'Fines herbes', court: 'Herbes', color: 0x5f8a3a },
  { id: 'i_basilic', name: 'Basilic', color: 0x3f7a2e },
  { id: 'i_aneth', name: 'Aneth', color: 0x7a9a4a },
  { id: 'i_citron', name: 'Citron', color: 0xf2e36a },
  { id: 'i_lime', name: 'Lime', color: 0xb9d94a },
  { id: 'i_poivre', name: 'Poivre concassé', court: 'Poivre', color: 0x4a443c },
  { id: 'i_raifort', name: 'Raifort', color: 0xeee8d2 },
  { id: 'i_cornichon', name: 'Cornichons hachés', court: 'Cornichon', color: 0x7f9a3a },
  { id: 'i_oignon', name: 'Oignon caramélisé', court: 'Oignon', color: 0x8a4f1c },
  { id: 'i_bleu', name: 'Fromage bleu', court: 'Bleu', color: 0xdfe6e0 },
  { id: 'i_parmesan', name: 'Parmesan', color: 0xf1e2a8 },
  { id: 'i_soya', name: 'Sauce soya', court: 'Soya', color: 0x3a2412 },
  { id: 'i_gingembre', name: 'Gingembre', color: 0xe6cf8a },
  { id: 'i_fume', name: 'Fumée liquide', court: 'Fumé', color: 0x5a3a22 },
];
export const CHEESE_PORTION = 2;
export const VEG_PORTION = {
  laitue: 3, tomates: 3, concombres: 3, oignons: 3, poivrons: 3, olives: 4, cornichons: 3, jalapenos: 3,
  epinards: 3, bananes: 3, carottes: 2, champignons: 3, avocat: 2, mais: 2, poivronsr: 3, olivesv: 4,
};
export const SAUCE_MIN = 10; // gouttes minimum pour un 6 pouces

// Assaisonnements en salière : ils se secouent sur le sous-marin comme on presse une sauce.
export const CONDIMENTS = [
  { id: 'sel', name: 'Sel', color: 0xf4f4f0, shaker: true },
  { id: 'poivre', name: 'Poivre', color: 0x2a2622, shaker: true },
  { id: 'origan', name: 'Origan', color: 0x5f7a34, shaker: true },
  { id: 'parmesan', name: 'Parmesan', color: 0xf1e2a8, shaker: true },
];

// Accompagnements : vendus à part, remis au client à la caisse.
export const SIDES = [
  { id: 'x_biscuits', key: 'biscuits', name: 'Biscuit', plural: 'Biscuits', price: 1.29, caseSize: 12, casePrice: 4, start: 12 },
  { id: 'x_chips', key: 'chips', name: 'Croustilles', plural: 'Croustilles', price: 1.79, caseSize: 12, casePrice: 6, start: 12 },
  { id: 'x_verres', key: 'verres', name: 'Verre de boisson', plural: 'Verres à boisson', price: 2.29, caseSize: 25, casePrice: 2.5, start: 25 },
];

// Les sortes de biscuits : un seul stock, mais le client nomme la sienne.
export const COOKIES = [
  { id: 'pepites', name: 'Biscuit aux pépites de chocolat', dough: '#c9975a', edge: '#9c6628', chip: '#33200f' },
  { id: 'double', name: 'Biscuit double chocolat', dough: '#5a3520', edge: '#3a2012', chip: '#1e0f08' },
  { id: 'bonbons', name: 'Biscuit aux bonbons colorés', dough: '#d2a765', edge: '#a8763a', chip: ['#d8232a', '#f2c81e', '#2a7fd0', '#3aa84a', '#f07a1c', '#6b3a1e'] },
  { id: 'blanc', name: 'Biscuit chocolat blanc et macadam', dough: '#e0bd84', edge: '#b98a48', chip: '#f6efdf' },
];
export const TRIO_PRICE = 3.49; // croustilles + boisson avec un sous-marin, au lieu de 4,08 $
export const TRIO_CHANCE = 0.25; // un client sur quatre prend le trio
export const ONLY_CHANCE = 1 / 6; // un client sur six vient pour un seul article
export const DOUBLE_CHANCE = 1 / 6; // un client sur six commande deux sous-marins

export const prix =(n) => n.toFixed(2).replace('.', ',') + ' $';

// ----- salades -----
// Une salade se fait dans un bol : mêmes garnitures qu'un sous-marin, sans pain ni four, laitue obligatoire.
export const BOL = { id: 'bol', name: 'Bol à salade', short: 'Bol' };
export const BOWLS = { id: 'x_bols', key: 'bols', name: 'Bol à salade', plural: 'Bols à salade', caseSize: 25, casePrice: 3, start: 25 };
export const SALAD_EXTRA = 1; // une salade coûte 1 $ de plus que le sous-marin de 6 pouces
export const SALAD_LETTUCE = 12; // morceaux de laitue dans une salade : un bon lit de laitue
export const SALAD_CHANCE = 0.2; // un client sur cinq
