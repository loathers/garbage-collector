import { stash } from "../stash";
import { Outfit, OutfitSpec } from "grimoire-kolmafia";
import {
  availableAmount,
  canAdventure,
  canEquip,
  cliExecute,
  equippedItem,
  Familiar,
  Item,
  Location,
  mallPrice,
  myClass,
  numericModifier,
  setLocation,
  Slot,
  toInt,
  toSlot,
  visitUrl,
} from "kolmafia";
import {
  $class,
  $familiar,
  $item,
  $items,
  $location,
  $slot,
  $slots,
  ActionSource,
  Delayed,
  findLeprechaunMultiplier,
  get,
  getFoldGroup,
  have,
  Requirement,
  undelay,
} from "libram";
import { underwater } from "garbo-lib";
import { acquire } from "../acquire";
import { globalOptions } from "../config";
import { familiarCanBreathe } from "../familiar/familiarHelpers";
import { meatFamiliar } from "../familiar/meatFamiliar";
import {
  CombatOutcome,
  CombatOutcomes,
  combatOutcomeWeight,
  sober,
  targetMeat,
} from "../lib";
import {
  estimatedGarboTurns,
  highMeatMonsterCount,
  wanderingCopytargetsRemaining,
} from "../turns";
import { FarmingStrategy } from "../farmingStrategy";
import type { OutfitValues } from "./valuation";

export enum BonusEquipMode {
  FREE,
  MEAT_TARGET,
  DMT,
  BARF,
}

export const FREE_MODES: readonly BonusEquipMode[] = [
  BonusEquipMode.FREE,
  BonusEquipMode.DMT,
];

export const LIMITED_DROP_MODES: readonly BonusEquipMode[] = [
  BonusEquipMode.FREE,
  BonusEquipMode.BARF,
];

type BonusGearOptions = {
  outcomes?: readonly CombatOutcome[];
  circumstantial?: boolean;
  requireOwned?: boolean;
  modes?: readonly BonusEquipMode[];
  available?: Delayed<boolean, [mode: BonusEquipMode]>;
  value: Delayed<number | null, [mode: BonusEquipMode]>;
};

export class BonusGear {
  readonly circumstantial: boolean;

  constructor(
    readonly item: Item,
    private readonly options: BonusGearOptions,
  ) {
    this.circumstantial = options.circumstantial ?? false;
  }

  value(mode: BonusEquipMode, outcomes: CombatOutcomes = "win"): number | null {
    if (this.options.modes && !this.options.modes.includes(mode)) {
      return null;
    }
    if (
      (this.options.requireOwned !== false && !have(this.item)) ||
      !undelay(this.options.available ?? true, mode)
    ) {
      return null;
    }

    // State and price reads must wait until valuation, after startup setup.
    const value = undelay(this.options.value, mode);
    // Weight after valuation so cached base values stay independent of the outcome mix.
    return value === null
      ? null
      : value * combatOutcomeWeight(outcomes, this.options.outcomes ?? ["win"]);
  }
}

export type BonusGearSelection = {
  simulate?: boolean;
  slot?: Slot;
  outcomes?: CombatOutcomes;
};

export function bonusGearValues(
  gear: readonly BonusGear[],
  mode: BonusEquipMode,
  options: BonusGearSelection = {},
): Map<Item, number> {
  return new Map(
    gear
      .filter(
        (bonusGear) =>
          (!options.simulate || !bonusGear.circumstantial) &&
          (!options.slot || toSlot(bonusGear.item) === options.slot),
      )
      .flatMap((bonusGear) => {
        const value = bonusGear.value(mode, options.outcomes);
        // An explicit zero or negative bonus still matters to the outfit.
        return value === null ? [] : [[bonusGear.item, value] as const];
      }),
  );
}

export function modeValueOfMeat(mode: BonusEquipMode): number {
  if (FREE_MODES.includes(mode)) return 0;
  if (mode === BonusEquipMode.BARF) return FarmingStrategy.meatDropValue();
  if (mode === BonusEquipMode.MEAT_TARGET) return targetMeat() / 100;
  return 0;
}

