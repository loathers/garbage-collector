import { meatDrop, Monster } from "kolmafia";
import {
  $monster,
  AdventureTarget,
  adventureTargetToWeightedMap,
  sum,
} from "libram";
import { expectedItemDropValue, isFree, songboomMeat } from "../lib";

export type OutfitValues = {
  monsters: ReadonlyMap<Monster, number>;
  meatDropValue: number;
  itemDropValue: number;
};

function monsterWeights(target: AdventureTarget): ReadonlyMap<Monster, number> {
  const encounters = [...adventureTargetToWeightedMap(target)];

  if (encounters.some(([, weight]) => !Number.isFinite(weight) || weight < 0)) {
    throw new Error("Adventure weights must be finite and nonnegative.");
  }

  // Compare equipment bonuses per combat.
  const monsters = encounters.filter(
    ([monster, weight]) => monster !== $monster.none && weight > 0,
  );
  const totalWeight = sum(monsters, 1);
  return new Map(
    monsters.map(([monster, weight]) => [monster, weight / totalWeight]),
  );
}

function meatValue(
  monsters: ReadonlyMap<Monster, number>,
  freeFight: boolean,
): number {
  if (freeFight) return 0;

  const singAlongMeat = songboomMeat();
  return sum([...monsters], ([monster, weight]) =>
    isFree(monster) ? 0 : (weight * (meatDrop(monster) + singAlongMeat)) / 100,
  );
}

function itemValue(monsters: ReadonlyMap<Monster, number>): number {
  return sum(
    [...monsters],
    ([monster, weight]) => weight * expectedItemDropValue(monster),
  );
}

/** Expected Meat value of +1% Meat Drop. */
export function adventureMeatDropValue(target: AdventureTarget): number {
  return meatValue(monsterWeights(target), false);
}

/** Expected Meat value of +1% Item Drop. */
export function adventureItemDropValue(target: AdventureTarget): number {
  return itemValue(monsterWeights(target));
}

export function adventureValues(
  target: AdventureTarget,
  { freeFight = false }: { freeFight?: boolean } = {},
): OutfitValues {
  const monsters = monsterWeights(target);
  return {
    monsters,
    meatDropValue: meatValue(monsters, freeFight),
    itemDropValue: itemValue(monsters),
  };
}
