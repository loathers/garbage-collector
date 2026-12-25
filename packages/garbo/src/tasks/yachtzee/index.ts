import { cliExecute, setLocation, use, useSkill } from "kolmafia";
import {
  $effect,
  $item,
  $items,
  $location,
  $skill,
  AprilingBandHelmet,
  CinchoDeMayo,
  get,
  have,
} from "libram";
import { bestFamUnderwaterGear, bestYachtzeeFamiliar } from "./familiar";
import { getBestWaterBreathingEquipment } from "./lib";
import { Macro } from "../../combat";
import { AlternateTask } from "../engine";
import { sober, willDrunkAdventure } from "../../lib";
import { Outfit, Quest } from "grimoire-kolmafia";
import {
  maximumYachtzees,
  shouldClara,
  willYachtzee,
} from "../../resources/yachtzee";
import { GarboStrategy } from "../../combatStrategy";
import { FarmingContext } from "../context";
import { FarmingStrategy } from "../../farmingStrategy";
import { barfOutfit } from "../../outfit/barf";
import { farmPrepare } from "../farm/farmTurn";

export const yachtzeeQuest: Quest<AlternateTask<FarmingContext>>[] = [
  {
    name: "Yachtzee",
    completed: () => !willYachtzee() && !get("noncombatForcerActive"),
    tasks: [
      {
        name: "Yachtzee",
        completed: () => !get("noncombatForcerActive"),
        ready: () => have($effect`Fishy`),
        choices: { 918: 2 },
        adventure: $location`The Sunken Party Yacht`,
        outfit: () => {
          setLocation($location`The Sunken Party Yacht`);
          const outfit = new Outfit();
          const overdrunk = !sober();
          const yachtzeeFamiliar = bestYachtzeeFamiliar();
          outfit.modifierMap["Meat Drop"] = 20;
          outfit.modifier.push("-tie");
          if (
            !(
              yachtzeeFamiliar.underwater ||
              have($effect`Driving Waterproofly`) ||
              have($effect`Wet Willied`)
            )
          ) {
            outfit.modifierMap["Underwater Familiar"] = true;
          }
          outfit.equip(getBestWaterBreathingEquipment(maximumYachtzees()).item);
          outfit.equip(bestFamUnderwaterGear(yachtzeeFamiliar));
          if (overdrunk) outfit.equip($item`Drunkula's wineglass`);
          outfit.avoid.push(
            ...$items`anemoney clip, cursed magnifying glass, Kramco Sausage-o-Matic™, cheap sunglasses`,
          );
          if (outfit.haveEquipped($item`The Crown of Ed the Undying`)) {
            outfit.beforeDress(() => cliExecute("edpiece fish"));
            outfit.setModes({ edpiece: "fish" });
          }
          outfit.familiar = yachtzeeFamiliar;
          return outfit;
        },
        combat: new GarboStrategy(() =>
          Macro.abortWithMsg(
            "Unexpected combat while attempting yachtzee adventure",
          ),
        ),
        turns: maximumYachtzees,
        spendsTurn: true,
      },
      {
        name: "Use Fishy Pipe for Yachtzee",
        completed: () => have($effect`Fishy`),
        ready: () => have($item`fishy pipe`) && !get("_fishyPipeUsed"),
        do: () => use($item`fishy pipe`),
        turns: 0,
        sobriety: () => (willDrunkAdventure() ? "drunk" : "sober"),
        spendsTurn: false,
      },
      {
        name: "Use Skatepark for Yachtzee",
        completed: () => have($effect`Fishy`),
        ready: () => get("skateParkStatus") === "ice" && !get("_skateBuff1"),
        do: () => cliExecute("skate lutz"),
        turns: 0,
        sobriety: () => (willDrunkAdventure() ? "drunk" : "sober"),
        spendsTurn: false,
      },
      {
        name: "Parka Spikes NC Forcer",
        adventure: () => FarmingStrategy.location,
        completed: () => get("noncombatForcerActive"),
        ready: () =>
          have($item`Jurassic Parka`) && get("_spikolodonSpikeUses") < 5,
        outfit: (context) => {
          const baseOutfit = Outfit.from(
            FarmingStrategy.outfit(context),
            new Error("Failed to construct outfit"),
          );
          if (!baseOutfit.equip($items`Jurassic Parka`)) {
            throw "Failed to complete outfit";
          }
          baseOutfit.setModes({ parka: "spikolodon" });
          return barfOutfit(context.adventure, baseOutfit.spec());
        },
        do: () => FarmingStrategy.location,
        combat: new GarboStrategy((context) =>
          Macro.skill($skill`Launch spikolodon spikes`).step(
            FarmingStrategy.combat(context),
          ),
        ),
        prepare: farmPrepare,
        post: () => FarmingStrategy.post?.(),
        turns: () => 2 * Math.max(0, 5 - get("_spikolodonSpikeUses")), // Need one turn to cast the NC, and one to do the yachtzee
        sobriety: "sober",
        spendsTurn: true,
      },
      {
        name: "McHugeLarge Avalanche NC Forcer",
        adventure: () => FarmingStrategy.location,
        completed: () => get("noncombatForcerActive"),
        ready: () =>
          have($item`McHugeLarge left ski`) &&
          get("_mcHugeLargeAvalancheUses") < 3,
        outfit: (context) => {
          const baseOutfit = Outfit.from(
            FarmingStrategy.outfit(context),
            new Error("Failed to construct outfit"),
          );
          if (!baseOutfit.equip($items`McHugeLarge left ski`)) {
            throw "Failed to complete outfit";
          }
          return barfOutfit(context.adventure, baseOutfit.spec());
        },
        do: () => FarmingStrategy.location,
        combat: new GarboStrategy((context) =>
          Macro.skill($skill`McHugeLarge Avalanche`).step(
            FarmingStrategy.combat(context),
          ),
        ),
        prepare: farmPrepare,
        post: () => FarmingStrategy.post?.(),
        turns: () => 2 * Math.max(0, 3 - get("_mcHugeLargeAvalancheUses")), // Need one turn to cast the NC, and one to do the yachtzee
        sobriety: "sober",
        spendsTurn: true,
      },
      {
        name: "Apriling Band Tuba Yachtzee NC Force",
        completed: () => get("noncombatForcerActive"),
        ready: () =>
          have($item`Apriling band tuba`) &&
          $item`Apriling band tuba`.dailyusesleft > 0 &&
          have($effect`Fishy`),
        do: () => AprilingBandHelmet.play($item`Apriling band tuba`),
        turns: 0,
        sobriety: () => (willDrunkAdventure() ? "drunk" : "sober"),
        spendsTurn: false,
      },
      {
        name: "Clara Yachtzee NC Force",
        completed: () => get("noncombatForcerActive"),
        ready: () => shouldClara("yachtzee") && have($effect`Fishy`),
        do: () => {
          use($item`Clara's bell`);
        },
        turns: 0,
        sobriety: () => (willDrunkAdventure() ? "drunk" : "sober"),
        spendsTurn: false,
      },
      {
        name: "Cincho Yachtzee NC Force",
        completed: () => get("noncombatForcerActive"),
        ready: () => CinchoDeMayo.currentCinch() >= 60 && have($effect`Fishy`),
        do: () => useSkill(1, $skill`Cincho: Fiesta Exit`),
        turns: 0,
        sobriety: () => (willDrunkAdventure() ? "drunk" : "sober"),
        spendsTurn: false,
      },
    ],
  },
];
