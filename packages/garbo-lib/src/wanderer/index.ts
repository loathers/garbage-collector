import {
  appearanceRates,
  Familiar,
  isDarkMode,
  Item,
  Location,
  Monster,
  myTotalTurnsSpent,
  print,
  totalTurnsPlayed,
} from "kolmafia";
import {
  $familiar,
  $item,
  $items,
  $location,
  $monster,
  Delayed,
  get,
  getActiveEffects,
  have,
  maxBy,
  MonodentOfTheSea,
  PeridotOfPeril,
  SourceTerminal,
  sum,
  sumNumbers,
  undelay,
} from "libram";
import { guzzlrFactory } from "./guzzlr";
import {
  addMaps,
  averageMonsterValue,
  canAdventureOrUnlock,
  canWander,
  defaultFactory,
  DraggableFight,
  ensureMapElement,
  isDraggableFight,
  unlock,
  UNPERIDOTABLE_MONSTERS,
  WandererFactory,
  WandererFactoryOptions,
  WandererLocation,
  WandererTarget,
} from "./lib";
import { lovebugsFactory } from "./lovebugs";
import { itemDropFactory } from "./itemdrop";
import { eightbitFactory } from "./eightbit";
import { gingerbreadFactory } from "./gingerbreadcity";
import { ultraRareFactory } from "./ultrarare";
import { cookbookbatQuestFactory } from "./cookbookbatquest";
import { bofaFactory } from "./bofa";
import { pearlFactory } from "./pearl";
import { yachtzeeFactory } from "./yachtzee";

export type { DraggableFight };

const wanderFactories: WandererFactory[] = [
  defaultFactory,
  itemDropFactory,
  lovebugsFactory,
  guzzlrFactory,
  eightbitFactory,
  gingerbreadFactory,
  ultraRareFactory,
  cookbookbatQuestFactory,
  bofaFactory,
  pearlFactory,
  yachtzeeFactory,
];

/**
 * Register an additional source of wander targets, alongside the built-in ones.
 * For example, a script that quests and farms on the same day can offer quest
 * zones where a wandering fight also makes quest progress.
 * @param factory Produces candidate targets for a given type of draggable fight
 */
export function addWanderFactory(factory: WandererFactory): void {
  if (!wanderFactories.includes(factory)) wanderFactories.push(factory);
}

function availableDuplicateFactor(): number {
  const canDuplicate =
    SourceTerminal.have() && SourceTerminal.duplicateUsesRemaining() > 0;
  const canMctwist = have($item`pro skateboard`) && !get("_epicMcTwistUsed");
  return 2 ** [canDuplicate, canMctwist].filter(Boolean).length;
}

function monsterValues(
  { monsterBonusValues, monsterItemValues }: ZoneData,
  duplicateFactor: number,
  {
    useDuplicate,
    useRefractedGaze,
    useFeesh,
  }: Pick<WandererLocation, "useDuplicate" | "useRefractedGaze" | "useFeesh">,
): Map<Monster, number> {
  const values = new Map(monsterBonusValues);
  const factor = useDuplicate ? duplicateFactor : 1;
  const totalItems = useRefractedGaze
    ? sumNumbers([...monsterItemValues.values()])
    : 0;
  for (const [monster, items] of monsterItemValues) {
    if (useFeesh && MonodentOfTheSea.canFishify(monster)) {
      // Some fish is copyable and gets the entire zone's drop table.
      values.set(monster, totalItems * factor);
      continue;
    }
    // Duplicate applies to the monster we fight, even when the items come from others.
    const rolls = monster.attributes.includes("NOCOPY") ? 1 : factor;
    const drops = useRefractedGaze ? totalItems - items : items;
    values.set(monster, (monsterBonusValues.get(monster) ?? 0) + drops * rolls);
  }
  return values;
}

function targetedMonsterValue(values: Map<Monster, number>): [Monster, number] {
  const availableMonsters = [...values.entries()].filter(
    ([m]) => !UNPERIDOTABLE_MONSTERS.has(m),
  );
  if (availableMonsters.length === 0) return [$monster.none, 0];
  return maxBy(availableMonsters, 1);
}

type ZoneData = {
  location: Location;
  targets: WandererTarget[];
  zoneValue: number;
  monsterBonusValues: Map<Monster, number>;
  monsterItemValues: Map<Monster, number>;
};

function updateZoneData(zoneData: ZoneData, wanderer: WandererTarget) {
  zoneData.targets.push(wanderer);
  addMaps(zoneData.monsterBonusValues, wanderer.monsterBonusValues);
  addMaps(zoneData.monsterItemValues, wanderer.monsterItemValues);
  zoneData.zoneValue += wanderer.zoneValue;
}

