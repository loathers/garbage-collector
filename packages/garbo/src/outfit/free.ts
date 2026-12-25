import { Outfit, OutfitSpec } from "grimoire-kolmafia";
import { Familiar, Location } from "kolmafia";
import {
  $effect,
  $familiar,
  $item,
  $items,
  $location,
  $monster,
  Delayed,
  get,
  Guzzlr,
  have,
  MonodentOfTheSea,
  SourceTerminal,
  undelay,
} from "libram";
import { underwater } from "garbo-lib";

import {
  FamiliarMenuOptions,
  freeFightFamiliar,
} from "../familiar/freeFightFamiliar";
import {
  CombatOutcomes,
  combatOutcomeWeight,
  MEAT_TARGET_MULTIPLIER,
} from "../lib";
import { AdventureArgument, toAdventure, wanderer } from "../garboWanderer";
import { effectValue } from "../potions";

import { applyBjorn, chooseBjorn } from "./bjorn";
import { bonusGear, toyCupidBow } from "./dropsgear";
import {
  applyCheeseBonus,
  applyDropValues,
  BonusGear,
  createOutfit,
} from "./lib";
import { adventureValues } from "./valuation";
import { mimicExperienceNeeded } from "../resources/chestMimic";
import { stillsuitBonus } from "../resources/stillsuit";
import { globalOptions } from "../config";
import { equipRedPresentSunglasses } from "../familiar/lib";
import { experienceChargingValue } from "../familiar/experienceFamiliars";
import { shouldAvoidTemporaryCupidBowSwap } from "../familiar/toyCupidBowValue";

const famExpValue = new Map<Familiar, Delayed<number>>([
  [
    $familiar`Chest Mimic`,
    () =>
      $familiar`Chest Mimic`.experience < mimicExperienceNeeded(true)
        ? (MEAT_TARGET_MULTIPLIER() * get("valueOfAdventure")) / 50
        : 0,
  ],
  [
    $familiar`Pocket Professor`,
    () =>
      $familiar`Pocket Professor`.experience < 400 &&
      (!get("_thesisDelivered") || !globalOptions.ascend)
        ? (11 * get("valueOfAdventure")) / 200
        : 0,
  ],
  [
    $familiar`Grey Goose`,
    () =>
      $familiar`Grey Goose`.experience < 400 &&
      (!get("_meatifyMatterUsed") || !globalOptions.ascend)
        ? experienceChargingValue($familiar`Grey Goose`, "free")
        : 0,
  ],
]);

