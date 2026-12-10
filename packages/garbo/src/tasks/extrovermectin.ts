import { OutfitSpec, Quest } from "grimoire-kolmafia";
import {
  canAdventure,
  Familiar,
  isBanished,
  Location,
  visitUrl,
} from "kolmafia";
import {
  $familiar,
  $items,
  $location,
  $monster,
  $phylum,
  $skill,
  ActionSource,
  get,
  getBanishedMonsters,
  have,
  MonodentOfTheSea,
  Requirement,
} from "libram";
import { GarboTask } from "./engine";
import { Macro } from "../combat";
import { GarboStrategy } from "../combatStrategy";
import {
  freeRunConstraints,
  ltbRun,
  sober,
  tryFindFreeRunOrBanish,
} from "../lib";
import { freeFightOutfit } from "../outfit/free";
import { toSpec } from "../outfit/lib";
import { getBanishedPhyla } from "../resources/banish";
import {
  Banish,
  canSaberCrate,
  chooseBunnyBanish,
  doingGregFight,
  hasMonsterReplacers,
  isBunnyBanished,
  refreshOlfaction,
  saberCrateMacro,
  saberCrateRequirement,
  saberCrateRun,
  shouldSaberCrate,
  shouldSniffCrate,
  sniffCrateMacro,
  sniffCrateRequirement,
  sniffCrateRun,
} from "../resources/extrovermectin";
import { shouldWaveDireWarren } from "../target/fights";

const crate = $monster`crate`;

let olfactionRefreshed = false;
let crateEncountered = false;
let iceHouseRefreshed = false;
let bunnyEncountered = false;
let bunnyBanish: Banish | null = null;

function screechRun(): ActionSource {
  return (
    tryFindFreeRunOrBanish({
      ...freeRunConstraints({ familiar: $familiar`Patriotic Eagle` }),
      noFamiliar: () => true,
    }) ?? ltbRun()
  );
}

function runSpec(requirement: Requirement, run?: ActionSource): OutfitSpec {
  const runRequirement = run?.constraints.equipmentRequirements?.();
  const spec = toSpec(
    runRequirement ? requirement.merge(runRequirement) : requirement,
  );
  const familiar = run?.constraints.familiar?.();
  if (familiar) spec.familiar = familiar;
  return spec;
}

function crateOutfit(
  requirement: Requirement,
  run: ActionSource,
  location: Location,
  familiar?: Familiar,
) {
  const spec = runSpec(requirement, run);
  if (familiar) spec.familiar = familiar;
  return freeFightOutfit(spec, location, {
    familiarOptions: { canChooseMacro: false },
  });
}

function initializingCrates(): boolean {
  return get("beGregariousFightsLeft") === 0 && hasMonsterReplacers();
}

function markCrateEncounter(): void {
  if (["crate", "Using the Force"].includes(get("lastEncounter"))) {
    crateEncountered = true;
  }
}

function getBunnyBanish(): Banish {
  bunnyBanish ??= chooseBunnyBanish();
  return bunnyBanish;
}

