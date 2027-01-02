// The automations of another plugin as the panel lists them, whatever that plugin says of one.
import assert from "node:assert/strict";
import { it } from "node:test";
import { AUTOMATION, automationsIn, whenWords } from "../src/shared/automations.ts";

const row = (name: string, summary: unknown, kind: string = AUTOMATION) =>
	({ row: `id-${name}`, kind, name, summary }) as never;
const NOW = Date.parse("2027-01-04T15:00:00Z");

it("lists the next to run first, then the paused and the done, and nothing of another kind", () => {
	const all = automationsIn([
		row("done", { phase: "done", rank: 2, once: true, failed: false }),
		row("late", { phase: "waiting", rank: 0, nextAt: NOW + 9, once: false, failed: true }),
		row("note", null, "pi.markdown-documents.document"),
		row("paused", { phase: "paused", rank: 1, once: false, failed: false }),
		row("soon", { phase: "waiting", rank: 0, nextAt: NOW + 5, once: false, failed: false }),
	]);
	assert.deepEqual(
		all.map(({ name, phase, next, failed }) => [name, phase, next, failed]),
		[
			["soon", "waiting", NOW + 5, false],
			["late", "waiting", NOW + 9, true],
			["paused", "paused", undefined, false],
			["done", "done", undefined, false],
		],
	);
});

it("keeps to the name where a version says something else, or nothing", () => {
	const odd = [
		null,
		undefined,
		{},
		{ phase: "asleep", nextAt: NOW },
		{ phase: 3, nextAt: "soon", failed: "no" },
		{ phase: "waiting", nextAt: { at: NOW } },
		{ phase: "waiting", nextAt: Number.POSITIVE_INFINITY },
		{ phase: "waiting", nextAt: 9e15 },
		{ phase: "waiting", nextAt: 0 },
	];
	for (const summary of odd) {
		const [one] = automationsIn([row("x", summary)]);
		assert.deepEqual([one!.name, one!.next, one!.failed], ["x", undefined, false], JSON.stringify(summary));
	}
});

it("says when the next run is, by the reader's clock and in their language", () => {
	const at = (iso: string, locale = "en", zone = "America/Toronto") => whenWords(Date.parse(iso), NOW, locale, zone);
	assert.equal(at("2027-01-04T17:05:00Z"), "12:05");
	assert.equal(at("2027-01-05T14:00:00Z"), "tomorrow, 09:00");
	assert.equal(at("2027-01-05T14:00:00Z", "de"), "morgen, 09:00");
	assert.equal(at("2027-01-05T04:30:00Z"), "23:30", "still today there");
	assert.equal(at("2027-01-08T14:00:00Z"), "Friday, 09:00");
	assert.equal(at("2027-01-11T14:00:00Z"), "Jan 11, 09:00", "no Monday for the next one");
	assert.equal(at("2027-01-03T14:00:00Z"), "Jan 3, 09:00", "overdue");
});
