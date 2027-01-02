// Where a thread stands, as the orchestrator and the thread say it, with real workers and scripted models, and no page.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { until } from "@earendil-works/pi-roam/v1";
import { within } from "@earendil-works/pi-roam/v1/testing";
import { finals, openWorld, type World } from "./session-world.ts";

let w: World;
beforeEach(async () => {
	w = await openWorld();
});
afterEach(async () => {
	const errors = w?.errors ?? [];
	await w?.close();
	assert.deepEqual(errors, []);
});

/** Waits until the project has thread `name` so; `settled`: an open pull request alone makes it no review. */
const stands = async (name: string, status: string | undefined, settled: boolean, line: string) => {
	const thread = await w.thread(name);
	await w.withProject(async (project, ctx) => {
		const is = `${name}: ${status}, ${settled}, ${line}`;
		await until(project.outputs!, (all) => all[thread]?.status === status, within(is, ctx));
		await until(project.settled!, (all) => (all[thread] !== undefined) === settled, within(is, ctx));
		await until(project.notes!, (all) => all[thread]?.line === line, within(is, ctx));
	});
};
const note = (args: object) => `await tools.benv__projects__project__note(${JSON.stringify(args)});`;
/** A call that must fail, its words as the script's answer. */
const refused = (args: object) =>
	`try { ${note(args)} throw new Error("was let through"); } catch (error) { await tools.benv__projects__project__remember({ line: String(error) }); }`;

it("lets the orchestrator say where a thread stands, until the thread gets new work", async () => {
	await w.start({
		main: [
			w.code('await spawn("Clips", "aa: go");'),
			"Started.",
			"Heard.",
			w.code(note({ thread: "Clips", status: "idle", line: "Three clips, in the film now" })),
			"Settled.",
			w.code(note({ thread: "Clips", status: "waiting" })),
			"On hold.",
			...Array.from({ length: 9 }, () => "Heard."),
		],
		aa: [
			w.code(note({ line: "Three clips to look at", status: "ready" })),
			"CLIPS READY.",
			w.code('await sign("began"); await until("go");'),
			"CLIPS ARE BLUE.",
			w.code(note({ line: "Blue clips to look at", status: "ready" })),
			"LOOK AT THEM.",
		],
	});
	await w.write("Make a film");
	await w.reports(1);
	await stands("Clips", "ready", false, "Three clips to look at");
	// The report comes with how the thread stands, and asks to settle it.
	const told = (await w.all()).filter(({ from }) => from === "heard");
	assert.equal(told.length, 1);
	assert.match(
		told[0]!.text,
		/^Thread "Clips" reports next\. It says it is ready.*Settle it before you end your turn\.$/,
	);
	await w.upTo(2);
	await w.write("I saw them");
	await stands("Clips", undefined, true, "Three clips, in the film now");
	await w.write("Wait with them");
	await stands("Clips", "waiting", false, "Three clips, in the film now");
	// New work: what was said of the old holds no more, from its start.
	await w.write("Make them blue", "Clips");
	await stands("Clips", undefined, false, "Three clips, in the film now");
	await w.go("go");
	await w.reports(2);
	await stands("Clips", undefined, false, "Three clips, in the film now");
	await w.write("Say when I should look", "Clips");
	await w.reports(3);
	await stands("Clips", "ready", false, "Blue clips to look at");
});

it("keeps a thread to its own state, and the orchestrator to threads that are open", async () => {
	await w.start({
		main: [
			w.code('await spawn("Clips", "aa: go");'),
			"Started.",
			"Heard.",
			w.code(
				[
					refused({ thread: "Nobody", status: "idle" }),
					refused({ thread: "Clips", line: "No status" }),
					refused({ thread: "Clips", status: "idle", done: 1 }),
				].join("\n"),
			),
			"Tried.",
		],
		aa: [
			w.code(
				[
					note({ line: "Mine", status: "ready" }),
					refused({ thread: "Clips", status: "idle" }),
					'await send("main", "Is that all?");',
				].join("\n"),
			),
			"READY.",
		],
	});
	await w.write("Make a film");
	await w.rests("Clips", 1);
	await stands("Clips", "ready", false, "Mine");
	await w.upTo(2);
	await w.write("Try it");
	await w.withProject(async (project, ctx) => {
		const memory = (await until(
			project.memory!,
			(text) => text.split("\n").length >= 4,
			within("what was refused", ctx),
		)) as string;
		assert.match(memory, /only the main agent says where another thread stands/);
		assert.match(memory, /there is no thread "Nobody"/);
		assert.equal(memory.match(/give its `status`/g)?.length, 2, memory);
		assert.doesNotMatch(memory, /was let through/);
	});
	await stands("Clips", "ready", false, "Mine");
});

it("changes the list in the turn a report starts, where the orchestrator settles the thread", async () => {
	await w.start({
		main: [
			w.code('await spawn("Clips", "aa: go");'),
			"Started.",
			// Whatever answer the report joins or starts, the one after the first word of it settles the thread.
			w.code(`await until("reported"); ${note({ thread: "Clips", status: "idle" })}`),
			...Array.from({ length: 9 }, () => "Settled it."),
		],
		aa: [w.code(`await until("go"); ${note({ line: "Three clips are done", status: "ready" })}`), "CLIPS READY."],
	});
	await w.write("Make a film");
	await w.view(undefined, (view) => finals(view).length === 1, "the thread started");
	await w.go("go");
	await stands("Clips", "ready", false, "Three clips are done");
	await w.go("reported");
	await stands("Clips", undefined, true, "Three clips are done");
	assert.equal((await w.reports(1)).length, 1);
});

it("brings a settled thread back with a new pull request, and tells the orchestrator of it", async () => {
	const pull = (number: number) => `https://github.com/acme/films/pull/${number}`;
	await w.start({
		main: [
			w.code('await spawn("Clips", "aa: go");'),
			"Started.",
			"Heard.",
			w.code(note({ thread: "Clips", status: "idle" })),
			...Array.from({ length: 9 }, () => "Heard."),
		],
		aa: [
			w.code(note({ line: "Clips are in", pull_request: pull(7) })),
			"CLIPS.",
			w.code(note({ line: "Titles are in", pull_request: pull(8) })),
			"TITLES.",
			w.code(note({ line: "Nothing to see", pull_request: pull(9), status: "idle" })),
			"CREDITS.",
		],
	});
	const reminders = async () => (await w.all()).filter(({ from }) => from === "heard").map(({ text }) => text);
	await w.write("Make a film");
	await w.reports(1);
	await w.upTo(2);
	await w.write("I saw them");
	await stands("Clips", undefined, true, "Clips are in");
	await w.write("Add titles", "Clips");
	await w.reports(2);
	await stands("Clips", undefined, false, "Titles are in");
	// GitHub wasn't asked about it yet.
	assert.match((await reminders()).at(-1)!, /Thread "Clips" reports next\. It has an open pull request/);
	// What a thread says of itself along with a pull request is said of that one too.
	await w.write("Add credits", "Clips");
	await w.reports(3);
	await stands("Clips", undefined, true, "Nothing to see");
});
