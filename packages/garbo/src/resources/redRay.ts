import type { Skill } from "kolmafia";
import { $effect, $item, $skill, EverfullDarts, have } from "libram";

export const guaranteedBullseye = () => EverfullDarts.bullseyeChance() === 1;

const DARTS_KILL_BEFORE_RUN = 5;

const dartLevelTooHigh = () =>
  EverfullDarts.currentPerks().length >= DARTS_KILL_BEFORE_RUN;

export const safeToAttemptBullseye = () =>
  EverfullDarts.have() &&
  (guaranteedBullseye() ||
    ((have($item`spring shoes`) || have($item`Roman Candelabra`)) &&
      !dartLevelTooHigh()));

const bullseyeReady = () =>
  safeToAttemptBullseye() &&
  (guaranteedBullseye() || !have($effect`Everything Looks Green`));

// Free-For-All gives 25 turns of Everything Looks Red, a bullseye 30–50,
// and Wrath 100. Reserve the cooldown for darts when we can use them safely.
export function redRayKill(): Skill | null {
  if (have($effect`Everything Looks Red`)) return null;
  if (have($skill`Free-For-All`)) return $skill`Free-For-All`;
  if (bullseyeReady()) return $skill`Darts: Aim for the Bullseye`;
  const wrath = $skill`Wrath Enthusiast`;
  return have(wrath) ? wrath : null;
}

// Bullseye has its own task to equip the holster and handle a miss.
export function equipmentFreeRedRay(): Skill | null {
  const skill = redRayKill();
  return skill === $skill`Darts: Aim for the Bullseye` ? null : skill;
}
