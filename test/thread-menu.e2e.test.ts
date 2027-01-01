// A thread's menu in the panel's list, and Resolve on a thread ready for review: in the real app, with real workers and
// scripted models. `PROJECTS_SHOTS=<folder>` keeps screenshots.
import assert from "node:assert/strict";
import { chmod, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, PI_WORKSPACE, Workspace } from "@earendil-works/pi-roam/v1";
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

const EXPORT = "Export review comments";
const CLIPS = "Create the announcement clips";
const NOTES = "Write the release notes for people who skipped a version";

/** The orchestrator settles both threads that are done, once the test gives the sign. */
const SETTLE = `if (await given("settle")) {
	await tools.benv__projects__project__note({ thread: ${JSON.stringify(EXPORT)}, status: "idle", line: "Maya merges it with the next release" });
	await tools.benv__projects__project__note({ thread: ${JSON.stringify(NOTES)}, status: "waiting" });
}`;

/** A `gh` for which every pull request is the reader's own, open, its checks passed. */
const GH = `#!/bin/sh
if [ "$1" = api ]; then echo maya; exit; fi
echo '{"state":"OPEN","isDraft":false,"title":"Export comments","author":{"login":"maya"},"headRefOid":"abc1234def","statusCheckRollup":[{"conclusion":"SUCCESS"}]}'
`;

/** A project with two threads ready for review, one with a pull request, and one at work. */
async function working(options: { readonly viewport?: typeof DESKTOP; readonly viewer?: boolean } = {}) {
	const bin = await mkdtemp(join(tmpdir(), "pi-projects-gh-"));
	await writeFile(join(bin, "gh"), GH);
	await chmod(join(bin, "gh"), 0o755);
	process.env.PATH = `${bin}${delimiter}${process.env.PATH}`;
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
	const opened = page!;
	const note = (args: object) => world.code(`await tools.benv__projects__project__note(${JSON.stringify(args)});`);
	await world.start({
		main: [
			world.code(
				`await spawn(${JSON.stringify(EXPORT)}, "t0t: go"); await spawn(${JSON.stringify(NOTES)}, "t1t: go"); await spawn(${JSON.stringify(CLIPS)}, "t2t: go");`,
			),
			"I started three threads: the export, the release notes and the clips.",
			// The two that are done report in at most two turns, so the third is the test's.
			...Array.from({ length: 3 }, () => [world.code(SETTLE), "Good, noted."]).flat(),
			...Array.from({ length: 12 }, () => "Good, noted."),
		],
		t0t: [
			note({
				line: "The export works for reviews with several files",
				status: "ready",
				pull_request: "https://github.com/acme/films/pull/7",
			}),
			"The export works.",
		],
		t1t: [note({ line: "A first draft is there to read", status: "ready" }), "The notes are written."],
		t2t: [
			world.code(
				'await tools.benv__projects__project__note({ line: "Drawing the second of three clips" }); await tools.bash({ command: "echo half > half.txt" }); await until("go");',
			),
			"The clips are drawn.",
		],
	});
	await world.write("Let people export review comments, write the release notes and make clips for the launch.");
	await world.reports(2);
	await knownConflicts(opened.browser);
	await opened.open(world.path);
	return { world, browser: opened.browser };
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const shot = async (name: string) => {
	const folder = process.env.PROJECTS_SHOTS;
	if (folder === undefined) return;
	await pause(600);
	await page!.browser.screenshot(`${folder}/${name}.png`);
};

/** The row of thread `name`, wherever it is, as an expression. */
const rowOf = (name: string, group = "") =>
	`[...document.querySelectorAll('${group === "" ? "" : `[data-projects-group="${group}"] `}[data-projects-row-of]')].find((e) => e.querySelector("[data-projects-thread]").textContent.includes(${JSON.stringify(name)}))`;
const isIn = (name: string, group: string) => page!.browser.wait(`${rowOf(name, group)} !== undefined`);
/** Marks the row, and answers how a selector finds it. */
const row = async (name: string) => {
	await page!.browser.wait(`${rowOf(name)} !== undefined`);
	await page!.browser.evaluate(
		`(() => { document.querySelector("[data-test]")?.removeAttribute("data-test"); ${rowOf(name)}.setAttribute("data-test", ""); })()`,
	);
	return "[data-test]";
};
const mouse = async (selector: string, button?: "right") => {
	const { browser } = page!;
	const box = await browser.box(selector);
	const at = { x: box.x + Math.min(90, box.width / 2), y: box.y + Math.min(14, box.height / 2) };
	await browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...at });
	if (button === undefined) return;
	for (const type of ["mousePressed", "mouseReleased"])
		await browser.call("Input.dispatchMouseEvent", { type, button, clickCount: 1, ...at });
};
const key = async (name: string, code: number, modifiers = 0) => {
	for (const type of ["rawKeyDown", "keyUp"])
		await page!.browser.call("Input.dispatchKeyEvent", {
			type,
			key: name,
			code: name,
			windowsVirtualKeyCode: code,
			modifiers,
		});
};
const MENU = "[data-projects-thread-menu]";
const entries = (where: string) =>
	page!.browser.evaluate<readonly string[]>(
		`[...document.querySelectorAll('${where} [data-projects-act]')].map((e) => e.textContent.trim())`,
	);
