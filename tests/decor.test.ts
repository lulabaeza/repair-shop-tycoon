import { describe, expect, it } from 'vitest';
import { economy } from '../src/core/config';
import { buyDecor, buyTheme, decorBlock, decorBonus, decorMultiplier, ownedSlots, setTheme, themeBonus } from '../src/core/decor';
import { manualRepairPayout, totalIncomePerSecond } from '../src/core/economy';
import { Game, type GameEvent } from '../src/core/game';
import { computeOffline } from '../src/core/offline';
import { earningsForReputation, sellToChain } from '../src/core/prestige';
import { parseSave, serializeSave } from '../src/core/save';
import { createInitialState, type GameState } from '../src/core/state';

const items = economy.decor.items;
const home = items.filter((i) => i.location === 'kitchen-table');
const shop = items.find((i) => i.location !== 'kitchen-table')!;
const [, ...extraThemes] = economy.decor.themes;
const theme = extraThemes[0]!;

function startup(screws = 1000): GameState {
  const s = createInitialState();
  s.devices['smartphone'] = { unlocked: true, technicians: 20 };
  s.goldenScrews = screws;
  return s;
}

describe('decorations', () => {
  it('cost golden screws and add their bonus to income at their own location', () => {
    const base = startup();
    const item = home[0]!;
    const bought = buyDecor(base, item.id);
    expect(bought.goldenScrews).toBe(base.goldenScrews - item.cost);
    expect(bought.decor[item.id]).toBe(true);
    expect(decorBonus(bought, 'kitchen-table')).toBeCloseTo(item.incomeBonus, 9);
    expect(totalIncomePerSecond(bought)).toBeCloseTo(totalIncomePerSecond(base) * (1 + item.incomeBonus), 6);
    expect(manualRepairPayout(bought, 'smartphone')).toBeCloseTo(manualRepairPayout(base, 'smartphone') * (1 + item.incomeBonus), 6);
    expect(ownedSlots(bought, 'kitchen-table')).toEqual([item.slot]);
    expect(ownedSlots(bought, 'storefront')).toEqual([]);
  });

  it('add up within a location, and leave other locations alone', () => {
    let s = startup();
    for (const i of home) s = buyDecor(s, i.id);
    expect(decorBonus(s, 'kitchen-table')).toBeCloseTo(home.reduce((a, i) => a + i.incomeBonus, 0), 9);
    expect(decorMultiplier(s, 'storefront')).toBe(1);
  });

  it('can only be bought once, with enough screws, for a shop you have opened', () => {
    const s = startup();
    const once = buyDecor(s, home[0]!.id);
    expect(decorBlock(once, home[0]!)).toBe('owned');
    expect(buyDecor(once, home[0]!.id)).toBe(once);
    expect(decorBlock(s, shop)).toBe('locked');
    expect(buyDecor(s, shop.id)).toBe(s);
    const open = { ...s, locations: { ...s.locations, [shop.location]: { unlocked: true } } };
    expect(decorBlock(open, shop)).toBeNull();
    expect(decorBlock({ ...open, goldenScrews: shop.cost - 1 }, shop)).toBe('screws');
    expect(buyDecor({ ...open, goldenScrews: shop.cost - 1 }, shop.id).decor[shop.id]).toBe(false);
  });
});

