import {
  canEquip,
  cliExecute,
  equip,
  haveEffect,
  Item,
  itemType,
  mallPrice,
  Monster,
  myFury,
  retrieveItem,
  retrievePrice,
  useFamiliar,
  useSkill,
  weaponHands,
} from "kolmafia";
import {
  $effect,
  $item,
  $items,
  $location,
  $monster,
  $skill,
  $slot,
  ActionSource,
  clamp,
  CrystalBall,
  examine,
  get,
  getAcquirePrice,
  getBanishedMonsters,
  have,
  Latte,
  maxBy,
  Requirement,
  set,
  tryFindFreeRun,
} from "libram";
import { maximizeParameters } from "../outfit/modifiers";
import { freeFightFamiliar } from "../familiar/freeFightFamiliar";
import {
  freeRunConstraints,
  getUsingFreeBunnyBanish,
  lastAdventureWasWeird,
  ltbRun,
  setChoice,
  tryFindFreeRunOrBanish,
  userConfirmDialog,
} from "../lib";
import { garboAdventure, Macro } from "../combat";
import { acquire } from "../acquire";
import { globalOptions } from "../config";
import { getBanishedPhyla } from "./banish";

const crate = $monster`crate`;

type GregSource = {
  copies: number;
  skillSource: "habitat" | "extro";
  replaces: number;
  extra: number;
};

export function expectedGregs(skillSource: "habitat" | "extro"): number[] {
  const habitatCharges = have($skill`Just the Facts`)
    ? 3 - get("_monsterHabitatsRecalled", 0)
    : 0;

  const habitatGregs: GregSource[] = new Array(habitatCharges).fill({
    copies: 5,
    skillSource: "habitat",
    replaces: 0,
    extra: 0,
  });

  const extroGregs = new Array(50).fill({
    copies: 3,
    skillSource: "extro",
    replaces: 0,
    extra: 0,
  });

  const baseGregs: GregSource[] = [...habitatGregs, ...extroGregs];

  const replacementsPerGreg = (source: GregSource) =>
    have($skill`Transcendent Olfaction`)
      ? Math.floor((source.copies * 7) / 3)
      : Math.floor((source.copies * 5) / 3);

  const timeSpunGregs = have($item`Time-Spinner`)
    ? Math.floor((10 - get("_timeSpinnerMinutesUsed")) / 3)
    : 0;

  const orbGregs = have($item`miniature crystal ball`) ? 1 : 0;

  const macrometeors = have($skill`Meteor Lore`)
    ? 10 - get("_macrometeoriteUses")
    : 0;
  const replaceEnemies = have($item`Powerful Glove`)
    ? Math.floor((100 - get("_powerfulGloveBatteryPowerUsed")) / 10)
    : 0;

  const firstReplaces = clamp(
    replacementsPerGreg(baseGregs[0]),
    0,
    macrometeors + replaceEnemies,
  );
  const initialCast: { replacesLeft: number; sources: GregSource[] } = {
    replacesLeft: macrometeors + replaceEnemies - firstReplaces,
    sources: [
      {
        ...baseGregs[0],
        replaces: firstReplaces,
        extra: timeSpunGregs + orbGregs,
      },
    ],
  };

  return baseGregs
    .slice(1)
    .reduce((acc, curr): { replacesLeft: number; sources: GregSource[] } => {
      const currentReplaces = clamp(
        replacementsPerGreg(curr),
        0,
        acc.replacesLeft,
      );
      return {
        replacesLeft: acc.replacesLeft - currentReplaces,
        sources: [
          ...acc.sources,
          {
            ...curr,
            replaces: currentReplaces,
            extra: orbGregs,
          },
        ],
      };
    }, initialCast)
    .sources.filter((source) => source.skillSource === skillSource)
    .map((source) => source.copies + source.replaces + source.extra);
}

export function doingGregFight(): boolean {
  const extrovermectin =
    get("beGregariousCharges") > 0 ||
    (get("beGregariousFightsLeft") > 0 &&
      get("beGregariousMonster") === globalOptions.target) ||
    (!globalOptions.dietCompleted &&
      !globalOptions.nodiet &&
      hasMonsterReplacers());
  const habitat =
    have($skill`Just the Facts`) &&
    (get("_monsterHabitatsRecalled") < 3 ||
      (get("_monsterHabitatsFightsLeft") > 0 &&
        get("_monsterHabitatsMonster") === globalOptions.target));

  return extrovermectin || habitat;
}