const gone = (selector: string) => page!.browser.wait(`document.querySelector('${selector}') === null`);
/** Opens the … of a thread and presses an entry. */
const choose = async (name: string, act: string) => {
	const { browser } = page!;
	const at = await row(name);
	await mouse(`${at} [data-projects-thread]`);
	await browser.click(`${at} [data-projects-thread-more]`);
	await browser.settled(`${MENU} [data-projects-act="${act}"]`);
	await browser.click(`${MENU} [data-projects-act="${act}"]`);
	await gone(MENU);
};
const opacityOf = (selector: string) =>
	page!.browser.evaluate<string>(`getComputedStyle(document.querySelector('${selector}')).opacity`);

it("resolves, reopens and stops threads from their row", async () => {
	const { world, browser } = await working();
	await isIn(EXPORT, "ready");
	await isIn(CLIPS, "working");
	await browser.wait("document.querySelector('[data-projects-pull=\"open\"]') !== null");

	// Resolve stands on what is ready, and only there; the … waits for the pointer.
	assert.equal(await browser.evaluate("document.querySelectorAll('[data-projects-resolve-row]').length"), 2);
	assert.equal(await browser.evaluate(`${rowOf(CLIPS)}.querySelector("[data-projects-resolve-row]")`), null);
	let at = await row(EXPORT);
	await browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
	assert.equal(await opacityOf(`${at} [data-projects-thread-more]`), "0");
	await shot("1-list");
	await mouse(`${at} [data-projects-thread]`);
	await browser.wait(`getComputedStyle(document.querySelector('${at} [data-projects-thread-more]')).opacity === "1"`);
	await shot("2-pointed-at");

	// A right click on the row; one on its pull request stays the browser's.
	await mouse(`${at} [data-projects-pull]`, "right");
	await pause(300);
	assert.equal(await browser.evaluate(`document.querySelector('${MENU}')`), null);
	await mouse(`${at} [data-projects-thread]`, "right");
	await browser.settled(`${MENU} [data-projects-act]`);
	assert.deepEqual(await entries(MENU), ["Resolve", "Mark as read", "Copy link"]);
	assert.equal(await browser.evaluate("document.querySelector('[data-projects-thread-view]')"), null);
	await shot("3-menu-ready");
	await browser.escape();
	await gone(MENU);

	// Read, and unread again.
	const dot = `${rowOf(EXPORT)}.querySelector("[data-projects-new-activity]")`;
	await browser.wait(`${dot} !== null`);
	await choose(EXPORT, "read");
	await browser.wait(`${dot} === null`);
	await choose(EXPORT, "unread");
	await browser.wait(`${dot} !== null`);

	// Its address leads to it.
	await browser.callBrowser("Browser.grantPermissions", {
		origin: await browser.evaluate("location.origin"),
		permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"],
		browserContextId: browser.context,
	});
	await choose(EXPORT, "link");
	const href = await browser.evaluate<string>("navigator.clipboard.readText()");
	assert.match(new URL(href).pathname, /\/~side\/benv\.projects\.threads\/thread\/\d+$/);

	// With the keyboard alone: the row menu's key, Enter on Resolve, and Undo has the focus.
	at = await row(EXPORT);
	await browser.evaluate(`document.querySelector('${at} [data-projects-thread]').focus()`);
	await key("F10", 121, 8);
	await browser.settled(`${MENU} [data-projects-act="resolve"]`);
	await browser.wait(`document.activeElement?.closest('${MENU}') !== null`);
	await browser.escape();
	await gone(MENU);
	await browser.wait(`document.activeElement?.matches('${at} [data-projects-thread]')`);
	await key("F10", 121, 8);
	await browser.settled(`${MENU} [data-projects-act="resolve"]`);
	await browser.wait(`document.activeElement?.closest('${MENU}') !== null`);
	await key("ArrowDown", 40);
	await browser.wait("document.activeElement?.dataset.projectsAct === 'resolve'");
	await browser.enter();
	await browser.settled("[data-projects-undo]");
	await browser.wait(`${rowOf(EXPORT, "ready")} === undefined`);
	assert.match(
		await browser.text("[data-projects-resolved-note]"),
		/Resolved: Export review comments\. Its pull request stays open, and the thread no longer follows it\./,
	);
	await shot("4-resolved");
	await browser.wait("document.activeElement?.matches('[data-projects-undo]')");
	await browser.enter();
	await isIn(EXPORT, "ready");
	await gone("[data-projects-resolved-note]");

	// The button on the row, and Reopen in the resolved one's menu.
	at = await row(NOTES);
	await browser.click(`${at} [data-projects-resolve-row]`);
	await browser.settled("[data-projects-undo]");
	assert.match(
		await browser.text("[data-projects-resolved-note]"),
		/^Resolved: Write the release notes for people who skipped a version\.\s*Undo$/,
	);
	await browser.click('[data-projects-group="resolved"] button');
	await isIn(NOTES, "resolved");
	await choose(NOTES, "reopen");
	await isIn(NOTES, "ready");

	// At work it can be stopped; resolving waits until it rests.
	at = await row(CLIPS);
	await mouse(`${at} [data-projects-thread]`, "right");
	await browser.settled(`${MENU} [data-projects-act]`);
	assert.deepEqual(await entries(MENU), ["Stop", "Copy link"]);
	await shot("5-menu-working");
	await browser.click(`${MENU} [data-projects-act="stop"]`);
	await isIn(CLIPS, "idle");
	const reports = await world.reports(3);
	assert.equal(reports.find(({ name }) => name === CLIPS)?.outcome, "stopped");
	await choose(CLIPS, "resolve");
	await browser.wait(`${rowOf(CLIPS, "idle")} === undefined`);

	// The address copied before, opened anew.
	await browser.open(href);
	await browser.settled("[data-projects-thread-view]");
	assert.match(await browser.text("[data-projects-thread-view] h2"), /Export review comments/);
});

