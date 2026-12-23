import { $item, $location, $monster, get, have } from "libram";
import {
  Item,
  mallPrice,
  myAdventures,
  myLocation,
  toMonster,
  totalTurnsPlayed,
} from "kolmafia";
import { $effect, CrepeParachute } from "libram";
import { Quest } from "grimoire-kolmafia";

import { GarboTask } from "../engine";
import {
  canContinue,
  shouldCheckParachute,
  updateParachuteFailure,
} from "./lib";
import {
  averageRedTaffyValue,
  FarmingStrategy,
  redTaffyWorth,
} from "../../farmingStrategy";
import { trackMarginalMpa } from "../../session";
import { meatMood } from "../../mood";
import { estimatedGarboTurns } from "../../turns";
import { barfOutfit } from "../../outfit/barf";
import { FarmingContext } from "../context";
import { acquire } from "../../acquire";
import { tuneSnapper } from "../../familiar/lib";

export const farmPrepare = (context: FarmingContext) => {
  tuneSnapper("barf");

  if (redTaffyWorth() && FarmingStrategy.isUnderwater()) {
    acquire(
      estimatedGarboTurns(),
      $item`pulled red taffy`,
      averageRedTaffyValue(),
      false, // It's fine to continue running if there aren't appropriately priced taffies
    );
  }

  if (
    FarmingStrategy.location === $location`The Coral Corral` &&
    get("seahorseName") === "" &&
    get("lassoTrainingCount") >= 20
  ) {
    acquire(3, $item`sea cowbell`, 5000, true); // Arbitrary max price
    acquire(1, $item`sea lasso`, 5000, true);
  }

  // Only re-run mood every so often
  if (!(totalTurnsPlayed() % 11)) {
    if (
      (FarmingStrategy.location === $location`Barf Mountain` &&
        !get("dinseyRollercoasterNext")) ||
      FarmingStrategy.location !== $location`Barf Mountain`
    ) {
      meatMood().execute(estimatedGarboTurns());
    }
  }

  if (context.banish?.retrieve && context.banish.source instanceof Item) {
    acquire(1, context.banish.source, mallPrice(context.banish.source) * 1.2); // Sanity check on price, 20%
  }
};

export function FarmTurnQuest(): Quest<
  GarboTask<FarmingContext>,
  FarmingContext
> {
  return {
    name: `${FarmingStrategy.location}`,
    tasks: [
      {
        name: "Parachute",
        adventure: () => ({
          target: FarmingStrategy.primaryMonster(),
          location: FarmingStrategy.location,
        }),
        ready: () =>
          CrepeParachute.have() &&
          shouldCheckParachute() &&
          myLocation() === FarmingStrategy.location &&
          FarmingStrategy.shouldOlfact,
        completed: () =>
          have($effect`Everything looks Beige`) || myAdventures() === 0,
        prepare: () => tuneSnapper("barf"),
        outfit: (context) =>
          barfOutfit(FarmingStrategy.outfit(context), context.adventure),
        do: () => CrepeParachute.fight(FarmingStrategy.primaryMonster()),
        combat: FarmingStrategy.strategy(),
        post: () => {
          FarmingStrategy.post?.();
          if (!have($effect`Everything looks Beige`)) updateParachuteFailure();
          trackMarginalMpa();
        },
        spendsTurn: true,
      },
      {
        name: "Farm",
        completed: () => myAdventures() === 0,
        prepare: farmPrepare,
        outfit: (context) =>
          barfOutfit(FarmingStrategy.outfit(context), context.adventure),
        adventure: FarmingStrategy.location,
        combat: FarmingStrategy.strategy(),
        post: () => {
          FarmingStrategy.post?.();
          trackMarginalMpa();

          if (toMonster(get("lastEncounter")) === $monster`tumbleweed`) {
            throw new Error(
              "You encountered a tumbleweed and should not have, resolve your banishes",
            );
          }

          if (
            FarmingStrategy.monstersToBanish().includes(
              toMonster(get("lastEncounter")),
            )
          ) {
            throw new Error(
              "You encountered a banishable monster and didn't banish it, sort your life out!",
            );
          }
        },
        spendsTurn: true,
      },
    ],
    completed: () => !canContinue(),
  };
}
