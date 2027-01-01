// The models a person allows threads, kept to by the orchestrator and the threads themselves, whichever of Pi's tools
// they use; and how a change of them reaches an orchestrator at work. With real workers and scripted models.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import type { ModelId, ProviderId } from "@earendil-works/pi-roam/v1/providers";
import type { Message } from "@earendil-works/pi-roam/v1/worker";
import { openWorld, type World } from "./session-world.ts";
import { partsOf, WIRES } from "./wire.ts";

let w: World;
beforeEach(async () => {
	w = await openWorld();
});
afterEach(async () => {
	const errors = w?.errors ?? [];
	await w?.close();
	assert.deepEqual(errors, []);
});

const listed = (provider: ProviderId, model = "faux-1") => ({ provider, model: model as ModelId, name: model });
/** A script's code that makes a call and returns what came of it, `ok` or the refusal; models are named by `signed` files. */
const TRY = `const model = async (name, id = "faux-1", thinking = "off") => ({ provider: (await tools.bash({ command: "cat BASE/" + name })).output.trim(), model: id, thinking });
const attempt = (call) => call.then(() => "ok", (error) => String(error));
const configure = (args) => attempt(tools.pi__sessions__session__configure(args));
const update = (args) => attempt(tools.pi__subagents__tools__update(args));
const start = (args) => attempt(tools.pi__subagents__tools__spawn(args));`;
const trying = (body: string) => w.code(`${TRY.replace("BASE", w.base)}\n${body}`);

/** The last thing a conversation's script returned. */
const returned = async (key: string) => {
	const last = (await w.requests(key)).at(-1)!.findLast(({ role }) => role === "toolResult") as Message;
	return JSON.stringify(last.content);
};
const write = async (name: string, text: string) => {
	const { writeFile } = await import("node:fs/promises");
	await writeFile(`${w.base}/${name}`, text);
};
/** What the orchestrator has of the models: its first section, and the news after it. */
const told = async () => {
	const messages = (await w.requests("main")).at(-1)!;
	const [first, ...rest] = messages;
	assert.ok(first?.role === "system");
	return { section: first.sections!.project!, news: JSON.stringify(rest.filter(({ role }) => role !== "assistant")) };
};
const settle = () => new Promise((done) => setTimeout(done, 700));

it("keeps every thread to the listed models, whoever asks and with whichever tool", async () => {
	await w.start({
		main: [
			trying(`return [await start({ name: "Left out", task: "other: go" }),
				await start({ name: "Not listed", task: "other: go", model: await model("first") }),
				await start({ name: "Listed", task: "clips: go", model: await model("second") })].join(" | ");`),
			"Started.",
			"Heard.",
			trying(`return [await update({ name: "Listed", model: null }),
				await update({ name: "Listed", model: await model("first") }),
				await update({ name: "Listed", model: await model("second", "faux-thinking", "high") })].join(" | ");`),
			"Changed.",
			trying('return await configure({ model: await model("first", "faux-thinking", "low") });'),
			"My own is mine to change.",
		],
		clips: [
			trying(`return [await configure({ model: await model("first") }),
				await configure({ model: null }).catch(String),
				await configure({ thinking: "off" }),
				await configure({ model: await model("second", "faux-thinking", "low") }),
				await configure({ model: await model("second") })].join(" | ");`),
			"Cut.",
		],
		other: ["Never."],
	});
	const second = await w.addProvider("Second");
	await write("first", w.provider);
	await write("second", second);
	await w.withProject(async (project, ctx) => {
		await project.setThreadModels!({ choose: "only", add: listed(second) }, ctx);
		await project.setThreadModels!({ add: listed(second, "faux-thinking") }, ctx);
	});
	await settle();
	await w.write("Make a film");
	await w.rests("Listed", 1);
	await w.reports(1);
	const starts = (await w.requests("main"))[1]!.findLast(({ role }) => role === "toolResult") as Message;
	assert.match(
		JSON.stringify(starts.content),
		/blocked: projects: the person chose[\s\S]* \| [\s\S]*blocked: projects: the person chose[\s\S]* \| ok/,
	);
	const own = (await returned("clips")).split(" | ");
	assert.match(own[0]!, /blocked: projects: the person chose the models/, "a thread can't move itself off the list");
	assert.notEqual(own[1], "ok");
	assert.equal(own[2], "ok", "its thinking level is its own");
	assert.equal(own[3], "ok");
	assert.match(own[4]!, /^ok/);

	await w.write("Another model for it");
	await w.upTo(3);
	assert.match(await returned("main"), /blocked[\s\S]* \| [\s\S]*blocked[\s\S]* \| ok/);
	assert.deepEqual(await w.runsOn("Listed"), { provider: second, model: "faux-thinking", thinking: "high" });
	await w.write("And you");
	await w.upTo(4);
	assert.match(await returned("main"), /ok/);
});

it("tells an orchestrator at work of each change as news, and of no model that is gone", async () => {
	await w.start({ main: Array.from({ length: 9 }, () => "Fine.") });
	const second = await w.addProvider("Second");
	const say = async (text: string, count: number) => {
		await settle();
		await w.write(text);
		await w.upTo(count);
		return told();
	};
	const first = await say("One", 1);
	assert.doesNotMatch(first.section, /choose the model|chose the models/, "untouched, it reads as before");

	await w.withProject((project, ctx) => project.setThreadModels!({ choose: "any" }, ctx));
	const any = await say("Two", 2);
	assert.equal(any.section, first.section);
	assert.match(any.news, /lets you choose the model of each thread/);

	await w.withProject((project, ctx) => project.setThreadModels!({ choose: "only", add: listed(second) }, ctx));
	const only = await say("Three", 3);
	assert.ok(only.news.includes(second));

	await w.removeProvider(second);
	const gone = await say("Four", 4);
	assert.match(gone.news, /none of them is on offer now/);

	await w.withProject((project, ctx) => project.setThreadModels!({ choose: "same" }, ctx));
	const same = await say("Five", 5);
	assert.equal(same.section, first.section);
	assert.match(same.news, /start on yours again/);

	// What a provider was sent before stays byte for byte.
	const requests = await w.requests("main");
	for (const wire of WIRES) {
		let before = await partsOf(wire, requests[0]!);
		for (const request of requests.slice(1)) {
			const now = await partsOf(wire, request);
			assert.deepEqual(now.slice(0, before.length), before, JSON.stringify(wire));
			before = now;
		}
	}
});