export const ExtrovermectinSetup: Quest<GarboTask, unknown> = {
  name: "Extrovermectin Setup",
  ready: () => doingGregFight() && sober(),
  tasks: [
    {
      name: "Refresh Olfaction",
      ready: initializingCrates,
      completed: () => olfactionRefreshed || get("olfactedMonster") === crate,
      do: () => {
        refreshOlfaction();
        olfactionRefreshed = true;
      },
      spendsTurn: false,
    },
    {
      name: "Sniff Crate",
      ready: () => initializingCrates() && shouldSniffCrate(),
      completed: () => crateEncountered || isBanished(crate),
      prepare: () => sniffCrateRun().constraints.preparation?.(),
      adventure: $location`Noob Cave`,
      choices: { 1387: 2 },
      outfit: () =>
        crateOutfit(
          sniffCrateRequirement(),
          sniffCrateRun(),
          $location`Noob Cave`,
        ),
      combat: new GarboStrategy(
        () => new Macro(),
        () => sniffCrateMacro(sniffCrateRun()),
      ),
      post: () => {
        refreshOlfaction();
        markCrateEncounter();
      },
      spendsTurn: false,
      limit: { tries: 5 },
    },
    {
      name: "Saber Crate",
      ready: () =>
        initializingCrates() && shouldSaberCrate() && canSaberCrate(),
      completed: () => crateEncountered || isBanished(crate),
      prepare: () => saberCrateRun().constraints.preparation?.(),
      adventure: $location`Noob Cave`,
      choices: { 1387: 2 },
      outfit: () =>
        crateOutfit(
          saberCrateRequirement(),
          saberCrateRun(),
          $location`Noob Cave`,
        ),
      combat: new GarboStrategy(
        () => new Macro(),
        () => saberCrateMacro(saberCrateRun()),
      ),
      post: markCrateEncounter,
      spendsTurn: false,
      limit: { tries: 5 },
    },
    {
      name: "Unbanish Construct",
      ready: () =>
        have($familiar`Patriotic Eagle`) &&
        get("screechCombats") === 0 &&
        canAdventure($location`The Smut Orc Logging Camp`),
      completed: () =>
        getBanishedPhyla().get($skill`%fn, Release the Patriotic Screech!`) !==
        crate.phylum,
      prepare: () => screechRun().constraints.preparation?.(),
      adventure: $location`The Smut Orc Logging Camp`,
      choices: { 1345: 1 },
      outfit: () =>
        crateOutfit(
          new Requirement([], {
            preventEquip: $items`Kramco Sausage-o-Matic™`,
          }),
          screechRun(),
          $location`The Smut Orc Logging Camp`,
          $familiar`Patriotic Eagle`,
        ),
      combat: new GarboStrategy(() =>
        Macro.if_(
          $phylum`orc`,
          Macro.skill($skill`%fn, Release the Patriotic Screech!`),
        )
          .step(screechRun().macro)
          .abortWithMsg("Failed to free run Smut Orc Logging Camp"),
      ),
      spendsTurn: false,
      limit: { skip: 3 },
    },
    {
      name: "Unbanish Crate",
      ready: () => initializingCrates() && !have($skill`CLEESH`),
      completed: () => ![...getBanishedMonsters().values()].includes(crate),
      prepare: () => ltbRun().constraints.preparation?.(),
      adventure: $location`The Haunted Kitchen`,
      outfit: () =>
        crateOutfit(
          new Requirement([], {
            preventEquip: $items`Kramco Sausage-o-Matic™`,
          }),
          ltbRun(),
          $location`The Haunted Kitchen`,
        ),
      combat: new GarboStrategy(() => Macro.step(ltbRun().macro)),
      spendsTurn: false,
      limit: { skip: 3 },
    },
    {
      name: "Crate Not Banished",
      ready: initializingCrates,
      completed: () => !isBanished(crate.phylum) && !isBanished(crate),
      do: () => {
        if (isBanished(crate.phylum)) {
          throw new Error(
            "Accidentally banished crate phylum! And failed to unbanish.",
          );
        }
        throw new Error("Accidentally banished crate! And failed to unbanish.");
      },
      spendsTurn: false,
    },
    {
      name: "Refresh Ice House",
      ready: () => get("beGregariousFightsLeft") === 0,
      completed: () => iceHouseRefreshed,
      do: () => {
        visitUrl("museum.php?action=icehouse");
        iceHouseRefreshed = true;
      },
      spendsTurn: false,
    },
    {
      name: "Banish Fluffy Bunny",
      ready: () => get("beGregariousFightsLeft") === 0,
      completed: () => bunnyEncountered || isBunnyBanished(),
      prepare: () => getBunnyBanish().prepare?.(),
      adventure: $location`The Dire Warren`,
      outfit: () => {
        const banish = getBunnyBanish();
        return freeFightOutfit(
          runSpec(
            banish.requirement?.() ?? new Requirement([], {}),
            banish.run,
          ),
          $location`The Dire Warren`,
          {
            familiarOptions: {
              canChooseMacro: false,
              allowAttackFamiliars: false,
            },
          },
        );
      },
      combat: new GarboStrategy(() =>
        Macro.if_($monster`fluffy bunny`, getBunnyBanish().macro()).target(
          "fluffy bunny banish",
        ),
      ),
      post: () => {
        if (get("lastEncounter") === "fluffy bunny") bunnyEncountered = true;
      },
      spendsTurn: () => getBunnyBanish().spendsTurn ?? false,
      limit: { tries: 5 },
    },
    {
      name: "Wave Dire Warren",
      ready: shouldWaveDireWarren,
      completed: () => !MonodentOfTheSea.waveAvailable(),
      do: () => {
        MonodentOfTheSea.summonWave($location`The Dire Warren`);
      },
      spendsTurn: false,
      limit: { skip: 1 },
    },
  ],
};