const isOlfacted = (monster: Monster): boolean =>
  get("olfactedMonster") === monster && have($effect`On the Trail`);
const isConned = (monster: Monster): boolean =>
  get("longConMonster") === monster;
const isTurtlesexed = (monster: Monster): boolean =>
  get("_gallapagosMonster") === monster;
const isLatted = (monster: Monster): boolean =>
  Latte.sniffedMonster() === monster;
export function crateStrategy(): "Sniff" | "Saber" | "Orb" | null {
  if (!doingGregFight()) return null;
  if (
    (have($skill`Transcendent Olfaction`) &&
      (isOlfacted(crate) || get("_olfactionsUsed") < 2)) ||
    (have($skill`Long Con`) && (isConned(crate) || get("_longConUsed") < 4))
  ) {
    return "Sniff";
  }
  if (have($item`miniature crystal ball`)) return "Orb";
  if (have($item`Fourth of May Cosplay Saber`) && get("_saberForceUses") < 5) {
    return "Saber";
  }
  return null;
}

export function hasMonsterReplacers(): boolean {
  return (
    (have($skill`Meteor Lore`) && get("_macrometeoriteUses") < 10) ||
    (have($item`Powerful Glove`) && get("_powerfulGloveBatteryPowerUsed") < 90)
  );
}

// We use the force while olfacting sometimes, so we'll need to refresh mafia's knowledge of olfaction
export function refreshOlfaction(): void {
  examine($effect`On the Trail`);
}

// if we have olfaction, that's our primary method for ensuring crates
export function shouldSniffCrate(): boolean {
  return (
    (crateStrategy() === "Sniff" && !isOlfacted(crate) && !isConned(crate)) ||
    (crateStrategy() === "Orb" &&
      ((have($skill`Gallapagosian Mating Call`) && !isTurtlesexed(crate)) ||
        (have($item`latte lovers member's mug`) && !isLatted(crate))))
  );
}

const sniffEquipment = () =>
  $items`latte lovers member's mug, Fourth of May Cosplay Saber`.filter(
    (item) => have(item),
  );

export function sniffCrateRun(): ActionSource {
  return (
    tryFindFreeRun(freeRunConstraints({ equip: sniffEquipment() })) ?? ltbRun()
  );
}

// equip latte and saber for lattesniff and saberfriends, if we want to
// Crank up ML to make sure the crate survives several rounds; we may have some passive damage
export function sniffCrateRequirement(): Requirement {
  return new Requirement(maximizeParameters({ "Monster Level": 100 }), {
    forceEquip: sniffEquipment(),
    preventEquip: $items`carnivorous potted plant`,
  });
}

// Sniff the crate in as many ways as humanly possible
export function sniffCrateMacro(run: ActionSource): Macro {
  return Macro.if_(
    crate,
    Macro.trySkill($skill`Transcendent Olfaction`)
      .trySkill($skill`Long Con`)
      .trySkill($skill`Offer Latte to Opponent`)
      .externalIf(
        !isTurtlesexed(crate),
        Macro.trySkill($skill`Gallapagosian Mating Call`),
      )
      .trySkill($skill`Use the Force`)
      .trySkill($skill`CLEESH`)
      .step(run.macro),
  )
    .ifInnateWanderer(Macro.step(run.macro))
    .abort();
}

export function shouldSaberCrate(): boolean {
  return (
    crateStrategy() === "Saber" &&
    (get("_saberForceMonster") !== crate ||
      get("_saberForceMonsterCount") === 0) &&
    get("_saberForceUses") < 5
  );
}

export function canSaberCrate(): boolean {
  const canSaber =
    have($item`Fourth of May Cosplay Saber`) && get("_saberForceUses") < 5;
  const isSafeToSaber = !gregReady() || get("_saberForceMonsterCount") > 0;
  return canSaber && isSafeToSaber;
}

