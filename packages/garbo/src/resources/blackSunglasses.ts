import { OutfitSpec } from "grimoire-kolmafia";
import { Item, toItem } from "kolmafia";
import { Delayed, have, undelay } from "libram";

/**
 * black sunglasses shorten every Everything Looks [Color] effect by 20%.
 * Looked up by name, not with $item, so older KoLmafia builds that don't know
 * the item yet keep working instead of throwing.
 * @returns The black sunglasses if we own them, otherwise nothing.
 */
export function everythingLooksEquipment(): Item[] {
  const sunglasses = toItem("black sunglasses");
  return sunglasses !== Item.none && have(sunglasses) ? [sunglasses] : [];
}

/**
 * Force equipment that shortens Everything Looks effects onto an outfit spec.
 * Use this for any fight that casts a skill or uses an item which grants an
 * Everything Looks [Color] effect.
 * @param spec The outfit spec for the fight.
 * @returns The spec, with black sunglasses added to `equip` if we own them.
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
