// What another plugin's page gets of the person's projects (`ProjectsFeed`), by the plugin `docs/for-plugins.md` shows:
// in the real app, as the two plugins meet only there. `PROJECTS_SHOTS=<folder>` keeps screenshots.
import assert from "node:assert/strict";
import { chmod, cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, PI_WORKSPACE, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { DESKTOP, type OpenedPage, openPage, owner, PHONE, person } from "@earendil-works/pi-roam/v1/testing";
import { knownConflicts } from "./card-conflicts.ts";
import { openWorld, type World } from "./session-world.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const PACKAGE = "node_modules/@benvinegar/pi-roam-projects";
const APP = "/?app=acme.overview.app";

let w: World | undefined;
let page: OpenedPage | undefined;
let consumer: string | undefined;
afterEach(async () => {
	try {
		await page?.close(context);
	} finally {
		await w?.close();
		if (consumer !== undefined) await rm(consumer, { recursive: true, force: true });
		page = w = consumer = undefined;
	}
});

/** The other plugin in a folder of its own, with this one's contract as npm puts it there. */
async function consumerCopy(): Promise<string> {
	consumer = await mkdtemp(join(tmpdir(), "pi-overview-"));
	const dir = join(consumer, "overview");
	await cp(join(ROOT, "test/consumer"), dir, { recursive: true });
	const needs = { type: "module", dependencies: { "@benvinegar/pi-roam-projects": "*" } };
	await writeFile(join(dir, "package.json"), JSON.stringify(needs));
	await mkdir(join(dir, PACKAGE), { recursive: true });
	for (const file of ["package.json", "contract.web.ts"]) await cp(join(ROOT, file), join(dir, PACKAGE, file));
	return dir;
}

/** What the other plugin's page shows, line by line. */
const shown = () =>
	page!.browser.evaluate<Record<string, unknown>>(`Object.fromEntries(
		[...document.querySelectorAll("[data-overview-project]")].map((card) => [card.dataset.overviewProject, {
			waiting: /(\\d+) waiting on you/.exec(card.textContent)?.[1] ?? "0",
			threads: [...card.querySelectorAll("[data-overview-thread]")].map((e) => e.dataset.overviewThread + ": " + e.textContent.trim()),
			artifacts: [...card.querySelectorAll("[data-overview-artifact]")].map((e) => e.textContent.trim()),
		}]))`);
/** Waits until the page shows `want`; fails with what it showed instead. */
async function shows(want: Record<string, unknown>) {
	const late = Date.now() + 20_000;
	for (;;) {
		const now = await shown();
		try {
			return assert.deepEqual(now, want);
		} catch (error) {
			if (Date.now() > late) throw error;
			await new Promise((done) => setTimeout(done, 100));
		}
	}
}
const shot = async (name: string) => {
	const folder = process.env.PROJECTS_SHOTS;
	if (folder === undefined) return;
	await new Promise((done) => setTimeout(done, 600));
	await page!.browser.screenshot(`${folder}/${name}.png`);
};

/** A `gh` for which every pull request is the reader's own, open, its checks passed. */
const GH = `#!/bin/sh
if [ "$1" = api ]; then echo maya; exit; fi
echo '{"state":"OPEN","isDraft":false,"title":"Export comments","author":{"login":"maya"},"headRefOid":"abc1234def","statusCheckRollup":[{"conclusion":"SUCCESS"}]}'
`;

async function openProject(as: NonNullable<Parameters<typeof openPage>[0]>["as"] = owner) {
	const other = await consumerCopy();
	const bin = join(consumer!, "bin");
	await mkdir(bin);
	await writeFile(join(bin, "gh"), GH);
	await chmod(join(bin, "gh"), 0o755);
	process.env.PATH = `${bin}${delimiter}${process.env.PATH}`;
	w = await openWorld(async (plugins) => {
		page = await openPage(
			{
				plugins: [...plugins, other],
				as,
				viewport: DESKTOP,
				ownServer: "each case builds its own copies",
				idleMs: 60_000,
			},
			context,
		);
		return page.server;
	});
	const world = w;
	await world.start({
		main: [
			world.code(
				'await tools.pi__markdown_documents__document__make({ name: "Launch plan", markdown: "# Plan" }); await spawn("Export comments", "t0t: go"); await spawn("Pick a name", "t1t: go"); await spawn("Draw the clips", "t2t: go");',
			),
			...Array.from({ length: 20 }, () => "Noted."),
		],
		t0t: [
			world.code(
				'await tools.benv__projects__project__note({ line: "The export works", status: "ready", pull_request: "https://github.com/acme/films/pull/7" });',
			),
			"Done.",
		],
		t1t: [world.code('await ask("Reel or Cut?", ["Reel", "Cut"]);'), "Named."],
		t2t: [
			world.code(
				'await tools.benv__projects__project__note({ line: "Drawing the first clip" }); await until("second"); await tools.benv__projects__project__note({ line: "Drawing the second clip" }); await until("end");',
			),
			"Drawn.",
		],
	});
	await knownConflicts(page!.browser);
	return world;
}

const BEFORE = {
	waiting: "1",
	threads: [
		"needs: Pick a name Reel or Cut?",
		"ready: Export comments The export works #7 open",
		"working: Draw the clips Drawing the first clip",
	],
	artifacts: ["Launch plan"],
};

it("gives another plugin's page the projects, and every change of them", async () => {
	const world = await openProject();
	const { browser, server } = page!;
	await page!.open(APP);
	await browser.settled("[data-overview] button");
	// Only what the person lists, as in the sidebar.
	await shows({});
	await world.list();
	await world.write("Start on the launch.");
	await shows({ Films: BEFORE });
	await shot("for-plugins-1");

	world.go("second");
	const [asked] = await world.asked(1);
	await world.answer(asked!, "Reel");
	await shows({
		Films: {
			...BEFORE,
			waiting: "0",
			threads: [
				"ready: Export comments The export works #7 open",
				"working: Draw the clips Drawing the second clip",
				"idle: Pick a name",
			],
		},
	});

	// Settled, a thread is ready no more, though its pull request is open: as in the panel.
	const conversation = await world.thread("Export comments");
	await world.asServer(async (ctx) => {
		await withTicks(await world.project(ctx), "write")!.setStanding({ conversation, status: "idle" }, ctx);
	});
	await shows({
		Films: {
			...BEFORE,
			waiting: "0",
			threads: [
				"working: Draw the clips Drawing the second clip",
				"idle: Pick a name",
				"idle: Export comments The export works #7 open",
			],
		},
	});

	// Its addresses lead into the project, from another app.
	const press = (text: string) =>
		browser.evaluate(
			`[...document.querySelectorAll("[data-overview] a")].find((e) => e.textContent.trim() === ${JSON.stringify(text)}).click()`,
		);
	await press("Export comments");
	await browser.settled("[data-projects-thread-view]");
	assert.match(await browser.text("[data-projects-thread-view] h2"), /Export comments/);
	await shot("for-plugins-2-thread");
	await browser.back();
	await browser.settled("[data-overview-artifact]");
	await press("Launch plan");
	await browser.wait("/\\/~thing\\//.test(location.pathname) && document.body.textContent.includes('Plan')");
	await browser.back();
	await browser.settled("[data-overview-artifact]");
	await press("Films");
	await browser.wait(`location.pathname + location.search === ${JSON.stringify(world.path)}`);

	// A new one.
	await page!.open(APP);
	// The threads come after the names and push the button down: pressed before, the press would miss it.
	await browser.wait(
		"document.querySelectorAll('[data-overview-thread]').length === 3 && document.querySelector('[data-overview-artifact]') !== null",
	);
	await browser.click("[data-overview] button");
	await browser.settled('input[aria-label="Project name"]');
	await browser.type('input[aria-label="Project name"]', "Posters");
	await shot("for-plugins-3-new");
	await browser.enter();
	await browser.wait(
		"new URLSearchParams(location.search).get('app') === 'pi.coding.app' && location.pathname.startsWith('/w/')",
	);
	await browser.size(PHONE);
	await page!.open(APP);
	await browser.wait("document.querySelectorAll('[data-overview-project]').length === 2");
	assert.deepEqual(Object.keys(await shown()), ["Posters", "Films"]);
	await shot("for-plugins-4-phone");
	world.go("end");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("gives someone else only what they may see, while they may", async () => {
	let noor: Awaited<ReturnType<typeof person>> | undefined;
	const world = await openProject(async (server, ctx) => {
		const pi = await server.host.root(
			async (root) => (await root.get(Workspace, { workspace: PI_WORKSPACE })).info.value.workspace,
			ctx,
		);
		noor = await person(server, { name: "Noor", in: [pi], role: "viewer" }, ctx);
		return noor;
	});
	await world.write("Start on the launch.");
	await world.list(noor);
	await page!.open(APP);
	// The question is not hers to answer, and she may make no project.
	await shows({
		Films: {
			...BEFORE,
			waiting: "0",
			threads: [BEFORE.threads[1], BEFORE.threads[2], "idle: Pick a name"],
		},
	});
	assert.equal(await page!.browser.evaluate("document.querySelector('[data-overview] button')"), null);
	await world.as(async (ctx) => {
		const pi = await ctx.get(Workspace, { workspace: PI_WORKSPACE });
		await withTicks(pi, "share")!.unsetRole({ party: { kind: "person", person: noor!.person } }, ctx);
	});
	await page!.browser.wait("document.querySelector('[data-overview-project]') === null");
	world.go("second");
	world.go("end");
});

it("leaves another plugin's page as it is where Projects isn't installed", async () => {
	page = await openPage(
		{ plugins: [await consumerCopy()], as: owner, viewport: DESKTOP, ownServer: "without this plugin" },
		context,
	);
	await page.open(APP);
	await page.browser.wait("document.querySelector('[data-overview]') !== null");
	await new Promise((done) => setTimeout(done, 1_000));
	assert.equal(await page.browser.text("[data-overview]"), "");
	assert.deepEqual(page.browser.errors, []);
	assert.deepEqual(page.server.errors, []);
});
