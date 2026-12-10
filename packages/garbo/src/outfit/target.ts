import { Outfit, OutfitSpec } from "grimoire-kolmafia";
import {
  $effect,
  $familiar,
  $item,
  $items,
  $location,
  $monster,
  Environment,
  getActiveEffects,
  Guzzlr,
  have,
} from "libram";
import { freeFightFamiliar } from "../familiar/freeFightFamiliar";
import { canOpenRedPresent, tuneSnapper } from "../familiar/lib";
import { meatFamiliar, underwaterMeatFamiliar } from "../familiar/meatFamiliar";
import { chooseBjorn } from "./bjorn";
import { bonusGear, toyCupidBow } from "./dropsgear";
import {
  applyCheeseBonus,
  bestBjornalike,
  BonusEquipMode,
  cleaverCheck,
  familiarSlotNeededForBreathing,
  modeValueOfMeat,
  useUPCsIfNeeded,
  validateGarbageFoldable,
  waterBreathingEquipment,
} from "./lib";
import { songboomMeat, targetingMeat } from "../lib";
import { globalOptions } from "../config";
import {
  booleanModifier,
  cliExecute,
  meatDrop,
  Monster,
  setLocation,
} from "kolmafia";
import { shouldRedigitize } from "../combat";
import { nextWeekReady } from "../resources/sealclub";
import { AdventureArgument, toAdventure } from "../garboWanderer";

export function meatTargetOutfit(
  spec: OutfitSpec,
  adventureArgument: AdventureArgument,
): Outfit {
  cleaverCheck();
  validateGarbageFoldable(spec);
  const outfit = Outfit.from(
    spec,
    new Error(`Failed to construct outfit from spec ${JSON.stringify(spec)}`),
  );

  const { location, target: parsedTarget } = toAdventure(
    adventureArgument ?? $location.none,
  );
  const target =
    parsedTarget instanceof Monster ? parsedTarget : globalOptions.target;
  const isCopyTarget = target === globalOptions.target;
  setLocation(location);
  if (location === $location`Crab Island`) {
    const meat = meatDrop($monster`giant giant crab`) + songboomMeat();
    outfit.modifier.push(`${meat / 100} Meat Drop`, "-tie");
  } else if (
    target === $monster`Knob Goblin Embezzler` &&
    have($effect`Lucky!`)
  ) {
    const meat = meatDrop($monster`Knob Goblin Embezzler`) + songboomMeat();
    outfit.modifier.push(`${meat / 100} Meat Drop`, "-tie");
  } else {
    if (targetingMeat()) {
      outfit.modifier.push(
        `${modeValueOfMeat(BonusEquipMode.MEAT_TARGET)} Meat Drop`,
        "-tie",
      );
    } else if (globalOptions.target.attributes.includes("FREE")) {
      outfit.modifier.push("-tie");
    }
    if (nextWeekReady()) {
      outfit.equip($item`legendary seal-clubbing club`);
    }

    if (
      !have($effect`Everything Looks Purple`) &&
      location?.environment !== Environment.Underwater &&
      !shouldRedigitize()
    ) {
      // Blowing the purple candle grants Everything Looks Purple
      if (outfit.equip($item`Roman Candelabra`)) {
        outfit.equip($item`black sunglasses`);
      }
    }
  }

  applyCheeseBonus(
    outfit,
    targetingMeat() ? BonusEquipMode.MEAT_TARGET : BonusEquipMode.FREE,
  );
  outfit.avoid.push($item`cheap sunglasses`); // Even if we're adventuring in Barf Mountain itself, these are bad
  const familiarNeedsToBreathe = familiarSlotNeededForBreathing(location);
  outfit.familiar ??= targetingMeat()
    ? familiarNeedsToBreathe
      ? underwaterMeatFamiliar()
      : meatFamiliar()
    : freeFightFamiliar(
        { location, target },
        {
          mode: isCopyTarget ? "target" : "free",
          equipmentForced:
            familiarNeedsToBreathe || !outfit.canEquip($item`toy Cupid bow`),
        },
      );

  if (isCopyTarget) outfit.afterDress(() => tuneSnapper("target"));

  // Opening a big red present grants Everything Looks Red
  if (outfit.familiar === $familiar`Crimbo Shrub` && canOpenRedPresent()) {
    outfit.equip($item`black sunglasses`);
  }

  const bjornChoice = chooseBjorn(
    targetingMeat() ? BonusEquipMode.MEAT_TARGET : BonusEquipMode.FREE,
    outfit.familiar,
  );

  const underwater = location?.environment === "underwater";
  if (underwater) {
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

  useUPCsIfNeeded(outfit);

  outfit.addBonuses(
    bonusGear(
      targetingMeat() ? BonusEquipMode.MEAT_TARGET : BonusEquipMode.FREE,
    ),
  );

  outfit.addBonuses(toyCupidBow(outfit, adventureArgument));

  const bjornalike = bestBjornalike(outfit);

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

  if (bjornalike) {
    outfit.setBonus(bjornalike, bjornChoice.value);
    outfit.equip(bjornalike);
    const other = $items`Buddy Bjorn, Crown of Thrones`.filter(
      (i) => i !== bjornalike,
    )[0];
    outfit.avoid.push(other);
    switch (bjornalike) {
      case $item`Buddy Bjorn`:
        outfit.bjornify(bjornChoice.familiar);
        break;
      case $item`Crown of Thrones`:
        outfit.enthrone(bjornChoice.familiar);
        break;
    }
  }

  outfit.setModes({
    snowsuit: "nose",
    parka: "kachungasaur",
    edpiece: "fish",
  });

  return outfit;
}