describe('themes', () => {
  it('start on the free default with no bonus', () => {
    const s = createInitialState();
    expect(s.theme).toBe(economy.decor.themes[0]!.id);
    expect(s.themes[s.theme]).toBe(true);
    expect(themeBonus(s)).toBe(0);
  });

  it('are bought, put on at once, and add their bonus to all income', () => {
    const base = startup();
    const s = buyTheme(base, theme.id);
    expect(s.goldenScrews).toBe(base.goldenScrews - theme.cost);
    expect(s.theme).toBe(theme.id);
    expect(totalIncomePerSecond(s)).toBeCloseTo(totalIncomePerSecond(base) * (1 + theme.incomeBonus), 6);
  });

  it('stack with decorations by multiplying', () => {
    let s = buyDecor(startup(), home[0]!.id);
    s = buyTheme(s, theme.id);
    expect(decorMultiplier(s, 'kitchen-table')).toBeCloseTo((1 + home[0]!.incomeBonus) * (1 + theme.incomeBonus), 9);
  });

  it('can be switched for free between owned ones; unowned ones stay out of reach', () => {
    const base = startup();
    const s = buyTheme(base, theme.id);
    const back = setTheme(s, economy.decor.themes[0]!.id);
    expect(back.theme).toBe(economy.decor.themes[0]!.id);
    expect(back.goldenScrews).toBe(s.goldenScrews);
    expect(setTheme(back, theme.id).theme).toBe(theme.id);
    expect(setTheme(base, theme.id)).toBe(base);
    expect(buyTheme({ ...base, goldenScrews: theme.cost - 1 }, theme.id).theme).toBe(base.theme);
    expect(buyTheme(s, theme.id)).toBe(s);
  });
});

describe('decorations and themes across the game', () => {
  it('are kept when selling to a chain', () => {
    let s = buyDecor(startup(), home[0]!.id);
    s = buyTheme(s, theme.id);
    const ready = { ...s, totalEarnings: earningsForReputation(5) };
    const sold = sellToChain(ready);
    expect(sold).not.toBe(ready);
    expect(sold.decor[home[0]!.id]).toBe(true);
    expect(sold.themes[theme.id]).toBe(true);
    expect(sold.theme).toBe(theme.id);
  });

  it('count in offline earnings', () => {
    let s = startup();
    s.managers['kitchen-table'] = true;
    const plain = computeOffline(s, 0, 3_600_000).earned;
    s = buyDecor(s, home[0]!.id);
    expect(computeOffline(s, 0, 3_600_000).earned).toBeCloseTo(plain * (1 + home[0]!.incomeBonus), 4);
  });

  it('survive saving; a v8 save loads with none owned and the default theme', () => {
    let s = buyDecor(startup(), home[1]!.id);
    s = buyTheme(s, theme.id);
    const { save } = parseSave(serializeSave(s, 1000));
    expect(save.state.decor[home[1]!.id]).toBe(true);
    expect(save.state.theme).toBe(theme.id);

    const old = { ...createInitialState(), saveVersion: 8 } as Record<string, unknown>;
    delete old['decor'];
    delete old['themes'];
    delete old['theme'];
    const r = parseSave(JSON.stringify({ saveVersion: 8, lastSavedAt: 1000, state: old }));
    expect(r.migratedFrom).toBe(8);
    expect(Object.values(r.save.state.decor).some(Boolean)).toBe(false);
    expect(r.save.state.theme).toBe(economy.decor.themes[0]!.id);
    expect(r.save.state.themes[economy.decor.themes[0]!.id]).toBe(true);
  });

  it('fall back to the default theme when a save names one it does not own', () => {
    const s = { ...createInitialState(), theme: theme.id };
    const { save } = parseSave(serializeSave(s, 1000));
    expect(save.state.theme).toBe(economy.decor.themes[0]!.id);
  });

  it('the game buys and announces them', () => {
    const game = new Game(startup());
    const seen: GameEvent[] = [];
    game.on((e) => seen.push(e));
    expect(game.buyDecor(home[0]!.id)).toBe(true);
    expect(game.buyDecor(home[0]!.id)).toBe(false);
    expect(game.buyTheme(theme.id)).toBe(true);
    expect(game.wearTheme(economy.decor.themes[0]!.id)).toBe(true);
    expect(game.wearTheme(economy.decor.themes[0]!.id)).toBe(false);
    expect(seen).toEqual([
      { type: 'decorated', what: 'decor', id: home[0]!.id },
      { type: 'decorated', what: 'theme', id: theme.id },
      { type: 'decorated', what: 'theme', id: economy.decor.themes[0]!.id },
    ]);
  });
});
