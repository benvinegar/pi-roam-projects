// Which artifacts stand above the threads, two rows of them at most, in which order, and what of them is new.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { EpochMs, ThingId } from "@earendil-works/pi-roam/v1";
import type { Pin } from "../contract.ts";
import { byLastChange, firstArtifacts, inOrder, lastChange, markOf } from "../src/shared/artifacts.ts";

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

const made = (row: string, touchedAt: number) => ({ row, touchedAt: touchedAt as EpochMs });
const changed = { a: 50 as EpochMs, b: 5 as EpochMs };

it("dates an artifact by its last change, and puts the latest first", () => {
	const all = [made("c", 30), made("b", 20), made("a", 10)];
	assert.deepEqual(
		all.map((row) => lastChange(row, changed)),
		[30, 20, 50],
	);
	assert.deepEqual(
		byLastChange(all, changed).map(({ row }) => row),
		["a", "c", "b"],
	);
});

it("keeps an order it is given, what is new to it last", () => {
	const all = rows("new", "c", "b", "a");
	assert.deepEqual(
		inOrder(all, ["a", "gone", "b", "c"]).map(({ row }) => row),
		["a", "b", "c", "new"],
	);
});

it("calls new what was never opened, updated what changed since it was", () => {
	const a = made("a", 10);
	assert.equal(markOf(a, changed, undefined, 0), "new", "new wins, though it changed as well");
	assert.equal(markOf(a, changed, 10, 0), "updated");
	assert.equal(markOf(a, changed, 50, 0), undefined);
	assert.equal(markOf(a, {}, 10, 0), undefined);
});

it("counts what was there long before the first look as seen, until it changes", () => {
	const a = made("a", 10);
	assert.equal(markOf(a, {}, undefined, 20), undefined);
	assert.equal(markOf(a, changed, undefined, 20), "updated");
	assert.equal(markOf(a, changed, undefined, 60), undefined);
});
