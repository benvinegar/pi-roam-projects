// The project's artifacts in the panel: a few of them above the threads, and the screen with all, in the real app.
// `PROJECTS_SHOTS=<folder>` keeps screenshots.
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	type KindName,
	PI_WORKSPACE,
	type ThingId,
	Workspace,
} from "@earendil-works/pi-roam/v1";
import { DESKTOP, type OpenedPage, openPage, owner, PHONE, person } from "@earendil-works/pi-roam/v1/testing";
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

const KINDS = [
	{ kind: "pi.markdown-documents.document", name: "Notes", input: { markdown: "# Scene notes\n\nCut the intro." } },
	{ kind: "pi.html-widgets.widget", name: "Budget", input: { html: "<p>Budget</p>" } },
	{ kind: "pi.canvas.board", name: "Sketch", input: {} },
] as const;

/** A project with `count` artifacts, "Notes 1" the oldest, each third one a document, a widget and a board. */
async function withArtifacts(
	count: number,
	options: { readonly viewport?: typeof DESKTOP; readonly viewer?: boolean } = {},
) {
	w = await openWorld(async (plugins) => {
		page = await openPage(
			{
				plugins,
				as:
					options.viewer === true
						? async (server, ctx) => {
								const pi = await server.host.root(
									async (root) =>
										(await root.get(Workspace, { workspace: PI_WORKSPACE })).info.value.workspace,
									ctx,
								);
								return person(server, { name: "Noor", in: [pi], role: "viewer" }, ctx);
							}
						: owner,
				viewport: options.viewport ?? DESKTOP,
				colorScheme: "dark",
				ownServer: "each case builds its own copy",
				idleMs: 60_000,
			},
			context,
		);
		return page.server;
	});
	const world = w;
	const { browser, open } = page!;
	await world.start({ main: [] });
	const all = await world.as(async (ctx) => {
		const here = await ctx.get(Workspace, { workspace: world.workspace });
		const made: { readonly thing: ThingId; readonly name: string }[] = [];
		for (let at = 0; at < count; at++) {
			const { kind, name, input } = KINDS[at % KINDS.length]!;
			const { thing } = await here.makeThing!(
				{ kind: kind as KindName, name: `${name} ${at + 1}`, input } as never,
				ctx,
			);
			made.push({ thing, name: `${name} ${at + 1}` });
		}
		return made;
	});
	const pin = (at: number) =>
		world.withProject((project, ctx) => project.setPin!({ pin: { kind: "thing", ...all[at]! }, pinned: true }, ctx));
	await knownConflicts(browser);
	return { world, browser, open: () => open(world.path), all, pin };
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const shot = async (name: string) => {
	const folder = process.env.PROJECTS_SHOTS;
	if (folder === undefined) return;
	await pause(600);
	await page!.browser.screenshot(`${folder}/${name}.png`);
};
const names = (selector: string) =>
	page!.browser.evaluate<readonly string[]>(
		`[...document.querySelectorAll(${JSON.stringify(selector)})].map((e) => e.title)`,
	);
const CARD = "[data-projects-artifact]";
const ROW = "[data-projects-artifact-row]";
const ALL = "[data-projects-all-artifacts]";
const SCREEN = "[data-projects-artifacts-view]";
const SEARCH = `${SCREEN} input`;
const rows = (count: number) =>
	page!.browser.wait(`document.querySelectorAll(${JSON.stringify(ROW)}).length === ${count}`);
const press = async (key: string, code: number, modifiers = 0) => {
	for (const type of ["rawKeyDown", "keyUp"])
		await page!.browser.call("Input.dispatchKeyEvent", {
			type,
			key,
			code: key,
			windowsVirtualKeyCode: code,
			modifiers,
		});
};
/** Writes `text` in the search in place of what is there. */
const search = async (text: string) => {
	const { browser } = page!;
	await browser.click(SEARCH);
	await browser.evaluate(`document.querySelector(${JSON.stringify(SEARCH)}).select()`);
	if (text === "") await press("Backspace", 8);
	else await browser.call("Input.insertText", { text });
};

it("shows the newest few above the threads and all of them on a screen of their own", async () => {
	// More than Pi lists at once, which is fifty.
	const { browser, open, all, pin } = await withArtifacts(64);
	await pin(0);
	await open();
	await browser.settled(ALL);
	await browser.wait(`document.querySelector(${JSON.stringify(ALL)}).textContent === "View all · 64"`);
	const cards = await names(CARD);
	assert.equal(cards[0], "Notes 1", "the pinned one first, though it is the oldest");
	assert.deepEqual(
		cards.slice(1),
		all
			.slice(-cards.length + 1)
			.map(({ name }) => name)
			.toReversed(),
	);
	assert.ok(cards.length >= 4 && cards.length <= 8, `${cards.length} cards`);
	const tops = await browser.evaluate<number>(
		`new Set([...document.querySelectorAll(${JSON.stringify(CARD)})].map((e) => e.getBoundingClientRect().top)).size`,
	);
	assert.equal(tops, 2, "two rows");
	await shot("a1-tab");

	const drawn = () =>
		browser.evaluate<readonly boolean[]>(`(() => {
			const list = document.querySelector(${JSON.stringify(SCREEN)}).lastElementChild.getBoundingClientRect();
			return [...document.querySelectorAll('${SCREEN} [data-projects-preview="drawn"]')].map((e) => {
				const r = e.getBoundingClientRect();
				return r.bottom >= list.top && r.top <= list.bottom;
			});
		})()`);
	// In another width a board, which fits into its room only as it is drawn, is drawn anew.
	const board = `[...document.querySelectorAll(${JSON.stringify(CARD)})].find((e) => e.title === "Sketch 63").querySelector("[data-canvas]")`;
	await browser.wait(`${board} != null`);
	await browser.evaluate(`void (window.drawnBefore = ${board})`);
	await browser.size({ ...DESKTOP, width: DESKTOP.width + 200 });
	await browser.wait(`${board} != null && ${board} !== window.drawnBefore`);
	await browser.size(DESKTOP);
	await pause(600);

	// By keyboard there and back: the focus is never lost.
	await browser.evaluate(`document.querySelector(${JSON.stringify(ALL)}).focus()`);
	await press("Enter", 13);
	await browser.call("Input.dispatchKeyEvent", { type: "char", text: "\r" });
	await rows(50);
	assert.equal(await browser.evaluate(`document.querySelector("${SCREEN} h2").textContent`), "Artifacts · 64");
	assert.equal(await browser.evaluate("document.activeElement.ariaLabel"), "Back to threads");
	await pause(1200);
	await shot("a2-all");
	const before = await drawn();
	assert.ok(before.length > 0 && before.length < 30 && before.every(Boolean), "only what is in sight is drawn");
	// The rest comes as the reader nears the end.
	await browser.evaluate(`document.querySelector(${JSON.stringify(SCREEN)}).lastElementChild.scrollTo(0, 99999)`);
	await rows(64);
	await browser.evaluate(`document.querySelector(${JSON.stringify(SCREEN)}).lastElementChild.scrollTo(0, 99999)`);
	await pause(1200);
	const after = await drawn();
	assert.ok(after.length > 0 && after.length < 30 && after.every(Boolean), "also after a scroll");
	assert.equal(await browser.evaluate("document.querySelectorAll('iframe').length"), 0, "no widget runs");
	assert.deepEqual(await names(ROW), all.map(({ name }) => name).toReversed(), "the newest first");

	// A search finds names and kinds, also of what came with a later page.
	await search("notes 1");
	await rows(5);
	assert.ok((await names(ROW)).includes("Notes 1"));
	await search("widget 6");
	await browser.wait(`document.querySelector(${JSON.stringify(ROW)})?.title === "Budget 62"`);
	await shot("a3-search");
	await search("nothing like it");
	await browser.wait(
		`document.querySelector(${JSON.stringify(SCREEN)}).textContent.includes("No artifacts match your search.")`,
	);

	// Opened and back: the search is as it was.
	await search("sketch 63");
	await rows(1);
	await browser.click(ROW);
	await browser.wait(`document.querySelector(${JSON.stringify(SCREEN)})?.checkVisibility() !== true`);
	await browser.evaluate("history.back()");
	await browser.settled(ROW);
	assert.deepEqual(await names(ROW), ["Sketch 63"]);

	// Pinned by the menu, from the keyboard.
	await browser.evaluate(`document.querySelector(${JSON.stringify(ROW)}).focus()`);
	await press("F10", 121, 8);
	await browser.settled('[data-projects-artifact-menu] [data-projects-act="pin"]');
	await shot("a4-menu");
	await browser.click('[data-projects-artifact-menu] [data-projects-act="pin"]');
	await browser.wait(`document.querySelector('${ROW} [data-projects-pinned-mark]') !== null`);
	await browser.click(`${SCREEN} button`);
	await browser.settled(ALL);
	assert.equal(
		await browser.evaluate(`document.activeElement === document.querySelector(${JSON.stringify(ALL)})`),
		true,
	);
	assert.deepEqual((await names(CARD)).slice(0, 2), ["Sketch 63", "Notes 1"], "the newest pin first");
	// Going back ended the search.
	await browser.click(ALL);
	await rows(50);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(page!.server.errors, []);
});

it("says nothing of more where all of them fit", async () => {
	const { browser, open } = await withArtifacts(3);
	await open();
	await browser.wait(`document.querySelectorAll(${JSON.stringify(CARD)}).length === 3`);
	await pause(500);
	assert.equal(await browser.evaluate(`document.querySelector(${JSON.stringify(ALL)})`), null);
	await shot("b1-three");
});

it("lets someone who may only read look and search on a phone", async () => {
	const { browser, open, pin } = await withArtifacts(12, { viewport: PHONE, viewer: true });
	await pin(0);
	await open();
	await openProject();
	await browser.settled(ALL);
	await shot("c1-phone");
	await browser.click(ALL);
	await rows(12);
	await pause(800);
	await shot("c2-phone-all");
	await browser.click("[data-projects-artifact-more]");
	await browser.settled('[data-projects-artifact-sheet] [data-projects-act="link"]');
	await shot("c3-phone-menu");
	assert.equal(await browser.evaluate("document.querySelectorAll('[data-projects-act]').length"), 1, "no Pin");
	assert.deepEqual(browser.errors, []);
});

/** Opens the panel from the + after the tabs, which someone who only reads has to. */
async function openProject() {
	const { browser } = page!;
	const add = '[...document.querySelectorAll("button")].find((e) => e.ariaLabel?.startsWith("Add a view"))';
	await browser.wait(`${add} !== undefined`);
	await browser.evaluate(`${add}.click()`);
	const item = `[...document.querySelectorAll('[role^="menuitem"], [role="option"], button')].find((e) => e.textContent.trim() === "Project")`;
	await browser.wait(`${item} !== undefined`);
	await browser.evaluate(`${item}.click()`);
}
