// The small pictures of boards and documents, in the real app: they show what is in them and do nothing else. A board's own
// view takes keys from the whole page, which a picture of it must not.
// `PROJECTS_SHOTS=<folder>` keeps screenshots.
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	idOf,
	type KindName,
	type ThingId,
	Workspace,
} from "@earendil-works/pi-roam/v1";
import { BoardKind, type NewItem } from "@earendil-works/pi-roam/v1/canvas";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { DESKTOP, type OpenedPage, openPage, owner } from "@earendil-works/pi-roam/v1/testing";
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

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const evaluate = <T>(code: string) => page!.browser.evaluate<T>(code);
const shot = async (name: string) => {
	const folder = process.env.PROJECTS_SHOTS;
	if (folder !== undefined) await page!.browser.screenshot(`${folder}/${name}.png`);
};
/** Waits for what takes no press, which `settled` would wait for. */
const shows = (selector: string) => page!.browser.wait(`document.querySelector(${JSON.stringify(selector)}) !== null`);
const PREVIEW = '[data-projects-preview="drawn"]';
const CARD = "[data-projects-artifact]";
const GEAR = "[data-projects-gear]";
/** The board that is open, not a picture of one. */
const OPEN =
	"[...document.querySelectorAll('[data-canvas-surface]')].find((e) => !e.closest('[inert]') && e.checkVisibility())";

const press = async (key: string, code: string, number: number, { text = "", modifiers = 0 } = {}) => {
	const { browser } = page!;
	const pressed = { key, code, windowsVirtualKeyCode: number, modifiers };
	const down = text === "" ? { type: "rawKeyDown" } : { type: "keyDown", text };
	await browser.call("Input.dispatchKeyEvent", { ...pressed, ...down });
	await browser.call("Input.dispatchKeyEvent", { ...pressed, type: "keyUp" });
};
const CONTROL = { modifiers: 2 };
const undo = async () => {
	await press("z", "KeyZ", 90, CONTROL);
	await pause(700);
};
const mouse = (type: string, x: number, y: number, buttons: number) =>
	page!.browser.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
const pressAt = async (x: number, y: number) => {
	await mouse("mousePressed", x, y, 1);
	await mouse("mouseReleased", x, y, 0);
};
const boxOf = (element: string) =>
	evaluate<{ x: number; y: number; w: number; h: number }>(
		`(() => { const r = ${element}.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`,
	);

const LOOK = { rotation: 0, style: { color: "ink", stroke: "medium", fill: "none" } } as const;
/** A sketch with each kind of item. */
const SKETCH = [
	{
		...LOOK,
		id: "frame",
		x: 0,
		y: 0,
		w: 420,
		h: 200,
		style: { ...LOOK.style, color: "blue", fill: "tint" },
		body: { kind: "rect" },
	},
	{
		...LOOK,
		id: "sun",
		x: 320,
		y: 20,
		w: 70,
		h: 70,
		style: { color: "orange", stroke: "thin", fill: "solid" },
		body: { kind: "ellipse" },
	},
	{
		...LOOK,
		id: "hill",
		x: 20,
		y: 70,
		w: 300,
		h: 110,
		style: { ...LOOK.style, color: "green" },
		body: { kind: "pencil", points: [0, 1, 0.2, 0.3, 0.35, 0.6, 0.6, 0, 0.8, 0.5, 1, 1] },
	},
	{
		...LOOK,
		id: "way",
		x: 40,
		y: 30,
		w: 220,
		h: 60,
		style: { ...LOOK.style, color: "red" },
		body: { kind: "line", x1: 0, y1: 1, x2: 1, y2: 0, arrow: "end" },
	},
	{ ...LOOK, id: "name", x: 20, y: 150, w: 180, h: 34, body: { kind: "text", text: "Opening shot", size: 28 } },
] as unknown as readonly NewItem[];

/** A project with these artifacts, open on the page. */
async function withArtifacts(kinds: readonly ("board" | "document")[]) {
	w = await openWorld(async (plugins) => {
		page = await openPage(
			{
				plugins,
				as: owner,
				viewport: DESKTOP,
				colorScheme: "dark",
				ownServer: "each case builds its own copy",
				idleMs: 60_000,
			},
			context,
		);
		return page.server;
	});
	const world = w;
	await world.start({ main: [] });
	const made: ThingId[] = [];
	for (const kind of kinds)
		made.push(
			await world.as(async (ctx) => {
				const input =
					kind === "board"
						? {}
						: { markdown: "# Scene notes\n\nCut the **intro**, then:\n\n- the harbour\n- the market" };
				const name = kind === "board" ? "Sketch" : "Notes";
				const of = (kind === "board" ? BoardKind.name : DocumentKind.name) as KindName;
				const here = await ctx.get(Workspace, { workspace: world.workspace });
				return (await here.makeThing!({ kind: of, name, input } as never, ctx)).thing;
			}),
		);
	await knownConflicts(page!.browser);
	return { world, browser: page!.browser, made, open: () => page!.open(world.path) };
}

