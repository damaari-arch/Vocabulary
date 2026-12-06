import assert from "node:assert/strict";
import { normalizeWord, mergeUniqueCards, scheduleReview, buildSession, parsePastedWords, calculateProgress, makeBusinessExample } from "./logic.js";

assert.equal(normalizeWord("  New   York "), "new york");
const dedupe = mergeUniqueCards([{ id: "1", word: "Alpha" }], [{ word: " alpha " }, { word: "Beta" }]);
assert.equal(dedupe.added.length, 1); assert.equal(dedupe.skipped.length, 1);
const base = { id: "1", word: "alpha", stage: 0, lapses: 0 };
assert.equal(scheduleReview(base, "again", new Date("2026-01-01T00:00:00Z")).dueAt, "2026-01-01T00:10:00.000Z");
assert.equal(scheduleReview(base, "good", new Date("2026-01-01T00:00:00Z")).stage, 1);
assert.equal(scheduleReview(base, "easy", new Date("2026-01-01T00:00:00Z")).stage, 2);
assert.equal(buildSession([{ ...base, dueAt: "2025-01-01T00:00:00Z" }, { id: "2", word: "later", dueAt: "2027-01-01T00:00:00Z" }], 25, new Date("2026-01-01T00:00:00Z")).length, 1);
assert.deepEqual(parsePastedWords("one, two\nthree").map((item) => item.word), ["one", "two", "three"]);
assert.equal(calculateProgress([{ ...base, stage: 5, dueAt: "2025-01-01T00:00:00Z" }], [], new Date("2026-01-01T00:00:00Z")).mastered, 1);
assert.ok(makeBusinessExample("alpha", "the first item").includes("planning meeting"));
console.log("All logic tests passed.");
