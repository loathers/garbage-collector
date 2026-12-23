import { Outfit, OutfitSpec } from "grimoire-kolmafia";
import {
  $effect,
  $familiar,
  $item,
  $location,
  $monster,
  getActiveEffects,
  Guzzlr,
  have,
} from "libram";
import { underwater } from "garbo-lib";
import { freeFightFamiliar } from "../familiar/freeFightFamiliar";
import { equipRedPresentSunglasses, tuneSnapper } from "../familiar/lib";
import { meatFamiliar, underwaterMeatFamiliar } from "../familiar/meatFamiliar";
import { applyBjorn, chooseBjorn } from "./bjorn";
import { bonusGear, bonusGearSets, toyCupidBow } from "./dropsgear";
import {
  applyCheeseBonus,
  applyDropValues,
  createOutfit,
  familiarSlotNeededForBreathing,
  useUPCsIfNeeded,
  waterBreathingEquipment,
} from "./lib";
import { adventureValues } from "./valuation";
import { globalOptions } from "../config";
import { booleanModifier, cliExecute } from "kolmafia";
import { shouldRedigitize } from "../combat";
import { nextWeekReady } from "../resources/sealclub";
import { AdventureArgument, toAdventure } from "../garboWanderer";

export function meatTargetOutfit(
  adventureArgument: AdventureArgument,
  spec: OutfitSpec = {},
): Outfit {
  const adventure = toAdventure(adventureArgument);
  const { location, target } = adventure;
  const outfit = createOutfit(location, spec);
  const baseValues = adventureValues(target);
  const { monsters, meatDropValue } = baseValues;
  const isCopyTarget = (monsters.get(globalOptions.target) ?? 0) > 0;
  const meatTarget = meatDropValue * 100 > 250;
  const values = { ...baseValues, valueAtEndOfDay: meatTarget };
  applyDropValues(outfit, values);

  if (
    location !== $location`Crab Island` &&
    !(target === $monster`Knob Goblin Embezzler` && have($effect`Lucky!`))
  ) {
    if (nextWeekReady()) {
      outfit.equip($item`legendary seal-clubbing club`);
    }

    if (
      !have($effect`Everything Looks Purple`) &&
      !underwater(location) &&
      !shouldRedigitize()
    ) {
      // Blowing the purple candle grants Everything Looks Purple
      if (outfit.equip($item`Roman Candelabra`)) {
        outfit.equip($item`black sunglasses`);
      }
    }
  }

  applyCheeseBonus(outfit, values);
  outfit.avoid.push($item`cheap sunglasses`); // Even if we're adventuring in Barf Mountain itself, these are bad
  const familiarNeedsToBreathe = familiarSlotNeededForBreathing(location);
  outfit.familiar ??= meatTarget
    ? familiarNeedsToBreathe
      ? underwaterMeatFamiliar()
      : meatFamiliar()
    : freeFightFamiliar(adventure, {
        mode: isCopyTarget ? "target" : "free",
        equipmentForced:
          familiarNeedsToBreathe || !outfit.canEquip($item`toy Cupid bow`),
      });

  if (isCopyTarget) outfit.afterDress(() => tuneSnapper("target"));

  equipRedPresentSunglasses(outfit);

  const bjornChoice = chooseBjorn(outfit.familiar, values);

  if (underwater(location)) {
    // The bjornalike is force-equipped below, so claim the hat or back slot for breathing gear first
    if (
      !getActiveEffects().some((e) =>
        booleanModifier(e, "Adventure Underwater"),
      )
    ) {
      outfit.equipFirst(waterBreathingEquipment);
      if (outfit.haveEquipped($item`The Crown of Ed the Undying`)) {
        outfit.beforeDress(() => cliExecute("edpiece fish"));
        outfit.setModes({ edpiece: "fish" });
      }
    }
    outfit.modifier.push("sea");
  }

  if (
    outfit.familiar === $familiar`Jill-of-All-Trades` &&
    !familiarSlotNeededForBreathing(location, outfit.familiar)
  ) {
    outfit.equip($item`LED candle`);
    outfit.setModes({ jillcandle: "ultraviolet" });
  }

  useUPCsIfNeeded(outfit, values);

  outfit.addBonuses(
    bonusGear(values, {
      extraBonusGear: meatTarget ? bonusGearSets.meatTarget : [],
    }),
  );

  outfit.addBonuses(toyCupidBow(outfit, adventure));

  if (
    location === Guzzlr.getLocation() &&
    Guzzlr.turnsLeftOnQuest(false) === 1 &&
    Guzzlr.haveBooze()
  ) {
    outfit.addBonus(
      $item`Guzzlr pants`,
      Guzzlr.expectedReward(true) - Guzzlr.expectedReward(false),
    );
  }

  applyBjorn(outfit, bjornChoice, { forceEquip: true });

  outfit.setModes({
    snowsuit: "nose",
    parka: "kachungasaur",
    edpiece: "fish",
  });

  return outfit;
}