export function saberCrateRun(): ActionSource {
  return (
    tryFindFreeRun(
      freeRunConstraints({ equip: $items`Fourth of May Cosplay Saber` }),
    ) ?? ltbRun()
  );
}

export function saberCrateRequirement(): Requirement {
  return new Requirement([], {
    forceEquip: $items`Fourth of May Cosplay Saber`,
    preventEquip: $items`Kramco Sausage-o-Matic™`,
  });
}

export function saberCrateMacro(run: ActionSource): Macro {
  return Macro.if_(crate, Macro.skill($skill`Use the Force`))
    .if_($monster`sausage goblin`, Macro.kill())
    .ifInnateWanderer(Macro.step(run.macro))
    .abort();
}

/**
 * Saberfriends a crate if we are able to do so.
 */
export function saberCrateIfSafe(): void {
  if (!canSaberCrate()) return;
  const run = saberCrateRun();

  do {
    useFamiliar(
      run.constraints.familiar?.() ??
        freeFightFamiliar($location`Noob Cave`, { canChooseMacro: false }),
    );
    run.constraints.preparation?.();
    saberCrateRequirement()
      .merge(
        run.constraints.equipmentRequirements?.() ?? new Requirement([], {}),
      )
      .maximize();
    setChoice(1387, 2);
    garboAdventure($location`Noob Cave`, saberCrateMacro(run));
  } while (lastAdventureWasWeird());
}

/**
 * Equip the miniature crystal ball if the current prediction is good for us.
 */
export function equipOrbIfDesired(): void {
  if (
    have($item`miniature crystal ball`) &&
    !(
      get("_saberForceMonster") === crate && get("_saberForceMonsterCount") > 0
    ) &&
    crateStrategy() !== "Sniff" &&
    [undefined, crate].includes(CrystalBall.ponder().get($location`Noob Cave`))
  ) {
    equip($slot`familiar`, $item`miniature crystal ball`);
  }
}

function getClub() {
  if (have($skill`Iron Palm Technique`) && !have($effect`Iron Palms`)) {
    useSkill(1, $skill`Iron Palm Technique`);
  }
  const availableClub =
    Item.all().find(
      (i) =>
        have(i) &&
        canEquip(i) &&
        weaponHands(i) === 2 &&
        (itemType(i) === "club" ||
          (have($effect`Iron Palms`) && itemType(i) === "sword")),
    ) ?? $item`amok putter`;
  retrieveItem(availableClub);
  return availableClub;
}

const MAX_BANISH_PRICE = 100000; // price of nanobrawny

export type Banish = {
  name: string;
  macro: () => Macro;
  available: () => boolean;
  price?: () => number;
  prepare?: () => void;
  requirement?: () => Requirement;
  run?: ActionSource;
  spendsTurn?: boolean;
};

const combatItem = (item: Item, maxPrice?: number): Banish => ({
  name: `${item}`,
  available: () => getAcquirePrice(item) < (maxPrice ?? MAX_BANISH_PRICE),
  macro: () => Macro.item(item),
  price: () => getAcquirePrice(item),
  prepare: () => acquire(1, item, maxPrice ?? MAX_BANISH_PRICE), // put a sanity ceiling of 50k on the banish
});

function springKickBanish(): Banish {
  const run =
    tryFindFreeRunOrBanish(
      freeRunConstraints({ equip: $items`spring shoes` }),
    ) ?? ltbRun();
  return {
    name: "Spring Kick",
    available: () => have($item`spring shoes`),
    price: () => run.cost(),
    macro: () => Macro.skill($skill`Spring Kick`).step(run.macro),
    prepare: () => run.constraints.preparation?.(),
    // To prevent death of both self and monster
    requirement: () =>
      new Requirement(
        maximizeParameters({ "Monster Level": 100, Muscle: 100 }),
        {
          preventEquip: $items`carnivorous potted plant, Kramco Sausage-o-Matic™`,
          forceEquip: [$item`spring shoes`],
        },
      ),
    run,
  };
}