export function modeValueOfItem(mode: BonusEquipMode): number {
  return mode === BonusEquipMode.BARF ? FarmingStrategy.itemDropValue() : 0;
}

export function createOutfit(spec: OutfitSpec, location: Location): Outfit {
  cleaverCheck();
  validateGarbageFoldable(spec);
  setLocation(location);
  return Outfit.from(
    spec,
    new Error(`Failed to construct outfit from spec ${JSON.stringify(spec)}!`),
  );
}

export function applyDropValues(
  outfit: Outfit,
  values: OutfitValues,
  {
    winWeight = 1,
    maximumItemDrop,
  }: { winWeight?: number; maximumItemDrop?: number } = {},
): void {
  // Libram sorts objectives, so avoid competing with explicit task weights.
  if (!outfit.modifier.some((modifier) => /\bmeat drop\b/i.test(modifier))) {
    outfit.modifier.push(`${values.meatDrop * winWeight} Meat Drop`);
  }
  if (!outfit.modifier.some((modifier) => /\bitem drop\b/i.test(modifier))) {
    const cap = maximumItemDrop === undefined ? "" : ` ${maximumItemDrop} Max`;
    outfit.modifier.push(`${values.itemDrop * winWeight} Item Drop${cap}`);
  }
  outfit.modifier.push("-tie");
}

export function bestBjornalike(outfit: Outfit): Item | null {
  const bjornalikes = $items`Buddy Bjorn, Crown of Thrones`.filter((item) =>
    outfit.canEquip(item),
  );
  if (bjornalikes.length === 0) return null;
  if (bjornalikes.length === 1) return bjornalikes[0];

  if (outfit.bonuses.has($item`bat wings`)) return $item`Crown of Thrones`;

  const hasStrongLep = findLeprechaunMultiplier(meatFamiliar()) >= 2;
  const goodRobortHats = $items`crumpled felt fedora`;
  if (myClass() === $class`Turtle Tamer`) {
    goodRobortHats.push($item`warbear foil hat`);
  }
  if (numericModifier($item`shining star cap`, "Familiar Weight") === 10) {
    goodRobortHats.push($item`shining star cap`);
  }

  if (
    have($item`carpe`) &&
    (!hasStrongLep || !goodRobortHats.some((hat) => have(hat) && canEquip(hat)))
  ) {
    return $item`Crown of Thrones`;
  }
  return $item`Buddy Bjorn`;
}

export function cleaverCheck(): void {
  if (availableAmount($item`June cleaver`) > 1) cliExecute("refresh inventory");
}

function useUPCs(): void {
  const UPC = $item`scratch 'n' sniff UPC sticker`;
  if (
    $items`scratch 'n' sniff sword, scratch 'n' sniff crossbow`.every(
      (i) => !have(i),
    )
  ) {
    visitUrl(`bedazzle.php?action=juststick&sticker=${toInt(UPC)}&pwd`);
  }
  for (let slotNumber = 1; slotNumber <= 3; slotNumber++) {
    const slot = toSlot(`sticker${slotNumber}`);
    const sticker = equippedItem(slot);
    if (sticker === UPC) continue;
    visitUrl("bedazzle.php");
    if (sticker !== $item.none) {
      visitUrl(`bedazzle.php?action=peel&pwd&slot=${slotNumber}`);
    }
    visitUrl(
      `bedazzle.php?action=stick&pwd&slot=${slotNumber}&sticker=${toInt(UPC)}`,
    );
  }
}

