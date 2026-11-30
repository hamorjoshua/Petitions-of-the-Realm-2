// Everything that exists is data. These tables are the only place where a particular need,
// kind of matter, living thing or way of making is named. No process may refer to a row by name.

export const YEAR = 52;

// --- Needs: what a person must have, and how much its lack harms ---
// The design's list also has health, safety, company, standing, security in what one holds and the
// hope of salvation. Nothing made can serve those; they wait for bonds on bonds, bodies and beliefs.

export interface NeedRow {
  id: string;
  /** Person-weeks wanted each week, before cold. */
  per: number;
  /** More wanted for each degree the week is colder than `P.chillFrom`. */
  cold: number;
  /** Wear a week of going wholly without adds, as a share of `P.hurt`. */
  harm: number;
  /** Weeks of cover a person would like to hold. */
  horizon: number;
}

export const NEEDS: NeedRow[] = [
  { id: 'food', per: 1, cold: 0, harm: 1, horizon: 60 },
  { id: 'flesh', per: 0.12, cold: 0, harm: 0.1, horizon: 8 },
  { id: 'warmth', per: 0, cold: 0.07, harm: 0.5, horizon: 30 },
  { id: 'dress', per: 1, cold: 0, harm: 0.15, horizon: 60 },
  { id: 'roof', per: 1, cold: 0, harm: 0.25, horizon: 300 },
  { id: 'savour', per: 0.04, cold: 0, harm: 0.08, horizon: 20 },
  { id: 'drink', per: 0.5, cold: 0, harm: 0.1, horizon: 10 },
  { id: 'repose', per: 1, cold: 0, harm: 0.2, horizon: 2 },
];

// --- Matter: every kind is a row of the same shape ---

export interface KindRow {
  id: string;
  /** A good a sumptuary statute may keep from common houses. */
  lux?: boolean;
  /** Person-weeks of each need one unit meets in a week of use. */
  serves?: Record<string, number>;
  /** Share of a unit lost by a week of use (1: used up; small: worn a little). */
  use: number;
  /** Share lost each week just by keeping it. */
  keep: number;
  /** Effort to carry one unit one cell. */
  weight: number;
  /** Cannot be carried at all. */
  fixed?: boolean;
  /** Work it helps, and by how much it multiplies a day of it. */
  aids?: Record<string, number>;
}

export const KINDS: KindRow[] = [
  { id: 'grain', serves: { food: 1 }, use: 1, keep: 0.004, weight: 1 },
  { id: 'meat', serves: { food: 1, flesh: 1 }, use: 1, keep: 0.25, weight: 1 },
  { id: 'haul', serves: { food: 0.8, flesh: 1 }, use: 1, keep: 0.35, weight: 1 },
  { id: 'cured', serves: { food: 1, flesh: 1 }, use: 1, keep: 0.01, weight: 1 },
  { id: 'timber', serves: { warmth: 1 }, use: 1, keep: 0.002, weight: 2 },
  { id: 'fleece', use: 1, keep: 0.004, weight: 0.5 },
  { id: 'cloth', lux: true, serves: { dress: 1 }, use: 0.02, keep: 0.002, weight: 0.5 },
  { id: 'ore', use: 1, keep: 0, weight: 3 },
  { id: 'blade', use: 0.012, keep: 0.001, weight: 1, aids: { cut: 1.6 } },
  { id: 'coulter', use: 0.012, keep: 0.001, weight: 4, aids: { till: 1.8 } },
  { id: 'brine', lux: true, serves: { savour: 1 }, use: 1, keep: 0.002, weight: 1 },
  { id: 'ale', lux: true, serves: { drink: 1 }, use: 1, keep: 0.05, weight: 1.5 },
  { id: 'leisure', serves: { repose: 1 }, use: 1, keep: 1, weight: 999, fixed: true },
  { id: 'hall', serves: { roof: 6 }, use: 0.004, keep: 0.002, weight: 999, fixed: true },
];

// --- What lives or lies on the land ---

