import { mayamCalendarSummon } from "../../resources/mayam";
import { GarboTask } from "../engine";
import { Quest } from "grimoire-kolmafia";

export const DailyExtrasQuest: Quest<GarboTask> = {
  name: "Daily Extras",
  tasks: [...mayamCalendarSummon()],
};