function bestWander(
  type: DraggableFight,
  locationSkiplist: Location[],
  nameSkiplist: string[],
  options: WandererFactoryOptions,
): WandererLocation {
  const locationValues = new Map<Location, ZoneData>();

  // Create data for zone/monster values from all factories
  for (const wanderFactory of wanderFactories) {
    const wanderTargets = wanderFactory(type, locationSkiplist, options);
    for (const wanderTarget of wanderTargets) {
      if (
        !nameSkiplist.includes(wanderTarget.name) &&
        !locationSkiplist.includes(wanderTarget.location) &&
        canWander(wanderTarget.location, type, options.underwaterAllowed)
      ) {
        const { location } = wanderTarget;

        // Retrieve existing data for location if extant
        const zoneData = ensureMapElement(locationValues, location, {
          location,
          targets: [],
          zoneValue: 0,
          monsterBonusValues: new Map<Monster, number>(),
          monsterItemValues: new Map<Monster, number>(),
        });
        updateZoneData(zoneData, wanderTarget);
      }
    }
  }

  const candidates: WandererLocation[] = [];
  const yellowRay = type === "yellow ray";
  const canRefract =
    (type === "freefight" || yellowRay) && undelay(options.canRefractedGaze);
  const duplicateFactor =
    yellowRay || canRefract ? availableDuplicateFactor() : 1;
  const canFishify = canRefract && MonodentOfTheSea.have();

  for (const [location, zone] of locationValues) {
    const { targets, zoneValue } = zone;
    const rates = appearanceRates(location, true);
    const ordinary = {
      useDuplicate: yellowRay,
      useRefractedGaze: false,
      useFeesh: false,
    };
    const values = monsterValues(zone, duplicateFactor, ordinary);
    candidates.push({
      location,
      targets,
      ...ordinary,
      peridotMonster: $monster.none,
      value: zoneValue + averageMonsterValue(values, rates),
    });

    if (PeridotOfPeril.canImperil(location)) {
      const [peridotMonster, value] = targetedMonsterValue(values);
      if (peridotMonster !== $monster.none) {
        candidates.push({
          location,
          targets,
          ...ordinary,
          peridotMonster,
          value: zoneValue + value,
        });
      }
    }

    if (!canRefract || zone.monsterItemValues.size === 0) continue;
    for (const useFeesh of canFishify ? [false, true] : [false]) {
      const refracted = {
        useDuplicate: true,
        useRefractedGaze: true,
        useFeesh,
      };
      const drops = monsterValues(zone, duplicateFactor, refracted);
      candidates.push({
        location,
        targets,
        ...refracted,
        peridotMonster: $monster.none,
        value: zoneValue + averageMonsterValue(drops, rates),
      });
    }
  }

  if (candidates.length === 0) {
    throw "Could not determine a wander target!";
  }

  return maxBy(candidates, "value");
}

/**
 * Recursively Check for zones to wander to
 * @param type type of fight we are looking for
 * @param nameSkiplist Any wanderer tasks that should be skipped because they could not be prepared
 * @param locationSkiplist Any locations that should be skipped because they could not be unlocked
 * @returns A location at which to wander
 */
function wanderWhere(
  options: WandererFactoryOptions,
  type: DraggableFight,
  nameSkiplist: string[] = [],
  locationSkiplist: Location[] = [],
): WanderResult {
  const candidate = bestWander(type, locationSkiplist, nameSkiplist, options);
  const failed = candidate.targets.filter((target) => !target.prepareTurn());

  const badLocation =
    !canAdventureOrUnlock(
      candidate.location,
      true,
      options.underwaterAllowed,
    ) ||
    !unlock(candidate.location, candidate.value) ||
    !canWander(candidate.location, type, options.underwaterAllowed)
      ? [candidate.location]
      : [];

  if (failed.length > 0 || badLocation.length > 0) {
    return wanderWhere(
      options,
      type,
      [...nameSkiplist, ...failed.map((target) => target.name)],
      [...locationSkiplist, ...badLocation],
    );
  } else {
    const targets = candidate.targets.map((t) => t.name).join("; ");
    const value = candidate.value.toFixed(2);
    const peridotPrintText =
      candidate.peridotMonster !== $monster.none
        ? `, forcing ${candidate.peridotMonster.name},`
        : "";
    const bczPrintText = candidate.useRefractedGaze
      ? `, using Refracted Gaze${candidate.useFeesh ? ` with Monodent` : ""},`
      : "";
    print(
      `Wandering at ${candidate.location}${peridotPrintText}${bczPrintText} for expected value ${value} (${targets})`,
      isDarkMode() ? "yellow" : "blue",
    );

    return {
      location: candidate.location,
      peridotMonster: candidate.peridotMonster,
      familiar: candidate.targets.find((t) => t.name.includes(`Cookbookbat`))
        ? $familiar`Cookbookbat`
        : $familiar`none`,
      useDuplicate: candidate.useDuplicate,
      useRefractedGaze: candidate.useRefractedGaze,
      useFeesh: candidate.useFeesh,
    };
  }
}
export type WanderOptions = {
  wanderer: DraggableFight;
  allowEquipment?: boolean;
};