export interface StockRow {
  stint?: 'woods' | 'waters' | 'herds';
  id: string;
  /** The most a cell of full potential can bear. */
  cap: number;
  /** Weekly growth at low density, while the week is warm enough. */
  r: number;
  /** Grows at or above `lo`; below `kill`, withers by `frost` a week; in between, it waits. */
  lo: number;
  kill: number;
  frost: number;
  /** Comes back by itself from nothing, this much a week. */
  self: number;
  /** Capacity rises with soil to this power (0: indifferent to soil). */
  soil: number;
  /** Capacity follows the cell's moisture. */
  wet?: boolean;
  /** Soil it takes for each unit grown. */
  drain: number;
  /** What it feeds on, units a week for each unit of itself, and how fast it dies unfed. */
  eats?: Record<string, number>;
  /** What it feeds on in people's stores. */
  eatsStore?: Record<string, number>;
  /** How much of the rain it holds back when it stands full; the share of it a flood carries off; what it adds to the soil; the share that wanders off each week toward better feeding. */
  holds?: number; drowns?: number; dung?: number; roams?: number;
  /** The most of what it feeds on that it can take in a week, as a share of what is there. */
  catch?: number;
  starve?: number;
  /** The level at which a day's taking yields half its full rate. */
  thin: number;
  /** Where it is found at the founding: weights on low ground, high ground and open water; `rare` cells only. */
  lies: { base: number; low: number; high: number; water: number; rare?: number };
  /** How full the founding leaves it. */
  start: number;
}

export const STOCKS: StockRow[] = [
  { id: 'sward', holds: 0.35, drowns: 0.1, cap: 320, r: 0.25, lo: 5, kill: 1, frost: 0.03, self: 2, soil: 0.5, wet: true, drain: 0, thin: 60, lies: { base: 1, low: 0, high: 0, water: 0 }, start: 0.6 },
  { id: 'grove', stint: 'woods', holds: 0.8, cap: 1600, r: 0.02, lo: 5, kill: -99, frost: 0, self: 0.6, soil: 0.3, drain: 0, thin: 300, lies: { base: 0.1, low: 0, high: 1.1, water: 0 }, start: 0.7 },
  { id: 'corn', holds: 0.2, drowns: 0.3, cap: 1000, r: 0.2, lo: 6, kill: 1.5, frost: 0.3, self: 0, soil: 1.5, wet: true, drain: 0.00012, thin: 250, lies: { base: 0.15, low: 1, high: 0, water: 0 }, start: 0 },
  { id: 'herd', stint: 'herds', dung: 0.0002, cap: 0, r: 0.012, lo: -99, kill: -99, frost: 0, self: 0.05, soil: 0, drain: 0, eats: { sward: 0.5 }, starve: 0.06, thin: 6, lies: { base: 1, low: 0, high: 0, water: 0 }, start: 12 },
  { id: 'shoal', stint: 'waters', cap: 260, r: 0.08, lo: -99, kill: -99, frost: 0, self: 1, soil: 0, drain: 0, thin: 70, lies: { base: 0, low: 0, high: 0, water: 1 }, start: 0.7 },
  { id: 'vein', cap: 4000, r: 0, lo: -99, kill: -99, frost: 0, self: 0, soil: 0, drain: 0, thin: 200, lies: { base: 0, low: 0, high: 1, water: 0, rare: 3 }, start: 1 },
  { id: 'pack', cap: 0, r: 0.01, lo: -99, kill: -99, frost: 0, self: 0.01, soil: 0, drain: 0, eats: { herd: 0.03 }, catch: 0.05, starve: 0.05, roams: 0.3, thin: 1, lies: { base: 0, low: 0, high: 1, water: 0 }, start: 0.2 },
  { id: 'vermin', cap: 0, r: 0.05, lo: -99, kill: 1, frost: 0.2, self: 0.05, soil: 0, drain: 0, eatsStore: { grain: 0.05 }, catch: 0.02, starve: 0.1, roams: 0.2, thin: 1, lies: { base: 1, low: 0, high: 0, water: 0 }, start: 0.5 },
  { id: 'blight', cap: 0, r: 0.15, lo: -99, kill: 2, frost: 0.5, self: 0.02, soil: 0, wet: true, drain: 0, eats: { corn: 0.1 }, starve: 0.4, roams: 0.3, thin: 1, lies: { base: 1, low: 0, high: 0, water: 0 }, start: 0 },
  { id: 'seep', cap: 40, r: 0, lo: -99, kill: -99, frost: 0, self: 2, soil: 0, drain: 0, thin: 10, lies: { base: 1, low: 0, high: 0, water: 0, rare: 2 }, start: 1 },
];

// --- Ways of making: what a day of work turns into what ---

export interface RecipeRow {
  id: string;
  /** Taken from the land, units a day at full richness. */
  from?: Record<string, number>;
  /** Taken from the store, units a day. */
  in?: Record<string, number>;
  /** Put into the store, units a day. */
  out?: Record<string, number>;
  /** Put onto the land, units a day. */
  to?: Record<string, number>;
  /** The help that multiplies it. */
  aid?: string;
}

