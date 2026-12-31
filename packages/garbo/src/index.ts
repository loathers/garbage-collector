import { Args } from "grimoire-kolmafia";
import {
  abort,
  canEquip,
  cliExecute,
  currentRound,
  equip,
  guildStoreAvailable,
  handlingChoice,
  Item,
  logprint,
  myBasestat,
  myClass,
  myLevel,
  myTurncount,
  print,
  runChoice,
  setAutoAttack,
  Stat,
  use,
  visitUrl,
} from "kolmafia";
import {
  $class,
  $classes,
  $familiars,
  $item,
  $items,
  $location,
  $monster,
  $monsters,
  $skill,
  $skills,
  $slots,
  examine,
  get,
  getStep,
  have,
  haveInCampground,
  JuneCleaver,
  logger,
  LogLevels,
  maxBy,
  QuestState,
  realmAvailable,
  set,
  setDefaultMaximizeOptions,
  sinceKolmafiaRevision,
  withCombatFlags,
} from "libram";
import { maximizeMp } from "./outfit/modifiers";
import { withVIPClan } from "./clan";
import { stash } from "./stash";
import { prepareForCleanup } from "./cleanup";
import { fillArgs, globalOptions, isQuickGear } from "./config";
import { dailySetup } from "./dailies";
import { nonOrganAdventures, runDiet } from "./diet";
import { dailyFights, freeFights } from "./fights";
import {
  bestJuneCleaverOption,
  checkGithubVersion,
  HIGHLIGHT,
  isFreeAndCopyable,
  printEventLog,
  propertyManager,
  sober,
  targetingMeat,
  userConfirmDialog,
  valueDrops,
} from "./lib";
import { printLog } from "./log";
import { meatMood } from "./mood";
import { potionSetup } from "./potions";
import { endSession, startSession, trackMarginalMpa } from "./session";
import { estimatedGarboTurns } from "./turns";
import { garboAverageValue } from "./garboValue";
import { safeRestore } from "./restore";
import { restoreGarden, setupGarden } from "./resources/garden";

import {
  BuffExtensionQuest,
  PostBuffExtensionQuest,
} from "./tasks/buffExtension";
import { shouldAffirmationHate } from "./combat";
import { acquire } from "./acquire";
import { FarmingStrategy } from "./farmingStrategy";
import { shouldTargetAngryTourists } from "./familiar/barfFamiliar";
import { runGarboFarmQuests, runGarboQuests } from "./tasks/engine";

declare const MINIMUM_MAFIA_REVISION: number;

// Max price for tickets. You should rethink whether Barf is the best place if they're this expensive.
const TICKET_MAX_PRICE = 500000;

function ensureBarfAccess() {
  if (!realmAvailable("stench")) {
    const ticket = $item`one-day ticket to Dinseylandfill`;
    acquire(1, ticket, TICKET_MAX_PRICE, true);
    use(ticket);
  }
}

function defaultTarget() {
  if ($skills`Curse of Weaksauce, Saucegeyser`.every((s) => have(s))) {
    return maxBy(
      $monsters.all().filter((m) => m.wishable && isFreeAndCopyable(m)),
      valueDrops,
    );
  }
  return $monster`Knob Goblin Elite Guard Captain`;
}

