// "New" and "Updated" on the project's artifacts, above the threads and on the screen with all, in the real app: what
// agents change comes to the front, but never moves away under a pointer. `PROJECTS_SHOTS=<folder>` keeps screenshots.
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, ThingsList, until } from "@earendil-works/pi-roam/v1";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { DESKTOP, type OpenedPage, openPage, owner, PHONE, within } from "@earendil-works/pi-roam/v1/testing";
import { knownConflicts } from "./card-conflicts.ts";
import { openWorld, type World } from "./session-world.ts";

let w: World | undefined;
let page: OpenedPage | undefined;
afterEach(async () => {
	try {
		await page?.close(context);
	} finally {
		page = undefined;
		await w?.close();
		w = undefined;
	}
});

const CARD = "[data-projects-artifact]";
const ROW = "[data-projects-artifact-row]";
const ALL = "[data-projects-all-artifacts]";

/** Each of `selector`'s artifacts: its name, and its mark where it has one. */
const marks = (selector: string) =>
	page!.browser.evaluate<readonly string[]>(
		`[...document.querySelectorAll('${selector}')].map((e) => [e.title, e.querySelector("[data-projects-artifact-mark]")?.textContent].filter(Boolean).join(": "))`,
	);
const shows = async (selector: string, ...expected: string[]) => {
	const end = Date.now() + 10_000;
	while (JSON.stringify(await marks(selector)) !== JSON.stringify(expected) && Date.now() < end) await pause(50);
	assert.deepEqual(await marks(selector), expected);
};
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const shot = async (name: string) => {
	const folder = process.env.PROJECTS_SHOTS;
	if (folder === undefined) return;
	await pause(600);
	await page!.browser.screenshot(`${folder}/${name}.png`);
};
const point = (x: number, y: number) => page!.browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
const pointAt = async (selector: string) => {
	const at = await page!.browser.evaluate<{ readonly x: number; readonly y: number }>(
		`(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`,
	);
	await point(at.x, at.y);
};

/** A project with a widget, a board and four documents, in that order; each time the person writes, an agent edits one. */
async function films(viewport: typeof DESKTOP, colorScheme: "dark" | "light", edits: readonly string[]) {
	w = await openWorld(async (plugins) => {
		page = await openPage(
			{ plugins, as: owner, viewport, colorScheme, ownServer: "each case builds its own copy", idleMs: 60_000 },
			context,
		);
		return page.server;
	});
	const edit = (name: string) =>
		w!.code(`const thing = (await tools.pi__things__workspace__things({})).find((one) => one.name === ${JSON.stringify(name)}).thing;
if (${name.startsWith("Trail guide")}) await tools.pi__html_widgets__widget__write({ widget: thing, html: "<h1>" + Date.now() + "</h1>" });
else await tools.pi__markdown_documents__document__write({ document: thing, markdown: "# ${name}\\n\\nChanged at " + Date.now() });`);
	await w.start({
		main: [
			w.code(`await tools.pi__html_widgets__widget__make({ name: "${GUIDE}", html: "<h1>Trails</h1>" });
const { board } = await tools.pi__canvas__board__make({ name: "Ridge loop" });
await tools.pi__canvas__board__draw({ board, items: [{ kind: "ellipse", x: 0, y: 0, w: 160, h: 90, color: "green" }, { kind: "ellipse", x: 40, y: 20, w: 80, h: 46, color: "orange" }] });
for (const [name, text] of [["Launch plan", "Ship on the 20th. Maps first, then search."], ["Interviews", "Six hikers, two guides. All lose signal by noon."], ["Packing list", "- Water\\n- Map\\n- Whistle"], ["Press note", "Trails that stay when the signal goes."]])
	await tools.pi__markdown_documents__document__make({ name, markdown: "# " + name + "\\n\\n" + text });`),
			"Made.",
			...edits.flatMap((name) => [edit(name), "Changed."]),
		],
	});
	await w.write("Make them");
	await w.upTo(1);
	await knownConflicts(page!.browser);
	return { world: w, browser: page!.browser };
}
const GUIDE = "Trail guide: how it works";