export type WanderDetails = DraggableFight | WanderOptions;

export type WanderResult = {
  location: Location;
  peridotMonster: Monster;
  familiar: Familiar;
  useDuplicate: boolean;
  useRefractedGaze: boolean;
  useFeesh: boolean;
};

export class WandererManager {
  private unsupportedChoices = new Map<
    Location,
    Delayed<
      { [choice: number]: number | string },
      [options: WandererFactoryOptions, valueOfTurn: number]
    >
  >([
    [$location`The Spooky Forest`, { 502: 2, 505: 2 }],
    [$location`Guano Junction`, { 1427: 1 }],
    [$location`The Hidden Apartment Building`, { 780: 6, 1578: 6 }],
    [$location`The Black Forest`, { 923: 1, 924: 1 }],
    [$location`LavaCo™ Lamp Factory`, { 1091: 9 }],
    [$location`The Haunted Laboratory`, { 884: 6 }],
    [$location`The Haunted Nursery`, { 885: 6 }],
    [$location`The Haunted Storage Room`, { 886: 6 }],
    [
      $location`The Haunted Ballroom`,
      // Skip, and Choose currently playing song, or skip
      () => ({ 90: 3, 106: get("lastQuartetRequest") || 4 }),
    ],
    [$location`The Haunted Library`, { 163: 4, 888: 5, 889: 5 }],
    [$location`The Haunted Gallery`, { 89: 6, 91: 2 }],
    [$location`The Hidden Park`, { 789: 6 }],
    [
      $location`A Mob of Zeppelin Protesters`,
      { 1432: 1, 856: 2, 857: 3, 858: 2 },
    ],
    [$location`A-Boo Peak`, { 1430: 2 }],
    [$location`Sloppy Seconds Diner`, { 919: 6 }],
    [$location`VYKEA`, { 1115: 6 }],
    [
      $location`The Ice Hotel`,
      (options, valueOfTurn) => {
        const valueOfCertificates = get("_iceHotelRoomsRaided")
          ? 0
          : options.itemValue($item`Wal-Mart gift certificate`) * 3;
        return { 1116: valueOfCertificates > valueOfTurn ? 5 : 6 };
      },
    ],
    [
      $location`The Castle in the Clouds in the Sky (Basement)`,
      {
        669: 1,
        670: 4,
        671: 4,
      },
    ],
    [
      $location`The Haunted Bedroom`,
      {
        876: 1, // old leather wallet, 500 meat
        877: 1, // old coin purse, 500 meat
        878: 1, // 400-600 meat
        879: 2, // grouchy spirit
        880: 2, // a dumb 75 meat club
      },
    ],
    [$location`The Copperhead Club`, { 855: 4 }],
    [$location`The Haunted Bathroom`, { 882: 2 }], // skip; it's the towel adventure but we don't want towels
    [
      $location`The Castle in the Clouds in the Sky (Top Floor)`,
      {
        1431: 1,
        675: 4, // Go to Steampunk choice
        676: 4, // Go to Punk Rock choice
        677: 1, // Fight Steam Punk Giant
        678: 3, // Go to Steampunk choice
      },
    ],
    [
      $location`The Castle in the Clouds in the Sky (Ground Floor)`,
      {
        672: 3, // Skip
        673: 3, // Skip
        674: 3, // Skip
        1026: 3, // Skip
      },
    ],
    [$location`The Hidden Office Building`, { 786: 6 }],
    [$location`The Hidden Temple`, { 581: 3 }], // Fight clan of cave bars
    [$location`Cobb's Knob Barracks`, { 522: 2 }], // skip
    [$location`The Penultimate Fantasy Airship`, { 178: 2, 182: 1 }], // Skip, and Fight random enemy
    [$location`The Haiku Dungeon`, { 297: 3 }], // skip
    [$location`The Orcish Frat House`, { 1425: 4 }], // fight eXtreme Sports Orcs
    [$location`Madness Bakery`, { 1061: 6 }],
    [$location`The Skeleton Store`, { 1060: 5 }],
    [$location`The Overgrown Lot`, { 1062: 7 }],
    [$location`The Haunted Billiards Room`, { 1436: 2, 875: 3 }], // Hustle away from the ghost
    [$location`The Wreck of the Edgar Fitzsimmons`, { 299: 2 }], // Skip Hatch
    [$location`An Octopus's Garden`, { 298: 2 }], // Skip Garden
    [$location`Madness Reef`, { 311: 2 }], // Skip Trading scales TODO handle value trading
    [
      $location`The Dive Bar`,
      (options, valueOfTurn) => {
        return {
          309: options.itemValue($item`seaode`) > valueOfTurn ? 1 : 2,
        };
      },
    ],
    [
      $location`The Marinara Trench`,
      (options, valueOfTurn) => {
        return {
          304:
            options.itemValue($item`bubbling tempura batter`) > valueOfTurn
              ? 1
              : 2,
          305: 2, // Skip globes of deep sauce
        };
      },
    ],
  ]);
  equipment = new Map<Location, Item[]>([
    ...Location.all()
      .filter((l) => l.zone === "The 8-Bit Realm")
      .map((l): [Location, Item[]] => [l, $items`continuum transfunctioner`]),
    [
      $location`Shadow Rift (The 8-Bit Realm)`,
      $items`continuum transfunctioner`,
    ],
  ]);

