import { FarmTurnQuest } from "./farmTurn";
import { DailyExtrasQuest } from "./dailyExtras";
import { NonBarfTurnQuest } from "./nonBarfTurn";
import { TurnGenQuest } from "./turnGen";
import { WandererQuest } from "./wanderer";
import { Quest } from "grimoire-kolmafia";
import { FarmingTask } from "../engine";

export const FarmQuests = (): Quest<FarmingTask>[] => [
  TurnGenQuest,
  DailyExtrasQuest,
  WandererQuest,
  NonBarfTurnQuest,
  FarmTurnQuest(),
];