it("marks what agents changed and brings it to the front, once no pointer is on the list", async () => {
	const { world, browser } = await films(DESKTOP, "dark", [GUIDE, GUIDE, "Launch plan", GUIDE]);
	await page!.open(world.path);
	await browser.settled(CARD);
	await point(5, 5);
	const count = (await marks(CARD)).length;
	const newest = ["Press note: New", "Packing list: New", "Interviews: New", "Launch plan: New"];
	assert.ok(count >= 4);
	const first = [...newest, "Ridge loop: New", `${GUIDE}: New`].slice(0, count);
	await shows(CARD, ...first);
	// Opened once, all of them are seen; a pointer at work elsewhere moves nothing.
	await browser.evaluate(`document.querySelector('${ALL}')?.click()`);
	const each = [...newest, "Ridge loop: New", `${GUIDE}: New`];
	await shows(ROW, ...each);
	await shot("u0-all-new");
	for (let at = 0; at < each.length; at++) {
		await browser.evaluate(`document.querySelectorAll('${ROW}')[${at}].click()`);
		await panel();
		await browser.settled(ROW);
	}
	const seen = each.map((one) => one.replace(": New", ""));
	await shows(ROW, ...seen);

	// While the pointer is on the list, the mark shows and the row stays.
	await pointAt(ROW);
	await world.write("Change the guide");
	await world.upTo(2);
	await shows(ROW, ...seen.slice(0, -1), `${GUIDE}: Updated`);
	await pause(2_000);
	await shows(ROW, ...seen.slice(0, -1), `${GUIDE}: Updated`);
	await point(5, 5);
	await shows(ROW, `${GUIDE}: Updated`, ...seen.slice(0, -1));
	await shot("u1-all-updated");

	// The same above the threads, in the order it has by then; a press takes the mark off and leaves the place.
	await browser.click("[data-projects-artifacts-view] button");
	await browser.settled(CARD);
	await shows(CARD, ...[`${GUIDE}: Updated`, ...seen].slice(0, count));
	await shot("u2-cards-updated");
	await browser.evaluate(`document.querySelector('${CARD}').click()`);
	await panel();
	await shows(CARD, ...[GUIDE, ...seen].slice(0, count));

	// Open in the project's own tab, it changes without a mark.
	const guide = await world.as(async (ctx) => {
		const things = await ctx.get(ThingsList, { workspace: world.workspace, kind: WidgetKind.name, from: "here" });
		return (await until(things.list, ({ rows }) => rows.length > 0, within("the guide", ctx))).rows[0]!.thing;
	});
	await world.withProject(async (project, ctx) => {
		const { view } = await project.addView!({}, ctx);
		await project.setView!({ view, artifact: { thing: guide as never, name: GUIDE } }, ctx);
	});
	await browser.wait(`document.querySelector('[data-projects-tab="view"]') !== null`);
	await browser.evaluate(`document.querySelector('[data-projects-tab="view"]').click()`);
	await browser.settled('[data-projects-view="shown"] iframe');
	await world.write("Change the guide again");
	await world.upTo(3);
	await pause(500);
	await browser.evaluate(`document.querySelector('[data-projects-tab="threads"]').click()`);
	await shows(CARD, ...[GUIDE, ...seen].slice(0, count));
	// With the keyboard on a card, too, all stay.
	await browser.evaluate(`document.querySelector('${CARD}').focus({ focusVisible: true })`);
	await world.write("Change the plan");
	await world.upTo(4);
	const plan = [GUIDE, ...seen].slice(0, count).map((one) => (one === "Launch plan" ? "Launch plan: Updated" : one));
	await shows(CARD, ...plan);
	await pause(1_500);
	await shows(CARD, ...plan);
	await browser.evaluate("document.activeElement.blur()");
	await shows(
		CARD,
		...["Launch plan: Updated", GUIDE, ...seen.filter((one) => one !== "Launch plan")].slice(0, count),
	);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(page!.server.errors, []);
});

it("greets nobody with everything there was before, and says what changes of it", async () => {
	const { world, browser } = await films(DESKTOP, "light", ["Interviews"]);
	// A device that sees the project first a day later, and a little: what is there now is old, what comes next isn't.
	await browser.call("Page.addScriptToEvaluateOnNewDocument", {
		source: `{ const now = Date.now.bind(Date); Date.now = () => now() + ${86_400_000 + 3_000}; }`,
	});
	await page!.open(world.path);
	await browser.settled(ALL);
	await browser.click(ALL);
	await browser.settled(ROW);
	await point(5, 5);
	await shows(ROW, "Press note", "Packing list", "Interviews", "Launch plan", "Ridge loop", GUIDE);
	await pause(4_000);
	await world.write("Change one");
	await world.upTo(2);
	await shows(ROW, "Interviews: Updated", "Press note", "Packing list", "Launch plan", "Ridge loop", GUIDE);
	await shot("u5-all-light");
});

it("keeps the places on a touch screen until the list shows again", async () => {
	const { world, browser } = await films(PHONE, "dark", [GUIDE, GUIDE]);
	await page!.open(world.path);
	await openProject();
	await browser.settled(ALL);
	const cards = ["Press note: New", "Packing list: New", "Interviews: New", "Launch plan: New"];
	await shows(CARD, ...cards);
	await browser.evaluate(`document.querySelector('${ALL}').click()`);
	const rows = [...cards, "Ridge loop: New", `${GUIDE}: New`];
	await shows(ROW, ...rows);
	// Opened by a finger, then back.
	await browser.evaluate(`document.querySelectorAll('${ROW}')[5].click()`);
	await browser.wait(`document.querySelector('${ROW}')?.checkVisibility() !== true`);
	await panel();
	await browser.settled(ROW);
	await shows(ROW, ...rows.slice(0, 5), GUIDE);
	await world.write("Change the guide");
	await world.upTo(2);
	await shows(ROW, ...rows.slice(0, 5), `${GUIDE}: Updated`);
	await pause(2_500);
	await shows(ROW, ...rows.slice(0, 5), `${GUIDE}: Updated`);
	await browser.click("[data-projects-artifacts-view] button");
	await browser.settled(CARD);
	await shows(CARD, `${GUIDE}: Updated`, ...cards.slice(0, 3));
	await shot("u3-phone-cards");
	await browser.evaluate(`document.querySelector('${ALL}').click()`);
	await shows(ROW, `${GUIDE}: Updated`, ...rows.slice(0, 5));
	await shot("u4-phone-all");
	assert.deepEqual(browser.errors, []);
});

/** Brings the Project panel to the front again, over what was opened beside it. */
async function panel() {
	const tab = '[...document.querySelectorAll(\'[role="tab"]\')].find((e) => e.textContent.trim() === "Project")';
	await page!.browser.wait(`${tab} !== undefined`);
	await page!.browser.evaluate(`${tab}.click()`);
}

/** Opens the panel from the + after the tabs. */
async function openProject() {
	const { browser } = page!;
	const add = '[...document.querySelectorAll("button")].find((e) => e.ariaLabel?.startsWith("Add a view"))';
	await browser.wait(`${add} !== undefined`);
	await browser.evaluate(`${add}.click()`);
	const item = `[...document.querySelectorAll('[role^="menuitem"], [role="option"], button')].find((e) => e.textContent.trim() === "Project")`;
	await browser.wait(`${item} !== undefined`);
	await browser.evaluate(`${item}.click()`);
}
