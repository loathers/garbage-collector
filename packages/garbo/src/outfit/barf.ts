import { Outfit, OutfitSpec } from "grimoire-kolmafia";
import { underwater } from "garbo-lib";
import {
  cliExecute,
  Familiar,
  Item,
  myClass,
  myFury,
  retrieveItem,
  toSlot,
  totalTurnsPlayed,
} from "kolmafia";
import {
  $class,
  $item,
  $items,
  $skill,
  $slot,
  Delayed,
  get,
  getKramcoWandererChance,
  have,
  undelay,
} from "libram";
import { barfFamiliar } from "../familiar/barfFamiliar";
import { sober } from "../lib";
import { applyBjorn, chooseBjorn } from "./bjorn";
import { bonusGear, toyCupidBow } from "./dropsgear";
import {
  applyCheeseBonus,
  BonusEquipMode,
  createOutfit,
  modeValueOfItem,
  modeValueOfMeat,
} from "./lib";
import { trackMarginalTurnExtraValue } from "../session";
import { AdventureArgument, toAdventure } from "../garboWanderer";
import { specialFamiliarOutfits } from "../familiar/specialFamiliarOutfits";
import { equipRedPresentSunglasses } from "../familiar/lib";
import { stillsuitBonus } from "../resources/stillsuit";

function chooseGun() {
  if (have($item`love`)) {
    return $item`love`;
  }
  if (!have($item`ice nine`)) {
    cliExecute("refresh inventory");
    retrieveItem($item`ice nine`);
  }

  return have($item`ice nine`) ? $item`ice nine` : null;
}

function gunSpec(outfit: Outfit) {
  if (!outfit.canEquip($item`unwrapped knock-off retro superhero cape`)) {
    return { available: false, items: [] };
  }

  const gun = chooseGun();
  if (!gun) return { available: false, items: [] };

  return {
    available: true,
    items: {
      back: $item`unwrapped knock-off retro superhero cape`,
      weapon: gun,
      equip: $items`mafia pointer finger ring`,
      modes: {
        retrocape: ["robot", "kill"],
      },
    } as OutfitSpec,
  };
}

const POINTER_RING_SPECS: (
  outfit: Outfit,
) => Delayed<{ available: boolean; items: Item[] | OutfitSpec }>[] = (
  outfit: Outfit,
) => [
  {
    available: have($skill`Furious Wallop`) && myFury() > 0,
    items: $items`mafia pointer finger ring`,
  },
  {
    available: have($skill`Head in the Game`),
    items: $items`mafia pointer finger ring`,
  },
  {
    available: myClass() === $class`Turtle Tamer`,
    items: $items`Operation Patriot Shield, mafia pointer finger ring`,
  },
  {
    available: true,
    items: $items`haiku katana, mafia pointer finger ring`,
  },
  () => gunSpec(outfit),
  {
    available: true,
    items: $items`Operation Patriot Shield, mafia pointer finger ring`,
  },
  {
    available: true,
    items: $items`left bear arm, right bear arm, mafia pointer finger ring`,
  },
];

export function computeBarfOutfit(
  spec: OutfitSpec & { familiar: Familiar },
  adventureArgument: AdventureArgument,
  simulate = false,
): Outfit {
  const adventure = toAdventure(adventureArgument);
  const outfit = createOutfit(spec, adventure.location);

  outfit.addBonuses(bonusGear(BonusEquipMode.BARF, { simulate }));
  applyCheeseBonus(outfit, BonusEquipMode.BARF);

  const specialFamiliar = specialFamiliarOutfits.get(spec.familiar);
  if (specialFamiliar?.equip) outfit.equip(specialFamiliar.equip);
  specialFamiliar?.configureOutfit?.(outfit);

  const bjornChoice = chooseBjorn(BonusEquipMode.BARF, spec.familiar, {
    simulate,
  });

  if (underwater(adventure.location)) {
    outfit.modifier.push(`+sea`);
  }
  outfit.modifier.push(
    `${modeValueOfMeat(BonusEquipMode.BARF)} Meat Drop`,
    "-tie",
  );

  const farmingItemDropValue = modeValueOfItem(BonusEquipMode.BARF);
  const { valuePerItemDrop, maximumItemDrop } =
    specialFamiliar?.itemDropObjective?.(farmingItemDropValue) ?? {
      valuePerItemDrop: farmingItemDropValue,
    };
  outfit.modifier.push(
    `${valuePerItemDrop} Item Drop${
      maximumItemDrop === undefined ? "" : ` ${maximumItemDrop} Max`
    }`,
  );

  if (!sober()) {
    if (!outfit.equip($item`Drunkula's wineglass`)) {
      throw new Error(
        "We're overdrunk but have found ourself unable to equip a wineglass!",
      );
    }
  } else {
    if (
      have($item`protonic accelerator pack`) &&
      get("questPAGhost") === "unstarted" &&
      get("nextParanormalActivity") <= totalTurnsPlayed()
    ) {
      outfit.equip($item`protonic accelerator pack`);
    }

    for (const spec of POINTER_RING_SPECS(outfit)) {
      const { available, items } = undelay(spec);
      if (available && outfit.tryEquip(items)) break;
    }
  }

  if (getKramcoWandererChance() > 0.05) {
    outfit.equip($item`Kramco Sausage-o-Matic™`);
  }

  equipRedPresentSunglasses(outfit);

  if (!simulate) {
    outfit.setBonus($item`tiny stillsuit`, stillsuitBonus());
    outfit.addBonuses(toyCupidBow(outfit, adventure));
  }

  applyBjorn(outfit, bjornChoice);

  outfit.setModes({
    snowsuit: "nose",
    parka: "kachungasaur",
  });

  return outfit;
}

export function barfOutfit(
  spec: OutfitSpec,
  adventure: AdventureArgument,
  simulate = false,
): Outfit {
  const { familiar, extraValue } = barfFamiliar(
    Boolean(
      spec.famequip ||
        spec.equip?.some((equipment) => toSlot(equipment) === $slot`familiar`),
    ),
  );
  try {
    return computeBarfOutfit({ familiar, ...spec }, adventure, simulate);
  } finally {
    trackMarginalTurnExtraValue(extraValue);
  }
}
