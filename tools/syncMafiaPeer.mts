import { readFileSync, writeFileSync } from "node:fs";

// yarn up updates dependencies and devDependencies, but skips peerDependencies.
const path = new URL("../packages/garbo-lib/package.json", import.meta.url);
const manifest = JSON.parse(readFileSync(path, "utf8"));
manifest.peerDependencies.kolmafia = manifest.devDependencies.kolmafia;
writeFileSync(path, JSON.stringify(manifest, null, 2) + "\n");
