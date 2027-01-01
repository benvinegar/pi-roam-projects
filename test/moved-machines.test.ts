// An update that changed where machines are ticked, and how an orchestrator works, costs no orchestrator its provider's prompt cache: what it was told
// before stays, and the new place comes as news, once. With real workers and scripted models.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import type { Message } from "@earendil-works/pi-roam/v1/worker";
import { MACHINES_AT, MACHINES_WERE_AT } from "../src/agents/places.ts";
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

const news = (messages: readonly Message[]) =>
	messages.flatMap((message) => {
		const text = message.role === "system" || message.role === "assistant" ? "" : JSON.stringify(message.content);
		return text.includes("The project changed since") ? [text] : [];
	});

it("tells a running orchestrator once what a newer version says, and changes nothing it was told", async () => {
	const file = join(w.dir, "src/agents/places.ts");
	const code = await readFile(file, "utf8");
	assert.ok(code.includes(MACHINES_AT));
	// The plugin as it was: it names the old place.
	await writeFile(file, code.replace(MACHINES_AT, MACHINES_WERE_AT));
	const prompt = join(w.dir, "src/agents/prompt.ts");
	const words = await readFile(prompt, "utf8");
	await writeFile(prompt, words.replace("- Settle a thread on every report", "- Look at every report"));
	await w.restart();
	await w.start({ main: Array.from({ length: 5 }, () => "Fine.") });
	await w.write("One");
	await w.upTo(1);
	await writeFile(file, code);
	await writeFile(prompt, words);
	await w.restart();
	await w.write("Two");
	await w.upTo(2);
	await w.write("Three");
	await w.upTo(3);

	const requests = await w.requests("main");
	const [first] = requests[0]!;
	assert.ok(first?.role === "system" && first.sections!.project!.includes(MACHINES_WERE_AT));
	const told = news(requests.at(-1)!);
	assert.equal(told.length, 1, "once");
	assert.ok(told[0]!.includes(MACHINES_AT));
	assert.ok(told[0]!.includes("Settle a thread on every report"), "with what else a newer version says");
	for (const wire of WIRES) {
		let before = await partsOf(wire, requests[0]!);
		for (const request of requests.slice(1)) {
			const now = await partsOf(wire, request);
			assert.deepEqual(now.slice(0, before.length), before, JSON.stringify(wire));
			before = now;
		}
	}
});