  cacheKey = "";
  targets: Partial<{ [x in `${DraggableFight}:${boolean}`]: WanderResult }> =
    {};
  options: WandererFactoryOptions;

  constructor(options: WandererFactoryOptions) {
    this.options = options;
  }

  /**
   * Cached computation of optimal wanderer target; clear cache with the `.clear()` method.
   */
  getTarget(wanderer: WanderDetails): WanderResult {
    const { draggableFight, options } = isDraggableFight(wanderer)
      ? { draggableFight: wanderer, options: {} }
      : { draggableFight: wanderer.wanderer, options: wanderer };
    const { allowEquipment = false } = options;
    const newKey = `${myTotalTurnsSpent()};${totalTurnsPlayed()};${get(
      "familiarSweat",
    )}`;
    if (this.cacheKey !== newKey) this.clear();
    this.cacheKey = newKey;

    return (this.targets[`${draggableFight}:${allowEquipment}`] ??=
      this.resolveTarget(wanderer));
  }

  /**
   * Uncached computation of optimal wanderer target.
   */
  resolveTarget(wanderer: WanderDetails): WanderResult {
    const { wanderer: draggableFight, allowEquipment = false } =
      isDraggableFight(wanderer) ? { wanderer } : wanderer;

    return wanderWhere(
      this.options,
      draggableFight,
      [],
      allowEquipment ? [] : [...this.equipment.keys()],
    );
  }

  getChoices(
    target: WanderDetails | Location | WanderResult,
    takeTurnForProfit = this.options.takeTurnForProfit,
  ): {
    [choice: number]: string | number;
  } {
    // A resolved target keeps Peridot choices tied to the same monster the
    // outfit was built for, even if preparing that outfit changes game state.
    const { location, peridotMonster } =
      target instanceof Location
        ? { location: target, peridotMonster: $monster.none }
        : typeof target === "object" && "location" in target
          ? target
          : this.getTarget(target);
    const valueOfTurn = takeTurnForProfit
      ? (this.options.valueOfAdventure ?? 0) +
        sum(getActiveEffects(), (e) => this.options.effectValue(e, 1))
      : Infinity;
    const baseChoices = this.unsupportedChoices.get(location) ?? {};
    if (peridotMonster !== $monster.none) {
      const peridotChoice = PeridotOfPeril.getChoiceObject(peridotMonster);
      const newChoices = Object.assign(peridotChoice, baseChoices);
      return undelay(newChoices, this.options, valueOfTurn);
    }
    return undelay(baseChoices, this.options, valueOfTurn);
  }

  clear(): void {
    this.targets = {};
  }

  getEquipment(wanderer: Location | WanderDetails): Item[] {
    return (
      this.equipment.get(
        wanderer instanceof Location
          ? wanderer
          : this.getTarget(wanderer).location,
      ) ?? []
    );
  }

  peridotMonster(wanderer: WanderDetails): Monster {
    return this.getTarget(wanderer).peridotMonster;
  }

  getFamiliar(wanderer: WanderDetails): Familiar {
    return this.getTarget(wanderer).familiar;
  }
}