const withBoard = <T>(
	thing: ThingId,
	work: (board: Awaited<ReturnType<typeof boardAt>>, ctx: Parameters<Parameters<World["as"]>[0]>[0]) => Promise<T>,
) => w!.as(async (ctx) => work(await boardAt(thing, ctx), ctx));
const boardAt = (thing: ThingId, ctx: Parameters<Parameters<World["as"]>[0]>[0]) =>
	ctx.get(BoardKind.contract, { workspace: w!.workspace, thing: idOf(BoardKind, { thing, kind: BoardKind.name })! });
const draw = (thing: ThingId, items: readonly NewItem[]) =>
	withBoard(thing, async (board, ctx) => void (await board.add!({ items: [...items] }, ctx)));
const count = (thing: ThingId) =>
	withBoard(thing, async (board, ctx) => (await board.readItems!({}, ctx)).items.length);
/** Who is shown as having the board open. */
const here = (thing: ThingId) =>
	withBoard(thing, async (board, ctx) => {
		const watch = await board.here!.watch(ctx);
		await watch.stop();
		return watch.value.map(({ name }) => name);
	});

/** Presses an empty place of the panel, as someone does who reads on there. */
async function pressPanel() {
	const {
		x,
		y,
		w: wide,
		h,
	} = await boxOf("document.querySelector('[data-projects-panel], [data-projects-artifacts-view]')");
	await pressAt(x + wide / 2, y + h - 30);
	await pause(200);
}

it("shows what is on a board and in a document, as they change", async () => {
	const { world, browser, made, open } = await withArtifacts(["document", "board"]);
	const [notes, sketch] = made as [ThingId, ThingId];
	await open();
	await shows(`${PREVIEW} [data-projects-document]`);
	await browser.wait(`document.querySelectorAll('${PREVIEW}').length === 2`);
	assert.equal(
		await evaluate("document.querySelector('[data-projects-board]')"),
		null,
		"an empty board keeps its icon",
	);
	await draw(sketch, SKETCH);
	await browser.wait(`document.querySelectorAll('${PREVIEW} [data-projects-board] > *').length === ${SKETCH.length}`);
	// All of it is in the picture.
	const outside = await evaluate<readonly string[]>(`(() => {
		const all = document.querySelector('[data-projects-board]').getBoundingClientRect();
		return [...document.querySelectorAll('[data-projects-board] > *')].filter((e) => {
			const r = e.getBoundingClientRect();
			return r.width === 0 || r.left < all.left || r.right > all.right || r.top < all.top || r.bottom > all.bottom;
		}).map((e) => e.outerHTML);
	})()`);
	assert.deepEqual(outside, []);
	assert.match(await browser.text("[data-projects-document]"), /Scene notes\s*Cut the intro/);
	await shot("1-cards");
	await openAll(world.path);
	await pause(800);
	await shot("2-all");
	await world.as(async (ctx) => {
		const thing = idOf(DocumentKind, { thing: notes, kind: DocumentKind.name })!;
		const document = await ctx.get(DocumentKind.contract, { workspace: world.workspace, thing });
		await document.writeText!({ markdown: "# Final cut" }, ctx);
	});
	await browser.wait("document.querySelector('[data-projects-document]').textContent.trim() === 'Final cut'");
});

/** A project with one board that has a sketch on it, as its picture shows. */
async function withSketch() {
	const { world, browser, made, open } = await withArtifacts(["board"]);
	const [sketch] = made as [ThingId];
	await draw(sketch, SKETCH);
	await open();
	await shows(`${PREVIEW} svg`);
	await pause(800);
	return { world, browser, sketch };
}

it("leaves Space to the page's buttons", async () => {
	await withSketch();
	for (const opens of [true, false]) {
		await evaluate(`document.querySelector('${GEAR}').focus()`);
		await press(" ", "Space", 32, { text: " " });
		await pause(400);
		assert.equal(await evaluate("document.querySelector('[data-projects-settings]') !== null"), opens);
	}
});

