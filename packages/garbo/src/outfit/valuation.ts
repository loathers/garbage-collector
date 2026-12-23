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
  meatDrop: number;
  itemDrop: number;
};

function monsterWeights(target: AdventureTarget): ReadonlyMap<Monster, number> {
  const monsters = [...adventureTargetToWeightedMap(target)];

  if (monsters.some(([, weight]) => !Number.isFinite(weight) || weight < 0)) {
    throw new Error("Adventure weights must be finite and nonnegative.");
  }

  const totalWeight = sum(monsters, 1);
  if (totalWeight === 0) return new Map();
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
    monster === $monster.none || isFree(monster)
      ? 0
      : (weight * (meatDrop(monster) + singAlongMeat)) / 100,
  );
}

function itemValue(monsters: ReadonlyMap<Monster, number>): number {
  return sum([...monsters], ([monster, weight]) =>
    monster === $monster.none || weight === 0
      ? 0
      : weight * expectedItemDropValue(monster),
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
    meatDrop: meatValue(monsters, freeFight),
    itemDrop: itemValue(monsters),
  };
}
