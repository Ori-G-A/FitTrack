import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Spec 018 FR-001: versiones mínimas sin avisos de seguridad publicados.
const FLOORS = { vite: "6.4.6", undici: "8.12.2", parse5: "8.1.1" };
const SEMVER6_FLOOR = "6.3.2";

const parts = (version) => version.split(".").map(Number);
const atLeast = (version, floor) => {
  const [a, b] = [parts(version), parts(floor)];
  for (let i = 0; i < 3; i += 1) if (a[i] !== b[i]) return a[i] > b[i];
  return true;
};

const resolvedVersions = async (name) => {
  const lock = await readFile(new URL("../pnpm-lock.yaml", import.meta.url), "utf8");
  const pattern = new RegExp(`^  '?${name.replace("/", "\\/")}@(\\d+\\.\\d+\\.\\d+)[(':]`, "gm");
  return [...new Set([...lock.matchAll(pattern)].map((match) => match[1]))];
};

for (const [name, floor] of Object.entries(FLOORS)) {
  test(`018 FR-001: ${name} resuelve ${floor} o posterior`, async () => {
    const versions = await resolvedVersions(name);
    assert.ok(versions.length > 0, `${name} no aparece en el lockfile`);
    for (const version of versions) assert.ok(atLeast(version, floor), `${name}@${version} < ${floor}`);
  });
}

test(`018 FR-001: semver 6 resuelve ${SEMVER6_FLOOR} o posterior`, async () => {
  const versions = (await resolvedVersions("semver")).filter((version) => version.startsWith("6."));
  for (const version of versions) assert.ok(atLeast(version, SEMVER6_FLOOR), `semver@${version} < ${SEMVER6_FLOOR}`);
});