it("shows nobody as looking at a board they haven't open", async () => {
	const { browser, sketch } = await withSketch();
	assert.deepEqual(await here(sketch), []);
	await browser.click(CARD);
	await browser.wait(`${OPEN} !== undefined`);
	await pause(800);
	assert.equal((await here(sketch)).length, 1, "open, they are");
});

it("keeps a person's strokes when they undo elsewhere", async () => {
	const { world, browser, sketch } = await withSketch();
	// Opened, the board is the tool it is: what is drawn there is taken back there.
	await browser.click(CARD);
	await browser.wait(`${OPEN} !== undefined`);
	await pause(800);
	const paper = await boxOf(OPEN);
	for (const down of [0.3, 0.5, 0.7]) {
		const [x, y] = [paper.x + 60, paper.y + paper.h * down];
		await mouse("mousePressed", x, y, 1);
		for (let step = 1; step < 10; step++) await mouse("mouseMoved", x + step * 12, y + step * 3, 1);
		await mouse("mouseReleased", x + 120, y + 30, 0);
		await pause(400);
	}
	assert.equal(await count(sketch), SKETCH.length + 3);
	await undo();
	assert.equal(await count(sketch), SKETCH.length + 2, "in the board itself undo works");

	// Closed, it is out of reach, from the cards and from the list of all artifacts.
	await evaluate("[...document.querySelectorAll('button')].find((b) => b.ariaLabel === 'Close Sketch').click()");
	await shows(`${PREVIEW} svg`);
	const kept = async (where: string) => {
		await pressPanel();
		await undo();
		await evaluate("document.activeElement.blur()");
		await undo();
		assert.equal(await count(sketch), SKETCH.length + 2, where);
	};
	await kept("the cards");
	await openAll(world.path);
	await kept("all artifacts");
});

/** The list of all artifacts, by its address: with one artifact the panel has no button for it. */
async function openAll(path: string) {
	await page!.open(path.replace("?", "/-/~side/benv.projects.threads/artifacts?"));
	await shows(`[data-projects-artifact-row] ${PREVIEW} svg`);
}

it("leaves the commands to what is open", async () => {
	const { world, browser, made, open } = await withArtifacts(["board", "document"]);
	await open();
	await shows(`${PREVIEW} [data-projects-document]`);
	await evaluate("void (navigator.clipboard.writeText = async (text) => { window.copied = text; })");
	for (const focus of ["in the panel", "nowhere"]) {
		if (focus === "nowhere") await evaluate("document.activeElement.blur()");
		else await pressPanel();
		await evaluate("void (window.copied = undefined)");
		await press("k", "KeyK", 75, CONTROL);
		await browser.wait("document.activeElement.matches('[role=dialog] input, [role=dialog] [role=combobox]')");
		await browser.call("Input.insertText", { text: "copy link" });
		await browser.wait(
			"[...document.querySelectorAll('[role=dialog] [role=option]')][0]?.textContent.includes('Copy link')",
		);
		await press("Enter", "Enter", 13, { text: "\r" });
		await browser.wait("window.copied !== undefined");
		const copied = await evaluate<string>("window.copied");
		assert.ok(copied.includes(world.workspace), copied);
		for (const thing of made)
			assert.ok(!copied.includes(thing), `the session's link with the focus ${focus}: ${copied}`);
	}
});

it("stays a picture while the document is being edited", async () => {
	const { browser, open } = await withArtifacts(["document"]);
	await open();
	await shows(`${PREVIEW} [data-projects-document], ${PREVIEW} [data-markdown-documents-view]`);
	await browser.click(CARD);
	const edit =
		"[...document.querySelectorAll('[data-markdown-documents-edit]')].find((e) => !e.closest('[inert]') && e.checkVisibility())";
	await browser.wait(`${edit} !== undefined`);
	await evaluate(`${edit}.click()`);
	await browser.wait("document.querySelector('[data-markdown-documents-editing]') !== null");
	await evaluate(
		"[...document.querySelectorAll('[role=tab]')].find((e) => e.textContent.includes('Project')).click()",
	);
	await shows(PREVIEW);
	await pause(800);
	assert.equal(await evaluate(`document.querySelector('${PREVIEW} [contenteditable], ${PREVIEW} textarea')`), null);
	assert.match(await browser.text(PREVIEW), /Scene notes/);
});