it("takes a thread off the review once the orchestrator settled it, its pull request still open", async () => {
	const { world, browser } = await working();
	await isIn(EXPORT, "ready");
	await isIn(NOTES, "ready");
	await browser.wait("document.querySelector('[data-projects-pull=\"open\"]') !== null");
	await world.go("settle");
	await world.write("I saw both");
	await isIn(EXPORT, "idle");
	await isIn(NOTES, "waiting");
	assert.equal(await browser.evaluate("document.querySelectorAll('[data-projects-resolve-row]').length"), 0);
	assert.ok(await browser.evaluate(`${rowOf(EXPORT)}.textContent.includes("Maya merges it with the next release")`));
	await shot("settled");
});

it("has its menu in a sheet on a phone, always in sight", async () => {
	const { browser } = await working({ viewport: PHONE });
	const tab = `[...document.querySelectorAll('[role="tab"]')].find((e) => e.textContent.includes("Project"))`;
	await browser.wait(`${tab} !== undefined`);
	await browser.evaluate(`${tab}.click()`);
	await isIn(EXPORT, "ready");
	await isIn(CLIPS, "working");
	const SHEET = "[data-projects-thread-sheet]";
	let at = await row(CLIPS);
	await browser.settled(`${at} [data-projects-thread-more]`);
	assert.equal(await opacityOf(`${at} [data-projects-thread-more]`), "1");
	assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
	await shot("6-phone-list");
	await browser.click(`${at} [data-projects-thread-more]`);
	await browser.settled(`${SHEET} [data-projects-act]`);
	assert.deepEqual(await entries(SHEET), ["Stop", "Copy link"]);
	await shot("7-phone-working");
	await browser.back();
	await gone(SHEET);
	at = await row(EXPORT);
	await browser.click(`${at} [data-projects-thread-more]`);
	await browser.settled(`${SHEET} [data-projects-act="resolve"]`);
	assert.deepEqual(await entries(SHEET), ["Resolve", "Mark as read", "Copy link"]);
	await shot("8-phone-ready");
	await browser.click(`${SHEET} [data-projects-act="resolve"]`);
	await gone(SHEET);
	await browser.settled("[data-projects-undo]");
	await browser.wait(`${rowOf(EXPORT, "ready")} === undefined`);
	await shot("9-phone-resolved");
});

it("offers someone who may only read nothing that changes a thread", async () => {
	const { browser } = await working({ viewer: true });
	await browser.wait(`[...document.querySelectorAll("button")].some((e) => e.ariaLabel?.startsWith("Add a view"))`);
	await browser.evaluate(
		`[...document.querySelectorAll("button")].find((e) => e.ariaLabel?.startsWith("Add a view")).click()`,
	);
	const item = `[...document.querySelectorAll('[role^="menuitem"], [role="option"]')].find((e) => e.textContent.trim() === "Project")`;
	await browser.wait(`${item} !== undefined`);
	await browser.evaluate(`${item}.click()`);
	await isIn(EXPORT, "ready");
	assert.equal(await browser.evaluate("document.querySelector('[data-projects-resolve-row]')"), null);
	const at = await row(EXPORT);
	await mouse(`${at} [data-projects-thread]`, "right");
	await browser.settled(`${MENU} [data-projects-act]`);
	assert.deepEqual(await entries(MENU), ["Mark as read", "Copy link"]);
});