export function main(argString = ""): void {
  sinceKolmafiaRevision(MINIMUM_MAFIA_REVISION);
  checkGithubVersion();

  fillArgs(argString);
  // Instant returns placed before visiting anything.
  if (globalOptions.version) return; // Since we always print the version, all done!
  if (globalOptions.help) {
    Args.showHelp(globalOptions);
    return;
  }

  if (!FarmingStrategy.isAvailable()) {
    throw new Error(
      `Farming strategy not available: ${globalOptions.prefs.farmingMethod}`,
    );
  }

  if (globalOptions.debug) {
    logger.setLevel(LogLevels.DEBUG);
  }

  // Hit up main.php to get out of easily escapable choices
  visitUrl("main.php");
  if (currentRound() > 0) {
    abort(
      "It seems like you're a bit busy right now. Don't run garbo when you're in combat!",
    );
  }
  if (handlingChoice()) {
    abort(
      "It seems like you're a bit busy right now. Don't run garbo when you're in the middle of a choice adventure.",
    );
  }

  cliExecute("mallcheck.js");

  if (globalOptions.target === $monster.none) {
    globalOptions.target = defaultTarget();
  }

  globalOptions.prefs.yachtzeechain = false;

  if (globalOptions.turns) {
    if (globalOptions.turns >= 0) {
      globalOptions.stopTurncount = myTurncount() + globalOptions.turns;
    } else {
      globalOptions.saveTurns = -globalOptions.turns;
    }
  }

  if (globalOptions.prefs.autoUserConfirm) {
    print(
      "I have set auto-confirm to true and accept all ramifications that come with that.",
      "red",
    );
  }

  const outstanding = stash.outstandingLoans();
  if (
    outstanding.length > 0 &&
    (globalOptions.returnstash ||
      userConfirmDialog(
        `Garbo has detected that you have the following items still out of the stash from a previous run of garbo: ${outstanding
          .map(
            (loan) =>
              `${loan.quantity} ${loan.item.name} (clan #${loan.clanId})`,
          )
          .join(", ")}. Would you like us to return these to the stash now?`,
        true,
      ))
  ) {
    startSession();
    try {
      stash.returnAll();
    } finally {
      endSession(false);
    }
  }
  if (globalOptions.returnstash) return;

  if (
    !$classes`Seal Clubber, Turtle Tamer, Pastamancer, Sauceror, Disco Bandit, Accordion Thief, Cow Puncher, Snake Oiler, Beanslinger, Pig Skinner, Cheese Wizard, Jazz Agent`.includes(
      myClass(),
    )
  ) {
    throw new Error(
      "Garbo does not support this class. It barely supports WOL/SOL avatar classes",
    );
  }

  if (
    !get("kingLiberated") ||
    myLevel() < 13 ||
    Stat.all().some((s) => myBasestat(s) < 75)
  ) {
    if (globalOptions.prefs.skipAscensionCheck) {
      logprint(
        "This player is a silly goose, who ignored our warnings about being underleveled.",
      );
    } else {
      const proceedRegardless = userConfirmDialog(
        "Looks like your ascension may not be done, or you may be severely underleveled. Running garbo in an unintended character state can result in serious injury and even death. Are you sure you want to garbologize?",
        true,
      );
      if (!proceedRegardless) {
        throw new Error(
          "User interrupt requested. Stopping Garbage Collector.",
        );
      } else {
        logprint(
          "This player is a silly goose, who ignored our warnings about being underleveled.",
        );
      }
    }
  }

  if (
    globalOptions.prefs.valueOfAdventure &&
    globalOptions.prefs.valueOfAdventure <= 3500
  ) {
    throw `Your valueOfAdventure is set to ${globalOptions.prefs.valueOfAdventure}, which is too low for barf farming to be worthwhile. If you forgot to set it, use "set valueOfAdventure = XXXX" to set it to your marginal turn meat value.`;
  }
  if (
    !globalOptions.nobarf &&
    globalOptions.prefs.valueOfAdventure &&
    globalOptions.prefs.valueOfAdventure >=
      (globalOptions.nobarf ? 20_000 : 10_000)
  ) {
    throw `Your valueOfAdventure is set to ${globalOptions.prefs.valueOfAdventure}, which is definitely incorrect. Please set it to your reliable marginal turn value.`;
  }

  if (
    !sober() &&
    (!have($item`Drunkula's wineglass`) ||
      !canEquip($item`Drunkula's wineglass`))
  ) {
    throw new Error(
      "Go home, you're drunk. And don't own (or can't equip) Drunkula's wineglass. Consider either being sober or owning Drunkula's wineglass and being able to equip it.",
    );
  }

  const completedProperty = "_garboCompleted";
  set(completedProperty, "");

  // re-align sweat (useful for diet and outfit)
  examine($item`designer sweatpants`);

  startSession();
  if (
    !globalOptions.nobarf &&
    !globalOptions.simdiet &&
    FarmingStrategy.ensureBarfAccess
  ) {
    ensureBarfAccess();
  }

  if (globalOptions.simdiet) {
    propertyManager.set({
      logPreferenceChange: true,
      autoSatisfyWithMall: true,
      autoSatisfyWithNPCs: true,
      autoSatisfyWithCoinmasters: true,
      autoSatisfyWithStash: false,
      maximizerFoldables: true,
      autoTuxedo: true,
      autoPinkyRing: true,
      autoGarish: true,
      valueOfInventory: 2,
      suppressMallPriceCacheMessages: true,
      shadowLabyrinthGoal: "effects",
      lightsOutAutomation: 1,
      errorOnAmbiguousFold: false,
    });
    runDiet();
    propertyManager.resetAll();
    return;
  }

  let cleanupCompleted = false;

  withCombatFlags(
    () => {
      try {
        print("Collecting garbage!", HIGHLIGHT);
        if (globalOptions.stopTurncount !== null) {
          print(
            `Stopping in ${globalOptions.stopTurncount - myTurncount()}`,
            HIGHLIGHT,
          );
        }
        print();

        setupGarden();

        setAutoAttack(0);
        const maximizerCombinationLimit = isQuickGear()
          ? 100000
          : get("maximizerCombinationLimit");

        const bannedAutoRestorers = have($item`Cincho de Mayo`)
          ? [
              "sleep on your clan sofa",
              "rest in your campaway tent",
              "rest at the chateau",
              "rest at your campground",
              "free rest",
            ]
          : [];

        const hpItems = get("hpAutoRecoveryItems")
          .split(";")
          .filter((s) => !bannedAutoRestorers.includes(s))
          .join(";");
        const mpItems = get("mpAutoRecoveryItems")
          .split(";")
          .filter((s) => !bannedAutoRestorers.includes(s))
          .join(";");

        propertyManager.set({
          logPreferenceChange: true,
          logPreferenceChangeFilter: [
            ...new Set([
              ...get("logPreferenceChangeFilter").split(","),
              "libram_savedMacro",
              "maximizerMRUList",
              "testudinalTeachings",
              "garboTargetDate",
              "garboTargetCount",
              "garboTargetSources",
              "spadingData",
            ]),
          ]
            .sort()
            .filter((a) => a)
            .join(","),
          battleAction: "custom combat script",
          customCombatScript: "garbo",
          autoSatisfyWithMall: true,
          autoSatisfyWithNPCs: true,
          autoSatisfyWithCoinmasters: true,
          autoSatisfyWithStash: false,
          dontStopForCounters: true,
          maximizerFoldables: true,
          hpAutoRecovery: -0.05,
          hpAutoRecoveryTarget: 0.0,
          mpAutoRecovery: -0.05,
          mpAutoRecoveryTarget: 0.0,
          hpAutoRecoveryItems: hpItems,
          mpAutoRecoveryItems: mpItems,
          afterAdventureScript: "",
          betweenBattleScript: "",
          choiceAdventureScript: "garbo_choice.js",
          counterScript: "",
          familiarScript: "",
          currentMood: "apathetic",
          autoTuxedo: true,
          autoPinkyRing: true,
          autoGarish: true,
          allowNonMoodBurning: !globalOptions.ascend,
          allowSummonBurning: true,
          libramSkillsSoftcore: "none", // Don't cast librams when mana burning, handled manually based on sale price
          valueOfInventory: 2,
          suppressMallPriceCacheMessages: true,
          maximizerCombinationLimit: maximizerCombinationLimit,
          allowNegativeTally: true,
          spadingScript: "excavator.js",
          lastChanceBurn: "",
          errorOnAmbiguousFold: false,
        });
        let bestHalloweiner = 0;
        if (haveInCampground($item`haunted doghouse`)) {
          const halloweinerOptions: { price: number; choiceId: number }[] = (
            [
              [
                $items`bowl of eyeballs, bowl of mummy guts, bowl of maggots`,
                1,
              ],
              [$items`blood and blood, Jack-O-Lantern beer, zombie`, 2],
              [
                $items`wind-up spider, plastic nightmare troll, Telltale™ rubber heart`,
                3,
              ],
            ] as [Item[], number][]
          ).map(([halloweinerOption, choiceId]) => {
            return {
              price: garboAverageValue(...halloweinerOption),
              choiceId: choiceId,
            };
          });
          bestHalloweiner = maxBy(halloweinerOptions, "price").choiceId;
        }
        propertyManager.setChoices({
          1106: 3, // Ghost Dog Chow
          1107: 1, // tennis ball
          1108: bestHalloweiner,
          1340: 1, // Accept the doctor quest
          1341: 1, // Cure her poison
        });

        if (JuneCleaver.have()) {
          propertyManager.setChoices(
            Object.fromEntries(
              JuneCleaver.choices.map((choice) => [
                choice,
                bestJuneCleaverOption(choice),
              ]),
            ),
          );
        }
        propertyManager.set({ shadowLabyrinthGoal: "effects" }); // Automate Shadow Labyrinth Quest

        propertyManager.setChoices({ 855: 4 }); // Mallprice of 5-6 items always exceeds 500 meat

        const equipmentFamiliars = $familiars`Left-Hand Man, Disembodied Hand, Mad Hatrack, Fancypants Scarecrow`;
        for (const familiar of equipmentFamiliars.filter((familiar) =>
          have(familiar),
        )) {
          equip(familiar, $item.none);
        }

        safeRestore();

        if (
          getStep("questM23Meatsmith", QuestState.UNSTARTED) ===
          QuestState.UNSTARTED
        ) {
          visitUrl("shop.php?whichshop=meatsmith&action=talk");
          runChoice(1);
        }
        if (
          getStep("questM24Doc", QuestState.UNSTARTED) === QuestState.UNSTARTED
        ) {
          visitUrl("shop.php?whichshop=doc&action=talk");
          runChoice(1);
        }
        if (
          getStep("questM25Armorer", QuestState.UNSTARTED) ===
          QuestState.UNSTARTED
        ) {
          visitUrl("shop.php?whichshop=armory&action=talk");
          runChoice(1);
        }

        // unlock the sea
        if (
          myLevel() >= 11 &&
          getStep("questS01OldGuy", QuestState.UNSTARTED) ===
            QuestState.UNSTARTED
        ) {
          visitUrl("place.php?whichplace=sea_oldman&action=oldman_oldman");
        }
        if (
          myClass() === $class`Seal Clubber` &&
          !have($skill`Furious Wallop`) &&
          guildStoreAvailable()
        ) {
          visitUrl("guild.php?action=buyskill&skillid=32", true);
        }
        const stashItems = $items`repaid diaper, Buddy Bjorn, Crown of Thrones, Pantsgiving, mafia pointer finger ring, Mayflower bouquet`;
        if (
          sober() &&
          (myClass() !== $class`Seal Clubber` ||
            !have($skill`Furious Wallop`)) &&
          !have($skill`Head in the Game`)
        ) {
          stashItems.push(...$items`haiku katana, Operation Patriot Shield`);
        }
        if (!have($item`Jurassic Parka`) && have($skill`Torso Awareness`)) {
          stashItems.push($item`origami pasties`);
        }

        // Prepare Daily Affirmation for PvP fights if desired
        if (shouldAffirmationHate()) {
          acquire(
            1,
            $item`Daily Affirmation: Keep Free Hate in your Heart`,
            globalOptions.prefs.valueOfPvPFight * 3 * 1.1,
          );
        }

        // FIXME: Dynamically figure out pointer ring approach.
        stash.request(stashItems);
        if (
          !globalOptions.ascend &&
          get("_stinkyCheeseCount") < 100 &&
          estimatedGarboTurns() >= 100 - get("_stinkyCheeseCount") &&
          stash.amountOwned($item`stinky cheese diaper`) > 0
        ) {
          stash.request(
            $items`stinky cheese diaper, stinky cheese wheel, stinky cheese eye, stinky cheese sword`,
          );
        }
        withVIPClan(() => {
          // Prepare pirate realm if our copy target is cockroach
          // How do we handle if garbo was started without enough turns left without dieting to prep?
          if (
            globalOptions.target === $monster`cockroach` &&
            !globalOptions.simdiet
          ) {
            if (!globalOptions.nodiet) nonOrganAdventures();
            runGarboQuests([CockroachSetup]); // Set up piraterealm up until the final encounter for island 1
            if (get("_lastPirateRealmIsland") === $location`Dessert Island`) {
              runGarboQuests([CockroachFinish]); // If it's Dessert island, no need to buff beforehand
            }
            maximizeMp(); // Remove our piraterealm eyepatch after we leave piraterealm
          }
          // 0. diet stuff.
          if (
            globalOptions.nodiet ||
            get("_garboYachtzeeChainCompleted", false)
          ) {
            print("We should not be yachtzee chaining", "red");
            globalOptions.prefs.yachtzeechain = false;
          }

          if (
            !globalOptions.nodiet &&
            (!globalOptions.prefs.yachtzeechain ||
              get("_garboYachtzeeChainCompleted", false))
          ) {
            runDiet();
          } else if (!globalOptions.simdiet) {
            nonOrganAdventures();
          }

          // 1. make an outfit (amulet coin, pantogram, etc), misc other stuff (VYKEA, songboom, robortender drinks)
          dailySetup();

          const preventEquip = $items`broken champagne bottle, Spooky Putty snake, Spooky Putty mitre, Spooky Putty leotard, Spooky Putty ball, papier-mitre, papier-mâchéte, papier-mâchine gun, papier-masque, papier-mâchuridars, smoke ball, stinky fannypack, dice-shaped backpack, Amulet of Perpetual Darkness, fiberglass foil, familiar shackle`;
          if (isQuickGear()) {
            // Brimstone equipment explodes the number of maximize combinations
            preventEquip.push(
              ...$items`Brimstone Bludgeon, Brimstone Bunker, Brimstone Brooch, Brimstone Bracelet, Brimstone Boxers, Brimstone Beret`,
            );
          }
          // TODO: Until properly handled ban equipment that expands organs
          preventEquip.push(
            ...$items`devilbone rosary, devilbone greaves, devilbone corset, angelbone totem, angelbone chopsticks, angelbone dice`,
          );

          setDefaultMaximizeOptions({
            preventEquip: preventEquip,
            preventSlot: $slots`buddy-bjorn, crown-of-thrones`,
          });

          // 2. do some target copy stuff
          freeFights();
          runGarboQuests([CockroachFinish]); // Fight the giant giant crab after we've dieted for some extra buffs
          maximizeMp(); // Remove our piraterealm eyepatch after we leave piraterealm
          if (
            sober() &&
            !have($item`Spooky Putty monster`) &&
            get("spookyPuttyCopiesMade") +
              Math.max(1, get("_raindohCopiesMade")) <
              6
          ) {
            stash.request($items`Spooky Putty sheet`);
          }
          runGarboQuests([SetupTargetCopyQuest]);
          dailyFights();

          if (!globalOptions.nobarf) {
            // 3. burn turns at barf
            globalOptions.farmingStarted = true;
            potionSetup(false);
            maximizeMp();
            meatMood().execute(estimatedGarboTurns());
            runGarboQuests([BuffExtensionQuest, PostBuffExtensionQuest]);
            if (!targetingMeat()) runGarboQuests([EmbezzlerFightsQuest]);
            globalOptions.targetAngryTourists = shouldTargetAngryTourists();
            try {
              runGarboFarmQuests([PostQuest(), ...FarmQuests()]);
              runGarboQuests([FinishUpQuest]);
            } finally {
              setAutoAttack(0);
            }
          } else setAutoAttack(0);
        });
      } finally {
        if (prepareForCleanup()) {
          trackMarginalMpa(0);
          stash.returnAll();
          cliExecute("spade autoconfirm");
          propertyManager.resetAll();
          restoreGarden();
          printEventLog();
          endSession();
          printLog(HIGHLIGHT);
          cleanupCompleted = true;
        }
      }
    },
    { flag: "aabosses", value: true },
    { flag: "bothcombatinterf", value: false },
    { flag: "disablefacts", value: false },
    { flag: "disablemeteor", value: false },
  );
  if (cleanupCompleted) {
    set(completedProperty, ["garbo", argString].filter(Boolean).join(" "));
  }
}
import { CockroachFinish, CockroachSetup } from "./tasks/cockroach/prep";
import { EmbezzlerFightsQuest } from "./tasks/embezzler";
import { FarmQuests } from "./tasks/farm";
import { FinishUpQuest } from "./tasks/finishUp";
import { PostQuest } from "./tasks/post";
import { SetupTargetCopyQuest } from "./tasks/target";
