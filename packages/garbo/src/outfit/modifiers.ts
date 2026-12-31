import { Outfit, OutfitModifiers } from "grimoire-kolmafia";
import { maximize } from "kolmafia";

// KoLmafia and libram take maximizer expressions directly.
export function maximizeParameters(modifiers: OutfitModifiers): string[] {
  const outfit = new Outfit();
  outfit.modifierMap = modifiers;
  return outfit.maximizeParameters();
}

export function maximizeMp(): boolean {
  return maximize(maximizeParameters({ "Maximum MP": 1 }).join(", "), false);
}