export const RECIPES: RecipeRow[] = [
  { id: 'sowing', in: { grain: 3 }, to: { corn: 3 }, aid: 'till' },
  { id: 'reaping', from: { corn: 12 }, out: { grain: 12 }, aid: 'cut' },
  { id: 'culling', from: { herd: 1 }, out: { meat: 3, fleece: 1 }, aid: 'cut' },
  { id: 'netting', from: { shoal: 5 }, out: { haul: 5 } },
  { id: 'felling', from: { grove: 6 }, out: { timber: 6 }, aid: 'cut' },
  { id: 'digging', from: { vein: 2 }, out: { ore: 2 } },
  { id: 'panning', from: { seep: 2 }, out: { brine: 2 } },
  { id: 'forging', in: { ore: 1, timber: 2 }, out: { blade: 0.34 } },
  { id: 'wrighting', in: { ore: 1, timber: 3 }, out: { coulter: 0.25 } },
  { id: 'weaving', in: { fleece: 1 }, out: { cloth: 1 } },
  { id: 'salting', in: { meat: 3, brine: 0.3 }, out: { cured: 3 } },
  { id: 'smoking', in: { haul: 4, brine: 0.3 }, out: { cured: 3 } },
  { id: 'brewing', in: { grain: 2 }, out: { ale: 3 } },
  { id: 'resting', out: { leisure: 1 } },
  { id: 'raising', in: { timber: 3 }, out: { hall: 0.06 } },
];

// --- Constants ---

