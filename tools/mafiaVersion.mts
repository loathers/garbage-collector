import assert from "node:assert/strict";
import { createRequire } from "node:module";
import semver from "semver";

const require = createRequire(import.meta.url);
const range: string = require("../packages/garbo/package.json").dependencies
  .kolmafia;
const minimum = semver.minVersion(range);
assert(minimum && minimum.minor > 0, `Invalid Garbo kolmafia range: ${range}`);

// KoLmafia publishes typings as <generator version>.<Mafia revision>.0.
export const mafiaRevision = minimum.minor;

for (const workspace of ["garbo", "garbo-choice", "garbo-lib"]) {
  const fromWorkspace = createRequire(
    new URL(`../packages/${workspace}/package.json`, import.meta.url),
  );
  const { dependencies, devDependencies, peerDependencies } =
    fromWorkspace("./package.json");
  const declared = dependencies?.kolmafia ?? devDependencies?.kolmafia;
  assert.equal(
    declared,
    range,
    `${workspace} declares kolmafia ${declared}, expected ${range}. Run yarn bump-mafia.`,
  );
  if (workspace === "garbo-lib") {
    assert.equal(
      peerDependencies?.kolmafia,
      range,
      `garbo-lib must declare kolmafia ${range} as a peer. Run yarn bump-mafia.`,
    );
  }

  // Yarn checks peers against the installed version, which can be newer
  // than the oldest revision we tell players they can run.
  for (const name of ["libram", "grimoire-kolmafia"]) {
    if (!dependencies?.[name] && !devDependencies?.[name]) continue;
    const peer = fromWorkspace(`${name}/package.json`).peerDependencies
      ?.kolmafia;
    assert(
      !peer || semver.satisfies(minimum, peer),
      `${workspace}'s ${name} requires kolmafia ${peer}, but Garbo supports ${minimum}. Run yarn bump-mafia.`,
    );
  }
}
