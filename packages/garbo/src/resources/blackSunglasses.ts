import { OutfitSpec } from "grimoire-kolmafia";
import { Item, toItem } from "kolmafia";
import { Delayed, have, undelay } from "libram";

/**
 * @returns Owned equipment that shortens Everything Looks effects
 */
export function everythingLooksEquipment(): Item[] {
  // toItem, not $item, so mafia builds that predate the item don't throw
  const sunglasses = toItem("black sunglasses");
  return sunglasses !== Item.none && have(sunglasses) ? [sunglasses] : [];
}

/**
 * @param spec Outfit spec for a fight that grants an Everything Looks effect
 * @returns The spec, also equipping anything that shortens Everything Looks effects
 */
export function everythingLooksSpec(
  spec: Delayed<OutfitSpec> = {},
): () => OutfitSpec {
  return () => {
    const base = undelay(spec);
    return {
      ...base,
      equip: [...(base.equip ?? []), ...everythingLooksEquipment()],
    };
  };
}