const stickerSlots = $slots`sticker1, sticker2, sticker3`;
const UPC = $item`scratch 'n' sniff UPC sticker`;
export function useUPCsIfNeeded({ familiar }: Outfit): void {
  const currentWeapon =
    25 * (familiar ? findLeprechaunMultiplier(familiar) : 0);
  const targets = globalOptions.ascend
    ? Math.min(20, highMeatMonsterCount() || wanderingCopytargetsRemaining())
    : 20;

  const addedValueOfFullSword =
    (targets * ((75 - currentWeapon) * targetMeat())) / 100;
  if (addedValueOfFullSword > 3 * mallPrice(UPC)) {
    const needed =
      3 -
      stickerSlots.filter((sticker) => equippedItem(sticker) === UPC).length;
    if (needed) acquire(needed, UPC, addedValueOfFullSword / 3, false);
    useUPCs();
  }
}

export const waterBreathingEquipment = $items`The Crown of Ed the Undying, aerated diving helmet, crappy Mer-kin mask, Mer-kin gladiator mask, Mer-kin scholar mask, old SCUBA tank`;
export const familiarWaterBreathingEquipment = $items`das boot, little bitty bathysphere`;

export function familiarSlotNeededForBreathing(
  location: Location,
  familiar?: Familiar,
): boolean {
  return underwater(location) && !familiarCanBreathe(familiar);
}

export function toSpec(source?: ActionSource | Requirement): OutfitSpec {
  if (!source) return {};
  if (source instanceof Requirement) {
    const result: OutfitSpec = {};
    if (source.maximizeParameters.length) {
      result.modifier = source.maximizeParameters;
    }
    if (source.maximizeOptions.forceEquip?.length) {
      result.equip = source.maximizeOptions.forceEquip;
    }
    if (source.maximizeOptions.preventEquip) {
      result.avoid = source.maximizeOptions.preventEquip;
    }

    return result;
  } else {
    const req = source.constraints.equipmentRequirements?.();
    const spec: OutfitSpec = req ? toSpec(req) : {};
    const familiar = source.constraints.familiar?.();
    if (familiar) spec.familiar = familiar;
    return spec;
  }
}

let cachedUsingPurse: boolean | null = null;
export function usingPurse(): boolean {
  if (cachedUsingPurse === null) {
    cachedUsingPurse =
      sober() &&
      !have($item`KoL Con 13 snowglobe`) &&
      !have($item`can of mixed everything`) &&
      (!have($item`latte lovers member's mug`) ||
        (!have($familiar`Robortender`) && !have($familiar`Hobo Monkey`)) ||
        !canAdventure($location`The Black Forest`));
  }
  return cachedUsingPurse;
}

export function validateGarbageFoldable(spec: OutfitSpec): void {
  const garbageItems = getFoldGroup($item`January's Garbage Tote`);
  for (const garbageItem of garbageItems) {
    if (
      Object.values(spec).some(
        (specEntry) =>
          specEntry === garbageItem ||
          (Array.isArray(specEntry) && specEntry.includes(garbageItem)),
      )
    ) {
      if (!have(garbageItem)) cliExecute(`fold ${garbageItem}`);
      break;
    }
  }
}

let bestPantsAdventures: number;
const getBestPantsAdventures = () =>
  (bestPantsAdventures ??= Math.max(
    0,
    ...Item.all()
      .filter(
        (item) =>
          toSlot(item) === $slot`pants` &&
          have(item) &&
          numericModifier(item, "Adventures") > 0,
      )
      .map((pants) => numericModifier(pants, "Adventures")),
  ));

function cheeseBonus(mode: BonusEquipMode) {
  if (globalOptions.ascend) return 0;
  if (mode === BonusEquipMode.MEAT_TARGET) return 0;
  if (get("_stinkyCheeseCount") >= 100) return 0;
  if (stash.amountOwned($item`stinky cheese diaper`) === 0) {
    return 0;
  }
  if (estimatedGarboTurns() < 100 - get("_stinkyCheeseCount")) return 0;
  return get("valueOfAdventure") * (10 - getBestPantsAdventures()) * (1 / 100);
}

export function applyCheeseBonus(outfit: Outfit, mode: BonusEquipMode) {
  const bonus = cheeseBonus(mode);
  if (bonus > 0) outfit.modifier.push(`${bonus.toFixed(2)} stinky cheese`);
}