export const P = {
  /** The founding's estates: one lord for so many hamlets, with so many men about him and so much more laid by; a priest's share and the Crown's share of what is gathered. */
  lordEvery: 3, lordMen: 4, lordStore: 3, manorShare: 0.2, tithe: 0.1, crownDue: 0.05,
  /** The toy, which the tests use. */
  side: 10,
  souls: 200,
  /** The realm a run is played on: as large as fits a tenth of a second a week. */
  realmSide: 20, realmSouls: 900,
  /** Years lived through before the run begins, so that its people inherit a past. */
  past: 30,

  // The sky
  tMean: 9.5, tAmp: 8, hotWeek: 28, upland: 3,
  rainMean: 14, rainSeason: 0.2, wetWeek: 46,
  skyPersist: 0.8, skyRealm: 0.6, skyQuarter: 0.4, skyCell: 0.2, sigmaT: 2, sigmaR: 0.42,
  wetKeep: 0.8, downhill: 0.15, soilMend: 0.012,
  /** Soil a week's run of water carries off a bare slope; how many times its usual flow a channel carries before it floods. */
  wash: 0.02, bankfull: 4,

  // A body's week
  days: 6, block: 2, reach: 2, travel: 0.15, dealReach: 4, carry: 0.004,
  chillFrom: 12,
  /** Take at most this share of what stands on a cell in a week. */
  glean: 0.9,

  // A person
  hurt: 0.1, heal: 0.1,
  /** Nothing replenishes itself; replenishment is always somebody's work. A body wholly unfed keeps only this share of
   *  its mending (healFloor). Worn soil is restored only by herds. A living stock grows back from its breeding stock,
   *  what has stood on the place and beside it over the years: that follows the standing stock at this rate a week
   *  (broodRate: about eight years), and where the breeding stock is gone, here and beside, nothing comes back at all.
   *  So a realm lives on what it inherited, and declines as it draws that down. */
  healFloor: 0.75, broodRate: 0.0024,
  /** Weeks the Crown's word takes to travel one place, from its seat or from a clerk posted in the country. */
  wordPace: 2,
  age0: 0.01, ageFrom: 60, ageRate: 8, infant: 0.05, infantSpan: 26,
  workFrom: 7, workFull: 16, workWane: 55, workEnd: 80,
  eatLeast: 0.4, eatFull: 14,
  wedHe: 18, wedShe: 16, bearTo: 42, fertile: 6, spacing: 130, hearth: 7,
  sound: 1, soundSpread: 0.18,

  // Choosing
  /** Worth today of something that will only be had later. */
  later: 0.7,
  /** Growing weeks at the end of the season that nobody counts on. */
  prudence: 4,
  /** How strongly a holder waits for what is still growing. */
  waitFor: 20,
  /** A day's work must be worth at least this, or the day is rested. */
  rest: 0.002,
  /** Weeks of cover under which a body asks, and under which it will take. */
  short: 6, dire: 1.5,
  inputShare: 0.5, aidDays: 40, pile: 12,
  /** A swap must better both rates of exchange by this much. */
  edge: 1.15, part: 0.3,

  // Bonds
  kin: 0.5,
  claim: 0.05, lapse: 0.012, held: 0.05,
  premium: 0.25, term: 40, trust: 0.85,
  warm: 0.04, fade: 0.995, barAt: -0.6,
  blow: 0.12,
  /** Days of work owed to a house for one of its people killed. */
  bloodPrice: 60,
  /** The regard at which those who deal together become a body, how many it takes, and the share of plenty each puts in common. */
  band: 0.15, bandOf: 3, common: 0.03,
  /** A lease: the share of what is gathered that goes to whoever let the ground, how long it runs, and how long ground lies unused before it is let. */
  rent: 0.33, lease: 104, idle: 60, plots: 2,
  /** Days owed for goods, as a multiple of the days it takes to make them. */
  hire: 1.5,
  /** Dealing: how much a thing promised is worth beside a thing in hand, the margin the other must be left, the share of the gain usually conceded, and the weeks of going without before something new is tried. */
  /** Belief: how much a harm adds to what is blamed, how fast belief fades, how strong it must be to be told and to be acted on, and how long a thing met with stays in mind. */
  /** Skill: what a day of a kind of work adds, the most it reaches, what it slips back to unused, and what a child starts with. */
  practise: 0.004, mastery: 1.6, rust: 0.002, green: 0.6,
  blame: 0.5, forget: 0.995, tell: 0.2, heed: 0.5, mind: 12,
  /** The court: hearings a week, seats at the audience, weeks a matter waits before it is dropped, weeks a reign lasts. */
  /** The most days a week a lord may draw in boon-work from one tenant; the stain a starving house takes each week it works cursed ground. */
  boonMax: 3, defyStain: 0.1,
  /** How much of its fear of cursed ground a house keeps for each week it works that ground and comes to no harm. */
  defyDoubt: 0.85,
  /** The Crown's works: timber each costs; how much higher a dike makes the bank; how slowly a granary's grain spoils
   *  against a house's; how far a granary, post or chapel reaches; the weeks of food a house keeps before it gives to
   *  the granary, and the share of the rest it gives. */
  workCost: { granary: 40, dike: 30, reserve: 15, post: 25, chapel: 30 } as Record<string, number>,
  /** Under a stinted forest law, how much clearing a place may carry before no more is allowed there. */
  stint: 60,
  /** How fast a warden's ambition grows each week, before the size of his country is reckoned in: at 1 he defies the Crown. */
  wardenAmbition: 0.004,
  /** Grain a royal progress costs (none in the Chancery); tallies past which the King's credit fails; the weeks a commission may wait for timber. */
  progressCost: 10, tallyLimit: 200, commissionWait: 13, eyreCost: 60,
  dikeBank: 1.8, granaryKeep: 0.25, workReach: 1, postReach: 2, granaryFull: 10, granaryShare: 0.15,
  /** The fewest aggrieved houses, bound together, that make a faction, however small the realm. */
  factionMin: 3,
  hearings: 3, seats: 6, wait: 13, reign: 156,
  /** Going to court: what it costs beside what is hoped for, the days it takes, and how far one ruling moves what a house expects (its own; its neighbours'). */
  /** The Crown's store at the start, in weeks of each pressing need for the whole realm; the share of what it enforces that it keeps; weeks the regent's word runs; the harm of breaking it. */
  crownWeeks: 1, crownFee: 0.1, wordWeeks: 13, harmWord: 50,
  /** Rights: the share owed to the holder, the days a house must have worked to ask for one, what the Crown asks for selling one, how fast the reckoning of who works where fades, and how long a ban lasts. */
  /** Ambition: weeks of the first need beyond which a house is content and looks to more than need; what it values a day spent claiming new ground at, at full drive. */
  content: 26, surplusShare: 0.5,
  /** The sacred. */
  sanctuary: 0.5, stainMark: 0.4, schism: 0.45, shrineChance: 0.15, shrineGift: 0.1, sacrilegeCost: 1.0, interdictGrief: 1.5, mortmainDevotion: 0.65,
  /** How far kin reach one another: to deal, to tell what they hold true, to marry. Further than neighbours do. */
  far: 8,
  /** Days a week a tenant owes its lord by custom when he needs hands. */
  boon: 2,
  /** Years before one who saw ground lost may claim it back by blood; one born after the loss may claim it at once. */
  heirYears: 10,
  toll: 0.2, charterDays: 40, charterFee: 40, workedFade: 0.985, banWeeks: 104,
  /** Harm laid to the court by one who could find no one to deal with because of what the law now says. */
  harmChilled: 3,
  pleaCost: 0.15, pleaDays: 3, pleaOwn: 0.5, pleaSeen: 0.15,
  /** Harm laid at the court's door: by kind; the grievance at which a house has had enough; the share of houses that must have had enough for confidence to be withdrawn; how fast grievance fades. */
  harmLost: 30, harmPaid: 12, harmUnheard: 5, harmReversed: 15, aggrieved: 40, faction: 0.12, griefFade: 0.98,
  /** Weeks a plan is held before it is given up as hopeless. */
  resolve: 26,
  patience: 0.9, margin: 1.05, concede: 0.33, stuck: 4,
  stay: 1.6, scout: 4,
};

