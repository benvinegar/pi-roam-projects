// Choosing which models threads run on, behind the gear, and a thread's model on its card: in the real app, with real
// workers and scripted models. `PROJECTS_SHOTS=<folder>` keeps screenshots.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { DESKTOP, type OpenedPage, openPage, owner, PHONE, within } from "@earendil-works/pi-roam/v1/testing";
import type { ThreadModels } from "../contract.ts";
import { knownConflicts } from "./card-conflicts.ts";
import { openWorld, type World } from "./session-world.ts";

let w: World | undefined;
let page: OpenedPage | undefined;
afterEach(async () => {
	try {
		// The page checks its errors as it closes, and stops the server.
		await page?.close(context);
	} finally {
		page = undefined;
		await w?.close();
		w = undefined;
	}
});

const SHOTS = process.env.PROJECTS_SHOTS;
const MODELS = "[data-projects-models]";
const choice = (choose: string) => `[data-projects-models-choice="${choose}"]`;

it("lists models for threads, says which can't be had, and shows a thread's on its card", async () => {
	w = await openWorld(async (plugins) => {
		page = await openPage(
			{
				plugins,
				as: owner,
				viewport: DESKTOP,
				colorScheme: "dark",
				ownServer: "the case builds its own copy",
				idleMs: 60_000,
			},
			context,
		);
		return page.server;
	});
	const world = w;
	const { browser } = page!;
	await knownConflicts(browser);
	const shot = async (name: string) => {
		if (SHOTS === undefined) return;
		await new Promise((done) => setTimeout(done, 400));
		await browser.screenshot(join(SHOTS, `models-${name}.png`));
	};
	const stored = (done: (now: ThreadModels) => boolean) =>
		world.withProject((project, ctx) => until(project.threadModels!, done, within("the choice", ctx)));
	const text = () => browser.text(MODELS);
	const pick = async (name: string) => {
		await browser.click("[data-projects-add-model]");
		await browser.wait("document.querySelector('[data-projects-offer]') !== null");
		await browser.evaluate(
			`[...document.querySelectorAll('[data-projects-offer]')].find((e) => e.textContent === ${JSON.stringify(name)}).setAttribute('data-test', '')`,
		);
		await browser.settled("[data-projects-offer][data-test]");
		await browser.click("[data-projects-offer][data-test]");
		await browser.wait("document.querySelector('[data-projects-offer]') === null");
	};

	await world.start({
		main: [world.code('await spawn("Clips", "clips: go");'), "Started.", "Heard."],
		clips: ["Cut."],
	});
	const second = await world.addProvider("Second");
	await page!.open(world.path);
	await browser.settled('[data-coding-session] [contenteditable="true"]');
	await browser.click("[data-projects-gear]");
	await browser.settled(choice("same"));
	await browser.wait(`document.querySelector('${choice("same")}').getAttribute('aria-checked') === 'true'`);
	assert.equal(await browser.evaluate("document.querySelector('[data-projects-add-model]')"), null);
	await shot("1-same");

	await browser.click(choice("any"));
	await stored(({ choose }) => choose === "any");
	await shot("2-any");

	await browser.click(choice("only"));
	await browser.settled("[data-projects-models-none]");
	await shot("3-empty");
	await pick("faux-thinking Second");
	await stored(({ choose, only }) => choose === "only" && only.length === 1);
	await browser.wait("document.querySelector('[data-projects-models-none]') === null");
	// Both providers have one of that name, so the row says whose it is, and never by an id.
	await browser.wait(`document.querySelector('${MODELS}').textContent.includes('faux-thinkingSecond')`);
	assert.ok(!(await text()).includes(second));
	await pick("faux-1 Faux");
	await stored(({ only }) => only.length === 2);
	await shot("4-two");

	await world.removeProvider(second);
	await browser.wait(`document.querySelector('${MODELS}').textContent.includes('faux-thinkingNot available')`);
	await shot("5-gone");
	// The name is no longer two models'.
	assert.doesNotMatch(await text(), /faux-1Faux/);
	await browser.size(PHONE);
	await browser.evaluate(
		"[...document.querySelectorAll('[role=\"tab\"]')].find((e) => e.textContent.includes('Project')).click()",
	);
	await browser.settled(choice("only"));
	assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
	await shot("6-phone");
	await browser.click('[data-projects-listed-model="faux-1"] button');
	await browser.settled("[data-projects-models-none]");
	await browser.click('[data-projects-listed-model="faux-thinking"] button');
	await stored(({ only }) => only.length === 0);
	await browser.click(choice("same"));
	await stored(({ choose }) => choose === "same");
	await browser.size(DESKTOP);

	await world.write("Make a film");
	await world.rests("Clips", 1);
	const link = "[data-projects-thread-link]";
	await browser.settled(link);
	const { x, y, width, height } = await browser.box(link);
	await browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + width / 2, y: y + height / 2 });
	await browser.wait("document.querySelector('[data-projects-thread-card] [data-projects-thread-model]') !== null");
	assert.equal(await browser.text("[data-projects-thread-card] [data-projects-thread-model]"), "faux-1");
	await shot("7-card");
	assert.deepEqual(browser.errors, []);
});