export type FreeFightOutfitMenuOptions = {
  duplicate?: boolean;
  outcomes?: CombatOutcomes;
  countsAsTurnForGear?: boolean;
  extraBonusGear?: readonly BonusGear[];
  familiarOptions?: Omit<FamiliarMenuOptions, "outcomes">;
  // Remaining fights in a stint that requires a familiar from the spec or wanderer plan.
  combatCount?: number;
  // The fight grants an Everything Looks effect, so wear gear that shortens it if a slot is free.
  everythingLooks?: boolean;
};
export function freeFightOutfit(
  adventureArgument: AdventureArgument,
  spec: OutfitSpec = {},
  options: FreeFightOutfitMenuOptions = {},
): Outfit {
  const adventure = toAdventure(adventureArgument);
  const { location, target, wanderTarget } = adventure;

  const computedSpec = computeOutfitSpec(location, spec);
  if (wanderTarget && wanderTarget.familiar !== $familiar.none) {
    computedSpec.familiar = wanderTarget.familiar;
  }

  const outfit = createOutfit(location, computedSpec);
  const avoidTrackedDrops = location === $location`The Deep Machine Tunnels`;
  const values = {
    ...adventureValues(target, { freeFight: true }),
    countsAsTurnForGear: options.countsAsTurnForGear ?? false,
    avoidTrackedDrops,
  };

  if (wanderTarget) {
    if (wanderTarget.peridotMonster !== $monster.none) {
      outfit.equip($item`Peridot of Peril`);
    }
    if (wanderTarget.useRefractedGaze) {
      outfit.equip($item`blood cubic zirconia`);
    }
    if (wanderTarget.useFeesh) outfit.equip($item`Monodent of the Sea`);
  }

  if (options.everythingLooks) outfit.equip($item`black sunglasses`);

  if (underwater(location)) outfit.modifier.push("+sea");
  if (
    MonodentOfTheSea.waveZone()?.id === location.id &&
    !have($effect`Fishy`)
  ) {
    outfit.equip($item`Monodent of the Sea`);
  }

  const requiredFamiliar = outfit.familiar;
  const outcomes =
    options.outcomes ??
    (options.familiarOptions?.mode === "run" ? "run" : "win");
  const winWeight = combatOutcomeWeight(outcomes, ["win"]);
  applyDropValues(outfit, values, { winWeight });
  outfit.familiar ??= freeFightFamiliar(
    adventure,
    computeFamiliarMenuOptions(
      { ...options.familiarOptions, outcomes },
      options.duplicate ?? false,
      outfit,
    ),
  );

  equipRedPresentSunglasses(outfit);

  if (outfit.familiar !== $familiar`Patriotic Eagle`) {
    const familiarExpValue =
      (undelay(famExpValue.get(outfit.familiar)) ?? 0) * winWeight;

    if (familiarExpValue) {
      outfit.modifierMap["Familiar Experience"] ??= familiarExpValue;
    } else {
      outfit.modifierMap["Familiar Weight"] ??= 1;
    }
  }

  const bjornChoice = chooseBjorn(outfit.familiar, values, { outcomes });

  const cloake = $item`vampyric cloake`;
  if (get("_vampyreCloakeFormUses") < 10 && outfit.canEquip(cloake)) {
    outfit.setBonus(cloake, effectValue($effect`Wolfish Form`, 1));
  }

  outfit.addBonuses(
    bonusGear(values, { outcomes, extraBonusGear: options.extraBonusGear }),
  );
  applyCheeseBonus(outfit, values);

  outfit.setBonus($item`tiny stillsuit`, stillsuitBonus());

  if (!avoidTrackedDrops) {
    if (
      requiredFamiliar &&
      options.combatCount !== undefined &&
      !outfit.haveEquipped($item`toy Cupid bow`) &&
      shouldAvoidTemporaryCupidBowSwap(requiredFamiliar, options.combatCount)
    ) {
      outfit.avoid.push($item`toy Cupid bow`);
    } else {
      outfit.addBonuses(toyCupidBow(outfit, adventure));
    }
  }

  if (
    location === Guzzlr.getLocation() &&
    Guzzlr.turnsLeftOnQuest(false) === 1 &&
    Guzzlr.haveBooze()
  ) {
    outfit.addBonus(
      $item`Guzzlr pants`,
      (Guzzlr.expectedReward(true) - Guzzlr.expectedReward(false)) * winWeight,
    );
  }

  const bjornalike = $items`Crown of Thrones, Buddy Bjorn`.find((item) =>
    outfit.canEquip(item),
  );
  applyBjorn(outfit, bjornChoice, { bjornalike: bjornalike ?? null });
  outfit.setModes({
    snowsuit: "nose",
    parka: "dilophosaur",
  });

  return outfit;
}

function computeOutfitSpec(
  location: Location,
  spec: OutfitSpec = {},
): OutfitSpec {
  return {
    ...spec,
    equip: [...(spec.equip ?? []), ...wanderer().getEquipment(location)],
  };
}

function computeFamiliarMenuOptions(
  options: FamiliarMenuOptions = {},
  duplicate: boolean,
  outfit: Outfit,
): FamiliarMenuOptions {
  return {
    ...options,
    allowAttackFamiliars:
      options.allowAttackFamiliars ??
      !(
        duplicate &&
        SourceTerminal.have() &&
        SourceTerminal.duplicateUsesRemaining() > 0
      ),
    equipmentForced:
      options.equipmentForced || !outfit.canEquip($item`toy Cupid bow`),
  };
}