// --- The tables compiled to indices, so that processes can loop without knowing a name ---

export interface Kind { id: string; serves: number[]; use: number; keep: number; weight: number; fixed: boolean; aids: Record<string, number>; lux: boolean }
export interface Stock extends Omit<StockRow, 'eats' | 'eatsStore'> { eats: [number, number][]; eatsStore: [number, number][]; eater: boolean; sown: boolean; reap: number; needs: number[] }
export interface Recipe { id: string; from: [number, number][]; inp: [number, number][]; out: [number, number][]; to: [number, number][]; aid: string | null }

const index = (rows: { id: string }[], what: string) => (id: string): number => {
  const i = rows.findIndex(r => r.id === id);
  if (i < 0) throw new Error(`no ${what} called "${id}"`);
  return i;
};
const need = index(NEEDS, 'need'), kind = index(KINDS, 'kind'), stock = index(STOCKS, 'stock');
const pairs = (o: Record<string, number> | undefined, f: (id: string) => number): [number, number][] => Object.entries(o ?? {}).map(([k, v]) => [f(k), v]);

export const NN = NEEDS.length, NK = KINDS.length, NS = STOCKS.length;

export const Kn: Kind[] = KINDS.map(k => {
  const serves = NEEDS.map(() => 0);
  for (const [n, v] of pairs(k.serves, need)) serves[n] = v;
  return { id: k.id, serves, use: k.use, keep: k.keep, weight: k.weight, fixed: !!k.fixed, aids: k.aids ?? {}, lux: !!k.lux };
});

export const Rc: Recipe[] = RECIPES.map(r => ({ id: r.id, from: pairs(r.from, stock), inp: pairs(r.in, kind), out: pairs(r.out, kind), to: pairs(r.to, stock), aid: r.aid ?? null }));

export const St: Stock[] = STOCKS.map((s, i) => {
  const reap = Rc.findIndex(r => r.from.some(([k]) => k === i));
  const needs = NEEDS.map((_, n) => n).filter(n => reap >= 0 && Rc[reap]!.out.some(([k]) => Kn[k]!.serves[n]! > 0));
  return { ...s, eats: pairs(s.eats, stock), eatsStore: pairs(s.eatsStore, kind), eater: !!s.eats || !!s.eatsStore, sown: Rc.some(r => r.to.some(([k]) => k === i)), reap, needs };
});
/** The kinds that give each help. */
export const AIDERS: Record<string, number[]> = {};
Kn.forEach((k, i) => { for (const a of Object.keys(k.aids)) (AIDERS[a] ??= []).push(i); });

/** For each need, the kinds that serve it, the quickest to spoil first. */
export const SERVING: number[][] = NEEDS.map((_, n) => Kn.map((_k, i) => i).filter(i => Kn[i]!.serves[n]! > 0).sort((a, b) => Kn[b]!.keep - Kn[a]!.keep));
/** Needs, the most harmful first. */
export const BY_HARM: number[] = NEEDS.map((_, n) => n).sort((a, b) => NEEDS[b]!.harm - NEEDS[a]!.harm);

/** The days of work one unit of each kind takes to make, at the full rate. */
export const TOIL: number[] = Kn.map((_k, i) => {
  let best = Infinity;
  for (const r of Rc) for (const [k, q] of r.out) if (k === i && q > 0) best = Math.min(best, 1 / q);
  return best === Infinity ? 1 : best;
});
