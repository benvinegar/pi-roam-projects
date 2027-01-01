// Which artifacts stand above the threads, two rows of them at most.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { ThingId } from "@earendil-works/pi-roam/v1";
import type { Pin } from "../contract.ts";
import { firstArtifacts } from "../src/shared/artifacts.ts";

const rows = (...names: string[]) => names.map((row) => ({ row }));
const pin = (thing: string): Pin => ({ kind: "thing", thing: thing as ThingId, name: thing });
const first = (columns: number, pins: readonly Pin[], ...names: string[]) =>
	firstArtifacts(rows(...names), pins, columns).map(({ row }) => row);

it("shows the newest, as many as two rows hold", () => {
	assert.deepEqual(first(2, [], "f", "e", "d", "c", "b", "a"), ["f", "e", "d", "c"]);
	assert.deepEqual(first(3, [], "b", "a"), ["b", "a"]);
});

it("puts pinned ones first, the newest pin before the others", () => {
	assert.deepEqual(first(2, [pin("a"), pin("c")], "f", "e", "d", "c", "b", "a"), ["c", "a", "f", "e"]);
	assert.deepEqual(first(3, [pin("a")], "c", "b", "a"), ["a", "c", "b"]);
});

it("leaves a row to the newest, however many are pinned", () => {
	const pins = ["a", "b", "c", "d"].map(pin);
	assert.deepEqual(first(2, pins, "f", "e", "d", "c", "b", "a"), ["d", "c", "f", "e"]);
});

it("passes over pinned files, and artifacts that are gone", () => {
	const file: Pin = { kind: "file", file: { machine: "m1", path: "/w/a.md" } as never };
	assert.deepEqual(first(1, [file, pin("gone")], "b", "a"), ["b", "a"]);
});
