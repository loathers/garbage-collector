import { Item, toItem } from "kolmafia";
import { have } from "libram";

/**
 * @returns Owned equipment that shortens Everything Looks effects
 */
export function everythingLooksEquipment(): Item[] {
  // toItem, not $item, so mafia builds that predate the item don't throw
  const sunglasses = toItem("black sunglasses");
  return sunglasses !== Item.none && have(sunglasses) ? [sunglasses] : [];
}
