// When the project's agents changed its artifacts: what their own calls did, whoever of them made them, and nothing else.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import {
	PI_WORKSPACE,
	type ThingId,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { within } from "@earendil-works/pi-roam/v1/testing";
import { openWorld, type World } from "./session-world.ts";

let w: World;
beforeEach(async () => {
	w = await openWorld();
});
afterEach(async () => {
	const errors = w?.errors ?? [];
	await w?.close();
	assert.deepEqual(errors, []);
});

/** What the scripts below share: the artifacts by their names, and the tools by short ones. */
const SHORT = `
const all = await tools.pi__things__workspace__things({});
const id = (name) => all.find((one) => one.name === name)?.thing;
const doc = (what, args) => tools["pi__markdown_documents__document__" + what](args);
const wid = (what, args) => tools["pi__html_widgets__widget__" + what](args);
const board = (what, args) => tools["pi__canvas__board__" + what](args);
const RECT = { kind: "rect", x: 0, y: 0, w: 10, h: 10 };
`;
const MAKE = `
await doc("make", { name: "Plan", markdown: "# One" });
await doc("make", { name: "Notes", markdown: "Cut the intro" });
await wid("make", { name: "Budget", html: "<p>one</p>" });
await board("make", { name: "Sketch" });
await board("draw", { board: (await board("make", { name: "Map" })).board, items: [RECT] });
`;

/** The artifacts the project has a time for, by name, once there are `count`. */
const changed = (names: ReadonlyMap<string, string>, count: number) =>
	w.withProject(async (project, ctx) => {
		const now = await until(
			project.changed!,
			(all) => Object.keys(all).length === count,
			within(`${count} changes`, ctx),
		);
		return Object.fromEntries(Object.entries(now).map(([thing, at]) => [names.get(thing) ?? thing, at]));
	});

/** What lives in the session, each thing's name by its id. */
const namesNow = () =>
	w.as(async (ctx) => {
		const list = await ctx.get(ThingsList, { workspace: w.workspace, kind: "" as never, from: "here" });
		const { rows } = await until(list.list, (now) => now.rows.length >= 6, within("the artifacts", ctx));
		return new Map(rows.map((row) => [row.thing as string, row.name]));
	});

it("notes what agents' calls change, and no call that fails or changes nothing", async () => {
	await w.start({
		main: [
			w.code(SHORT + MAKE),
			"Made.",
			w.code(`${SHORT}
const fails = async (call) => { try { await call; } catch { return; } throw new Error("it went through"); };
await fails(doc("edit", { document: id("Plan"), edits: [{ old: "absent", new: "x" }] }));
await doc("edit", { document: id("Plan"), edits: [{ old: "One", new: "Two" }, { old: "Two", new: "One" }] });
await doc("write", { document: id("Plan"), markdown: "# One" });
await wid("write", { widget: id("Budget"), html: "<p>one</p>" });
await wid("edit", { widget: id("Budget"), edits: [{ old: "one", new: "one" }] });
await wid("change_state", { widget: id("Budget"), ops: [["s", ["done"], true]] });
await board("erase", { board: id("Sketch"), items: ["gone"] });
await doc("read", { document: id("Notes") });
await sign("nothing");`),
			"Nothing.",
			w.code(`${SHORT}await spawn("Writer", "aa: go");`),
			"Started.",
			...Array.from({ length: 9 }, () => "Heard."),
		],
		aa: [
			w.code(`${SHORT}
await doc("edit", { document: id("Notes"), edits: [{ old: "intro", new: "credits" }] });
await wid("write", { widget: id("Budget"), html: "<p>two</p>" });
await board("draw", { board: id("Sketch"), items: [RECT] });`),
			"DONE.",
		],
	});
	await w.write("Make them");
	await w.upTo(1);
	const names = await namesNow();
	// Drawn on right after it was made: that is a change too.
	const first = await changed(names, 1);
	assert.deepEqual(Object.keys(first), ["Map"]);
	await w.write("Change nothing");
	await w.signed("nothing");
	await w.upTo(2);
	assert.deepEqual(await changed(names, 1), first);
	// A person's own change is nobody's news.
	await w.as(async (ctx) => {
		const [plan] = [...names].find(([, name]) => name === "Plan")!;
		const document = await ctx.get(DocumentKind.contract, { workspace: w.workspace, thing: plan as never });
		await withTicks(document, "write")!.writeText({ markdown: "# Mine" }, ctx);
	});
	const before = Date.now();
	await w.write("Have them changed");
	await w.reports(1);
	const then = await changed(names, 4);
	assert.deepEqual(Object.keys(then).sort(), ["Budget", "Map", "Notes", "Sketch"]);
	for (const name of ["Budget", "Notes", "Sketch"])
		assert.ok(then[name]! >= before && then[name]! <= Date.now(), name);
	assert.equal(then.Map, first.Map);
});

it("knows a board's item that stays as it is from one that moves", async () => {
	await w.start({
		main: [
			w.code(`${SHORT}${MAKE}`),
			"Made.",
			w.code(`${SHORT}
const { items } = await board("draw", { board: id("Sketch"), items: [RECT] });
await sign("drawn"); await until("go");
await board("change", { board: id("Sketch"), items: [{ item: items[0], x: 0, color: "ink" }] });
await sign("same"); await until("on");
await board("change", { board: id("Sketch"), items: [{ item: items[0], x: 5 }] });
await sign("moved"); await until("last");
await board("erase", { board: id("Sketch"), items });`),
			"Done.",
		],
	});
	await w.write("Make them");
	await w.upTo(1);
	const names = await namesNow();
	await w.write("Draw");
	const at = async () => (await changed(names, 2)).Sketch!;
	await w.signed("drawn");
	const drawn = await at();
	await w.go("go");
	await w.signed("same");
	assert.equal(await at(), drawn);
	await w.go("on");
	await w.signed("moved");
	const moved = await at();
	assert.ok(moved > drawn);
	await w.go("last");
	await w.upTo(2);
	assert.ok((await at()) > moved, "erased");
});

it("gives agents no tool for it, and keeps no time of what is gone", async () => {
	await w.start({
		main: [
			w.code(
				`${SHORT}${MAKE}return Object.keys(tools).filter((name) => /projects/.test(name) && /changed/i.test(name)).join() || "none";`,
			),
			"Made.",
		],
	});
	await w.write("Make them");
	await w.upTo(1);
	const { entries } = await w.view(undefined, () => true, "the conversation");
	const answer = entries.find((entry) => entry.model?.[0]?.role === "toolResult");
	assert.match(JSON.stringify(answer?.model), /none/);
	const names = await namesNow();
	const map = [...names].find(([, name]) => name === "Map")![0] as ThingId;
	await changed(names, 1);
	// Away and back again: what was only hidden would be there as before.
	const top = await w.as(async (ctx) => (await ctx.get(Workspace, { workspace: PI_WORKSPACE })).info.value.workspace);
	const move = (from: WorkspaceId, to: WorkspaceId) =>
		w.as(async (ctx) => {
			await (await ctx.get(Workspace, { workspace: to })).moveThing!({ thing: map, from }, ctx);
		});
	await move(w.workspace, top);
	await changed(names, 0);
	await move(top, w.workspace);
	await new Promise((done) => setTimeout(done, 500));
	assert.ok((await namesNow()).has(map), "it is back");
	await changed(names, 0);
});