const longBanishes: Banish[] = [
  combatItem($item`human musk`),
  combatItem($item`tryptophan dart`),
  combatItem($item`Daily Affirmation: Be a Mind Master`),
  {
    name: "Batter Up!",
    available: () => myFury() >= 5 && have($skill`Batter Up!`),
    price: () => get("valueOfAdventure"), // Batter up takes an adventure, cost is slightly higher than this because of effect cost
    macro: () => Macro.skill($skill`Batter Up!`),
    requirement: () =>
      new Requirement(maximizeParameters({ "Monster Level": 100 }), {
        preventEquip: $items`carnivorous potted plant`,
        forceEquip: [getClub()],
      }),
    spendsTurn: true,
  },
  {
    name: "Nanobrawny",
    available: () => true,
    price: () => mallPrice($item`pocket wish`) * 2, // could be 3 if you are unlucky
    macro: () => Macro.skill($skill`Unleash Nanites`),
    prepare: () => {
      while (haveEffect($effect`Nanobrawny`) < 40) {
        acquire(1, $item`pocket wish`, 50000);
        cliExecute(`genie effect Nanobrawny`);
      }
    },
  },
];

const freeBunnyBanish: Banish = {
  name: "Mafia Middle Finger Ring",
  available: () => !get("_mafiaMiddleFingerRingUsed"),
  macro: () => Macro.skill($skill`Show them your ring`),
  requirement: () =>
    new Requirement([], {
      preventEquip: $items`carnivorous potted plant`,
      forceEquip: [$item`mafia middle finger ring`],
    }),
};

const iceHouseBanish: Banish = {
  name: "Ice House",
  available: () => true,
  macro: () => Macro.item($item`ice house`),
  prepare: () => acquire(1, $item`ice house`, 1000000),
};

const shortBanishes = [
  combatItem($item`Louder Than Bomb`, 10000),
  combatItem($item`tennis ball`, 10000),
  combatItem($item`handful of split pea soup`, 10000),
];

function iceHouseAllowed(): boolean {
  if (
    get("garboDisallowIceHouseNotify", false) ||
    globalOptions.prefs.autoUserConfirm
  ) {
    return false;
  }

  if (
    userConfirmDialog(
      "Would you like to allow garbo to ice house a fluffy bunny? This saves significant costs on banishers in the long run.",
      false,
    )
  ) {
    return true;
  }
  set("garboDisallowIceHouseNotify", true);
  return false;
}

export function chooseBunnyBanish(): Banish {
  const banishes = [
    ...longBanishes,
    springKickBanish(),
    ...(!have($item`miniature crystal ball`) ? shortBanishes : []),
  ].filter((b) => b.available());

  const usingIceHouseBanish =
    getBanishedMonsters().get($item`ice house`) !== $monster`fluffy bunny` &&
    retrievePrice($item`ice house`) < 1000000 &&
    iceHouseAllowed();

  return usingIceHouseBanish
    ? iceHouseBanish
    : getUsingFreeBunnyBanish()
      ? freeBunnyBanish
      : maxBy(banishes, (banish: Banish) => banish.price?.() ?? 0, true);
}

export function isBunnyBanished(): boolean {
  return (
    [...getBanishedMonsters().values()].includes($monster`fluffy bunny`) ||
    [...getBanishedPhyla().values()].includes($monster`fluffy bunny`.phylum)
  );
}

export function gregReady(): boolean {
  return (
    (get("beGregariousMonster") === globalOptions.target &&
      get("beGregariousFightsLeft") > 0) ||
    (get("_monsterHabitatsMonster") === globalOptions.target &&
      get("_monsterHabitatsFightsLeft") > 0)
  );
}

export function totalGregCharges(countPartial: boolean): number {
  const extroPartial = get("beGregariousFightsLeft") > 0 ? 1 : 0;
  const habitatPartial = get("_monsterHabitatsFightsLeft") > 0 ? 1 : 0;

  return (
    get("beGregariousCharges") +
    (have($skill`Just the Facts`) ? 3 - get("_monsterHabitatsRecalled") : 0) +
    (countPartial ? extroPartial + habitatPartial : 0)
  );
}

export function possibleGregCrystalBall(): number {
  if (have($item`miniature crystal ball`)) {
    const ponderCount =
      CrystalBall.ponder().get($location`The Dire Warren`) ===
      globalOptions.target
        ? 1
        : 0;
    return totalGregCharges(true) + ponderCount;
  }
  return 0;
}
