import { itemDropsArray, Location, meatDrop, Monster } from "kolmafia";
import { clamp, sum } from "libram";
import {
  availableMonsters,
  canAdventureOrUnlock,
  canWander,
  DraggableFight,
  WandererFactoryOptions,
  WandererTarget,
} from "./lib";

function itemDropValue(
  monster: Monster,
  forceItemDrops: boolean,
  options: WandererFactoryOptions,
): number {
  const items = itemDropsArray(monster).filter((drop) =>
    ["", "n"].includes(drop.type),
  );
  return sum(items, (drop) => {
    const rate = drop.type === "" && forceItemDrops ? 100 : drop.rate;
    return (rate / 100) * options.itemValue(drop.drop);
  });
}

// Monster item drop values
export function itemDropFactory(
  type: DraggableFight,
  locationSkiplist: Location[],
  options: WandererFactoryOptions,
): WandererTarget[] {
  if (["yellow ray", "freefight", "conditional freefight"].includes(type)) {
    const validLocations = Location.all().filter(
      (location) =>
        canWander(location, "yellow ray", options.underwaterAllowed) &&
        canAdventureOrUnlock(location) &&
        !locationSkiplist.includes(location),
    );
    return [...validLocations].map((l: Location) => {
      const monsters = availableMonsters(l);
      return new WandererTarget({
        name: `Item Drop Values`.concat(
          type === "yellow ray" ? ` (Guaranteed Drops)` : "",
        ),
        location: l,
        zoneValue: 0,
        // Meat stays with the encountered monster, even when we replace its drops.
        monsterBonusValues: new Map(
          monsters.map((m) => [m, clamp(meatDrop(m) / 2, 0, 1000)]),
        ),
        monsterItemValues: new Map(
          monsters.map((m) => [
            m,
            itemDropValue(m, type === "yellow ray", options),
          ]),
        ),
      });
    });
  }
  return [];
}
