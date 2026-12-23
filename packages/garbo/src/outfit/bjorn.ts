import { Familiar, Item } from "kolmafia";
import { Outfit } from "grimoire-kolmafia";
import {
  $item,
  $items,
  CrownOfThrones,
  findFairyMultiplier,
  findLeprechaunMultiplier,
  sum,
  sumNumbers,
} from "libram";
import { garboAverageValue, garboValue } from "../garboValue";
import { bestBjornalike, BonusEquipMode, LIMITED_DROP_MODES } from "./lib";
import { CombatOutcomes, combatOutcomeWeight } from "../lib";
import type { OutfitValues } from "./valuation";

type BjornChoice = { familiar: Familiar; value: number };

function dropsValueFunction(drops: Item[] | Map<Item, number>): number {
  return Array.isArray(drops)
    ? garboAverageValue(...drops)
    : sum(
        [...drops.entries()],
        ([item, quantity]) => quantity * garboValue(item),
      ) / sumNumbers([...drops.values()]);
}

export function chooseBjorn(
  mode: BonusEquipMode,
  familiar: Familiar,
  { meatDropValue, itemDropValue }: OutfitValues,
  {
    simulate = false,
    outcomes = "win",
  }: {
    simulate?: boolean;
    outcomes?: CombatOutcomes;
  } = {},
): BjornChoice {
  const leprechaunMultiplier = findLeprechaunMultiplier(familiar);
  const fairyMultiplier = findFairyMultiplier(familiar);
  const ignoreLimitedDrops = simulate || !LIMITED_DROP_MODES.includes(mode);
  const [weightCoefficient, meatCoefficient, itemCoefficient] = [
    meatDropValue *
      (2 * leprechaunMultiplier + Math.sqrt(leprechaunMultiplier)) +
      itemDropValue * (fairyMultiplier + Math.sqrt(fairyMultiplier) / 2),
    meatDropValue,
    itemDropValue,
  ].map((value) => Math.round(value * 1000) / 1000);
  const modifierValueFunction = CrownOfThrones.createModifierValueFunction(
    ["Familiar Weight", "Meat Drop", "Item Drop"],
    {
      "Familiar Weight": (mod) => mod * weightCoefficient,
      "Meat Drop": (mod) => mod * meatCoefficient,
      "Item Drop": (mod) => mod * itemCoefficient,
    },
  );

  const key = [
    weightCoefficient,
    meatCoefficient,
    itemCoefficient,
    ignoreLimitedDrops,
  ].join(":");

  if (!CrownOfThrones.hasRiderMode(key)) {
    CrownOfThrones.createRiderMode(key, {
      ignoreLimitedDrops,
      modifierValueFunction,
      dropsValueFunction,
    });
  }

  const result = CrownOfThrones.pickRider(key, familiar);

  if (!result) {
    throw new Error(`Unable to choose rider for key ${key}`);
  }

  return {
    familiar: result.familiar,
    value:
      combatOutcomeWeight(outcomes, ["win"]) *
      CrownOfThrones.valueRider(
        result,
        modifierValueFunction,
        dropsValueFunction,
        ignoreLimitedDrops,
      ),
  };
}

export function applyBjorn(
  outfit: Outfit,
  choice: BjornChoice,
  {
    bjornalike = bestBjornalike(outfit),
    forceEquip = false,
  }: { bjornalike?: Item | null; forceEquip?: boolean } = {},
): void {
  if (!bjornalike) return;
  outfit.setBonus(bjornalike, choice.value);
  if (forceEquip) outfit.equip(bjornalike);
  outfit.avoid.push(
    ...$items`Buddy Bjorn, Crown of Thrones`.filter(
      (item) => item !== bjornalike,
    ),
  );
  if (bjornalike === $item`Buddy Bjorn`) outfit.bjornify(choice.familiar);
  else outfit.enthrone(choice.familiar);
}
