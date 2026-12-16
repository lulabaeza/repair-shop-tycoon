import { describe, expect, it } from 'vitest';
import raw from '../src/data/economy.json';
import { EconomyConfigError, economy, getDevice, getLocation, parseEconomy } from '../src/core/config';

/** Deep copy of the real JSON so each test can break one thing. */
function fresh(): any {
  return structuredClone(raw);
}

describe('economy.json loader', () => {
  it('loads the real economy.json', () => {
    expect(economy.version).toBe(1);
    expect(economy.devices.map((d) => d.id)).toEqual([
      'smartphone',
      'tablet',
      'flip-phone',
      'laptop',
      'game-console',
      'desktop-pc',
    ]);
    expect(economy.locations.map((l) => l.id)).toEqual(['kitchen-table', 'storefront', 'mall-kiosk']);
    expect(economy.global.costGrowthPerPurchase).toBe(1.2);
    expect(economy.pacingTargets.storefrontMinutes).toEqual([30, 45]);
  });

  it('matches the pacing table income for 10 technicians (sanity check on the data)', () => {
    const phone = getDevice('smartphone');
    expect((phone.payout / phone.repairTimeSeconds) * 10).toBeCloseTo(16.7, 1);
    const console_ = getDevice('game-console');
    expect((console_.payout / console_.repairTimeSeconds) * 10).toBeCloseTo(16666.7, 1);
  });

  it('starts the player with a free device at a free location', () => {
    expect(economy.devices[0]!.unlockCost).toBe(0);
    expect(getLocation(economy.devices[0]!.location).unlockCost).toBe(0);
  });

  it('drops underscore comment keys from the typed result', () => {
    expect(economy).not.toHaveProperty('_comment');
    expect(economy.managers).not.toHaveProperty('_note');
  });

  it('throws for unknown ids in lookups', () => {
    expect(() => getDevice('toaster')).toThrow(/toaster/);
    expect(() => getLocation('moon-base')).toThrow(/moon-base/);
  });

  describe('rejects broken data with a clear path', () => {
    const cases: [string, (j: any) => void, RegExp][] = [
      ['missing global', (j) => delete j.global, /global must be an object/],
      ['growth rate of 1 (bulk cost divides by g-1)', (j) => (j.global.costGrowthPerPurchase = 1), /costGrowthPerPurchase must be > 1/],
      ['negative payout', (j) => (j.devices[0].payout = -5), /devices\[0\]\.payout must be > 0/],
      ['string cost', (j) => (j.devices[1].unlockCost = '3000'), /devices\[1\]\.unlockCost must be a finite number/],
      ['zero repair time', (j) => (j.devices[2].repairTimeSeconds = 0), /repairTimeSeconds must be > 0/],
      ['unknown device location', (j) => (j.devices[0].location = 'garage'), /unknown location "garage"/],
      ['duplicate device id', (j) => (j.devices[1].id = 'smartphone'), /duplicate id "smartphone"/],
      ['empty repair steps', (j) => (j.devices[0].repairSteps = []), /repairSteps must not be empty/],
      ['fractional bench count', (j) => (j.locations[0].benches = 1.5), /benches must be an integer/],
      ['unsorted milestones', (j) => (j.global.milestoneThresholds = [10, 50, 25]), /strictly increasing/],
      ['offline efficiency above 1', (j) => (j.global.offlineEfficiency = 1.5), /offlineEfficiency must be <= 1/],
      ['offline max below base cap', (j) => (j.global.offlineCapHoursMax = 4), /offlineCapHoursMax must be >= 8/],
      ['missing manager cost', (j) => delete j.managers.costPerLocation.storefront, /costPerLocation\.storefront/],
      ['manager for unknown location', (j) => (j.managers.costPerLocation.moon = 1), /unknown location "moon"/],
      ['tool that does nothing', (j) => (j.tools[0].multiplier = 1), /tools\[0\]\.multiplier must be > 1/],
      ['duplicate tool', (j) => (j.tools[1].id = j.tools[0].id), /tools has duplicate id/],
      ['zero boost time', (j) => (j.global.boostSecondsPerTap = 0), /boostSecondsPerTap must be > 0/],
      ['missing manualRepair', (j) => delete j.manualRepair, /manualRepair must be an object/],
      ['negative customer pause', (j) => (j.manualRepair.customerArrivalSeconds = -1), /customerArrivalSeconds must be >= 0/],
      ['device dropping an unknown part', (j) => (j.devices[0].salvage = ['sprocket']), /devices\[0\]\.salvage\[0\] must be a common part id/],
      ['device dropping the rare part', (j) => (j.devices[0].salvage = ['vintage-chip']), /must be a common part id/],
      ['device without salvage', (j) => (j.devices[0].salvage = []), /devices\[0\]\.salvage must not be empty/],
      ['drop chance above 1', (j) => (j.salvage.handDropChance = 1.5), /handDropChance must be <= 1/],
      ['zero bench salvage time', (j) => (j.salvage.benchSalvageSeconds = 0), /benchSalvageSeconds must be > 0/],
      ['duplicate part', (j) => (j.salvage.parts[1].id = 'screw'), /salvage\.parts has duplicate id "screw"/],
      ['recipe with unknown part', (j) => (j.gadgets[0].recipe = { sprocket: 2 }), /gadgets\[0\]\.recipe refers to unknown part "sprocket"/],
      ['fractional recipe count', (j) => (j.gadgets[0].recipe.screw = 1.5), /recipe\.screw must be an integer/],
      ['empty recipe', (j) => (j.gadgets[0].recipe = {}), /gadgets\[0\]\.recipe must not be empty/],
      ['gadget for unknown device', (j) => (j.gadgets[0].effect.device = 'toaster'), /unknown device "toaster"/],
      ['gadget that does nothing', (j) => (j.gadgets[0].effect.multiplier = 1), /effect\.multiplier must be > 1/],
      ['unknown gadget effect', (j) => (j.gadgets[0].effect.kind = 'teleport'), /effect\.kind must be/],
      ['duplicate gadget', (j) => (j.gadgets[1].id = j.gadgets[0].id), /gadgets has duplicate id/],
      ['achievements not an array', (j) => (j.achievements = {}), /achievements must be an array/],
      ['achievement with unknown kind', (j) => (j.achievements[0].condition = { kind: 'vibes' }), /achievements\[0\]\.condition\.kind must be one of/],
      ['achievement at unknown location', (j) => (j.achievements[0].condition = { kind: 'location', location: 'moon' }), /unknown location "moon"/],
      ['achievement needing more gadgets than exist', (j) => (j.achievements[0].condition = { kind: 'gadgets', count: 99 }), /count must be <= /],
      ['fractional achievement count', (j) => (j.achievements[0].condition = { kind: 'hand-repairs', count: 1.5 }), /must be an integer/],
      ['achievement bonus above 100%', (j) => (j.achievements[0].bonus = 2), /bonus must be <= 1/],
      ['duplicate achievement id', (j) => j.achievements.push({ ...j.achievements[0] }), /achievements has duplicate id/],
      ['sale offered at 0 reputation', (j) => (j.prestige.minimumReputationToOffer = 0), /minimumReputationToOffer must be >= 1/],
      ['fractional first suggestion', (j) => (j.prestige.firstSuggestedReputation = 2.5), /firstSuggestedReputation must be an integer/],
      ['zero later suggestion', (j) => (j.prestige.laterSuggestedGain = 0), /laterSuggestedGain must be > 0/],
      ['order kind weight for an unknown kind', (j) => (j.orders.kindWeights.dance = 1), /has unknown kind "dance"/],
      ['no hand-repair orders (nothing to offer at the start)', (j) => (j.orders.kindWeights['hand-repairs'] = 0), /hand-repairs must be > 0/],
      ['no order sizes', (j) => (j.orders.sizes = []), /orders.sizes must not be empty/],
      ['fractional order reward', (j) => (j.orders.sizes[0].reward = 1.5), /reward must be an integer/],
      ['too many order slots', (j) => (j.orders.slots = 9), /slots must be <= 6/],
      ['run milestones out of order', (j) => j.runMilestones.reverse(), /strictly increasing/],
      ['duplicate run milestone', (j) => j.runMilestones.push({ ...j.runMilestones[0], earnings: 1e30 }), /runMilestones has duplicate id/],
      ['fractional welcome gift', (j) => (j.goldenScrews.welcomeGiftScrews = 0.5), /welcomeGiftScrews must be an integer/],
      ['boost that does nothing', (j) => (j.boosts.incomeMultiplier = 1), /incomeMultiplier must be > 1/],
      ['boost longer than the maximum', (j) => (j.boosts.items[0].minutes = 9999), /must fit in maxActiveHours/],
      ['unknown boost kind', (j) => (j.boosts.items[0].kind = 'nap'), /must be "income" or "warp"/],
      ['free boost', (j) => (j.boosts.items[0].cost = 0), /cost must be >= 1/],
      ['decoration in an unknown location', (j) => (j.decor.items[0].location = 'moon'), /is not a location/],
      ['two decorations in one slot', (j) => (j.decor.items[1].slot = j.decor.items[0].slot), /has two decorations for/],
      ['free decoration', (j) => (j.decor.items[0].cost = 0), /cost must be >= 1/],
      ['decoration with no bonus', (j) => (j.decor.items[0].incomeBonus = 0), /incomeBonus must be > 0/],
      ['paid default theme', (j) => (j.decor.themes[0].cost = 5), /default theme: it must be free/],
      ['free extra theme', (j) => (j.decor.themes[1].cost = 0), /cost must be >= 1/],
      ['bad pacing range', (j) => (j.pacingTargets.storefrontMinutes = [45, 30]), /storefrontMinutes\[1\] must be >= 45/],
    ];

    it('non-object root', () => {
      expect(() => parseEconomy('nope')).toThrow(/\(root\) must be an object/);
    });

    it.each(cases)('%s', (_name, mutate, message) => {
      const j = fresh();
      mutate(j);
      expect(() => parseEconomy(j)).toThrow(EconomyConfigError);
      expect(() => parseEconomy(j)).toThrow(message);
    });
  });
});
