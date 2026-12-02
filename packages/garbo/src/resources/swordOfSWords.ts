import { itemDropsArray } from "kolmafia";
import { clamp, get, maxBy, sum } from "libram";
import { garboValue } from "../garboValue";

export function swordItemDropObjective(farmingItemDropValue: number): {
  valuePerItemDrop: number;
  maximumItemDrop?: number;
} {
  const copiedMonster = get("swordOfSWordsMonster");
  if (!copiedMonster) return { valuePerItemDrop: farmingItemDropValue };

  const boostableDrops = itemDropsArray(copiedMonster).filter(
    ({ rate, type }) => rate > 0 && rate < 100 && type !== "f",
  );
  if (!boostableDrops.length) return { valuePerItemDrop: 0 };

  const { rate: mostValuableItemRate } = maxBy(
    boostableDrops,
    ({ drop }) => garboValue(drop),
  );

  return {
    valuePerItemDrop: sum(
      boostableDrops,
      ({ drop, rate }) => ((rate / 100) * garboValue(drop)) / 100,
    ),
    maximumItemDrop: Math.ceil(100 * (100 / mostValuableItemRate - 1)),
  };
}

export function swordDropValue(itemDrop: number): number {
  const copiedMonster = get("swordOfSWordsMonster");
  if (!copiedMonster) return 0;

  return sum(
    itemDropsArray(copiedMonster),
    ({ rate, drop, type }) => {
      const adjustedRate = type === "f" ? rate : (rate * (100 + itemDrop)) / 100;
      return (clamp(adjustedRate, 0, 100) * garboValue(drop)) / 100;
    }
  );
}