// Every number worth tuning lives here.
export const TIER = ['Basic', 'Quality', 'Premium'];

export const DAY = { length: 180, lastArrival: 145, opensAt: 11, closesAt: 21 };

// k = kitchen rows. The pass (serving counter) is row k. Dining is every row below it.
export const BUILDINGS = [
  { name: 'Corner Diner', w: 7, k: 3, h: 9, rent: 25, cost: 0, demand: 1, appealCap: 4 },
  { name: 'Bistro', w: 9, k: 3, h: 11, rent: 70, cost: 600, demand: 1.6, appealCap: 8 },
  { name: 'Dining Room', w: 11, k: 4, h: 14, rent: 150, cost: 2000, demand: 2, appealCap: 12 },
];

// q = food quality from 0 to 1 at each tier. alone = food cooks without a cook standing there.
export const STATIONS = {
  fridge: { name: 'Fridge', cost: [120, 260, 560], q: [0.35, 0.65, 1] },
  counter: { name: 'Countertop', cost: [80, 190, 420], q: [0.35, 0.65, 1] },
  stove: { name: 'Stove', alone: true, cost: [140, 300, 640], q: [0.35, 0.65, 1] },
  oven: { name: 'Oven', alone: true, cost: [200, 400, 800], q: [0.35, 0.65, 1] },
  sink: { name: 'Sink', cost: [90, 200, 420], room: [8, 14, 20], wash: [3, 2.2, 1.6] },
};

export const TABLES = {
  table1: { name: 'Table for 1', seats: 1, w: 1, h: 1, cost: [30, 90, 220], appeal: [0, 2, 5] },
  table2: { name: 'Table for 2', seats: 2, w: 2, h: 1, cost: [50, 140, 340], appeal: [0, 3, 8] },
  table4: { name: 'Table for 4', seats: 4, w: 2, h: 2, cost: [90, 240, 580], appeal: [0, 5, 13] },
};

export const DECOR = {
  plant: { name: 'Plant', cost: [25, 70, 180], appeal: [2, 5, 11], icon: ['🌵', '🪴', '🌴'] },
  light: { name: 'Lighting', cost: [40, 100, 240], appeal: [3, 7, 15], icon: ['🕯️', '🏮', '💡'] },
  art: { name: 'Art', cost: [60, 150, 360], appeal: [4, 10, 22], icon: ['🖼️', '🏺', '🗿'] },
  music: { name: 'Music', cost: [90, 220, 520], appeal: [6, 15, 32], icon: ['📻', '🎸', '🎹'] },
};

// Steps are [station, seconds]. Every meal starts at the fridge.
export const RECIPES = {
  salad: { name: 'Salad', icon: '🥗', price: 18, cost: 0, steps: [['fridge', 1.5], ['counter', 4]] },
  burger: { name: 'Burger', icon: '🍔', price: 23, cost: 0, steps: [['fridge', 1.5], ['stove', 6], ['counter', 1.5]] },
  pasta: { name: 'Pasta', icon: '🍝', price: 26, cost: 0, steps: [['fridge', 1.5], ['stove', 8]] },
  pizza: { name: 'Pizza', icon: '🍕', price: 35, cost: 180, steps: [['fridge', 1.5], ['counter', 2.5], ['oven', 8]] },
  sushi: { name: 'Sushi', icon: '🍣', price: 46, cost: 450, steps: [['fridge', 1.5], ['stove', 6], ['counter', 5]] },
};
export const INGREDIENTS = 0.25; // share of the menu price

export const STAFF = {
  move: 3.4, // tiles a second
  movePerLevel: 0.03, actionPerLevel: 0.15, maxLevel: 5,
  wage: { cook: 36, waiter: 30 }, wagePerLevel: 5,
  trainCost: [40, 80, 140, 220], trainTime: 20,
  carry: 2,
  orderTime: 3, orderPerGuest: 0.8, busTime: 1.4, dropTime: 0.4, seatTime: 0.8,
};

export const GUESTS = {
  move: 2.7, sizes: [[1, 0.3], [2, 0.5], [3, 0.1], [4, 0.1]],
  think: 2, eat: 9, pay: 1.5,
  patience: 42, // seconds of waiting before a group gives up
  seatedBonus: 0.35, orderedBonus: 0.4,
  hostDrain: 0.6, // the line loses patience this much slower with a Maitre D
  tip: 0.35,
  icons: ['👷', '🧑‍🔧', '🧑‍⚕️', '🧑‍🌾', '🥷', '🧑‍✈️', '🧑‍🏭', '🧑‍🎨', '🧑‍🚀', '🧑‍🚒', '🕵️', '🧑‍🎤', '🧑‍🏫', '🧑‍🔬', '🧙'],
};

export const REP = { start: 2, step: 0.065, walkout: 0.05, leaveLine: 0.02 };
export const DEMAND = { base: 3.7, perStar: 3.4, appealScale: 45 };
export const REFUND = 0.5;
export const START = { cash: 200 };
export const NAMES = ['Ada', 'Bo', 'Cleo', 'Dev', 'Eli', 'Fern', 'Gus', 'Hana', 'Iris', 'Jun', 'Kit', 'Lou', 'Mina', 'Nico', 'Opal', 'Pax', 'Quinn', 'Rosa', 'Sol', 'Tess', 'Uma', 'Vic', 'Wren', 'Yuki', 'Zane'];
