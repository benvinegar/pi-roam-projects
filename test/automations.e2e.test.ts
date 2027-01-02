// The Automation plugin's automations in the panel, by a stand-in of its kind (`test/automation`), and what a run of one is
// to the orchestrator: in the real app, with real workers and scripted models. `PROJECTS_SHOTS=<folder>` keeps screenshots.
import assert from "node:assert/strict";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	type KindName,
	SIGN_IN_STORAGE,
	sessionOf,
	type ThingId,
	Workspace,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { DESKTOP, type OpenedPage, openPage, owner, PHONE } from "@earendil-works/pi-roam/v1/testing";
import type { Summary } from "./automation/contract.ts";
import { knownConflicts } from "./card-conflicts.ts";
import { finals, isBusy, openWorld, type World } from "./session-world.ts";

let w: World | undefined;
let page: OpenedPage | undefined;
let folder: string | undefined;
afterEach(async () => {
	try {
		await page?.close(context);
	} finally {
		await w?.close();
		if (folder !== undefined) await rm(folder, { recursive: true, force: true });
		page = w = folder = undefined;
	}
});

const KIND = "badlogic.automation.schedule" as KindName;
const LIST = "[data-projects-automations]";
const ROW = "[data-projects-automation]";

const DAY = 86_400_000;
const nine = (days: number) => new Date(new Date().setHours(9, 0, 0, 0) + days * DAY).getTime();
const waiting = (nextAt: number, failed = false) =>
	({ phase: "waiting", rank: 0, nextAt, once: false, failed }) as Summary;
const PAUSED = { phase: "paused", rank: 1, once: false, failed: false } as Summary;
const DONE = { phase: "done", rank: 2, once: true, failed: false } as Summary;

/** A project, with the stand-in. */
async function project(
	options: {
		readonly viewport?: typeof DESKTOP;
		/** Without the stand-in at first. */
		readonly later?: boolean;
		readonly main?: (world: World) => readonly string[];
	} = {},
) {
	folder = await mkdtemp(join(tmpdir(), "pi-automation-"));
	const other = join(folder, "automation");
	await cp(fileURLToPath(new URL("./automation", import.meta.url)), other, { recursive: true });
	w = await openWorld(async (plugins) => {
		page = await openPage(
			{
				plugins: options.later === true ? plugins : [...plugins, other],
				as: owner,
				viewport: options.viewport ?? DESKTOP,
				colorScheme: "dark",
				ownServer: "each case builds its own copies, and one applies an edit",
				idleMs: 60_000,
			},
			context,
		);
		return page.server;
	});
	await w.start({
		main: options.main?.(w) ?? [
			w.code('await spawn("Save maps for offline use", "t0t: go");'),
			"I started a thread for the maps.",
			"The maps work offline now.",
			...Array.from({ length: 5 }, () => "Noted."),
		],
		t0t: ["Maps are saved."],
	});
	await knownConflicts(page!.browser);
	return { world: w, browser: page!.browser };
}

const add = (world: World, name: string, input: Summary): Promise<ThingId> =>
	world.as(async (ctx) => {
		const here = await ctx.get(Workspace, { workspace: world.workspace });
		return (await here.makeThing!({ kind: KIND, name, input }, ctx)).thing;
	});
/** The list's rows, each as its name and its line. */
const rows = () =>
	page!.browser.evaluate<readonly string[]>(
		`[...document.querySelectorAll("${ROW}")].map((e) => [...e.children].slice(1).map((part) => part.textContent).join(" | "))`,
	);
const shot = async (name: string) => {
	const to = process.env.PROJECTS_SHOTS;
	if (to === undefined) return;
	await new Promise((done) => setTimeout(done, 700));
	await page!.browser.screenshot(`${to}/${name}.png`);
};

async function four(world: World) {
	await add(world, "Call the dentist", DONE);
	await add(world, "Dependency audit", PAUSED);
	const late = await add(world, "Check the release queue", waiting(nine(1), true));
	await add(world, "Write down the battery numbers", waiting(nine(3)));
	return late;
}

it("lists them below the threads at work, follows them, and leads to their own page", async () => {
	const { world, browser } = await project();
	await world.write("Save maps for offline use, please");
	await world.reports(1);
	const late = await four(world);
	await page!.open(world.path);
	await browser.wait(`document.querySelectorAll("${ROW}").length === 4`);
	const weekday = new Intl.DateTimeFormat("en", { weekday: "long" }).format(nine(3));
	assert.deepEqual(await rows(), [
		"Check the release queue | Last run failed · Next run: tomorrow, 09:00",
		`Write down the battery numbers | Next run: ${weekday}, 09:00`,
		"Dependency audit | Paused",
		"Call the dentist | Done",
	]);
	assert.match(await browser.text(LIST), /^Automations · 4/);
	await shot("1-wide");
	assert.equal(
		await browser.evaluate(
			`document.querySelector("${LIST}").compareDocumentPosition(document.querySelector('[data-projects-group="idle"]')) & 4`,
		),
		4,
		"above the threads at rest",
	);
	// A later run that went well, as that plugin says it.
	await world.as(async (ctx) => {
		const ref = (await ctx.get((await import("./automation/contract.ts")).AutomationKind.contract, {
			workspace: world.workspace,
			thing: late as never,
		})) as { readonly say?: (summary: Summary, ctx: unknown) => Promise<unknown> };
		await ref.say!(waiting(nine(4)), ctx);
	});
	await browser.wait(`!document.querySelector("${LIST}").textContent.includes("failed")`);
	assert.match((await rows())[0]!, /battery numbers/, "the next to run is first");
	await browser.type("[data-projects-panel] input", "battery");
	await browser.wait(`document.querySelectorAll("${ROW}").length === 1`);
	await browser.click(ROW);
	await browser.wait(`document.querySelector("[data-stand-in]") !== null`);
	assert.deepEqual(browser.errors, []);
});

it("shows nothing without one, or while their page or all of that plugin is missing, and comes back with it", async () => {
	const { world, browser } = await project();
	await page!.open(world.path);
	await browser.settled("[data-projects-no-threads]");
	assert.equal(await browser.evaluate(`document.querySelector("${LIST}")`), null);
	await four(world);
	await browser.wait(`document.querySelectorAll("${ROW}").length === 4`);
	// A test's server can't switch a plugin off: here its facets are emptied, as one that is off gives nothing.
	const other = join(folder!, "automation");
	const leave = async (...gives: readonly string[]) => {
		for (const name of ["server.ts", "web.tsx"]) {
			if (gives.includes(name))
				await cp(fileURLToPath(new URL(`./automation/${name}`, import.meta.url)), join(other, name));
			else
				await writeFile(
					join(other, name),
					'import { defineFacet } from "@earendil-works/pi-roam/v1";\nexport default defineFacet(() => {});\n',
				);
		}
		await page!.server.apply(context);
	};
	await leave("server.ts");
	await browser.wait(
		`document.querySelector("[data-projects-no-threads]") !== null && document.querySelector("${LIST}") === null`,
	);
	await leave();
	await new Promise((done) => setTimeout(done, 500));
	await browser.wait(
		`document.querySelector("[data-projects-no-threads]") !== null && document.querySelector("${LIST}") === null`,
	);
	await leave("server.ts", "web.tsx");
	await browser.wait(`document.querySelectorAll("${ROW}").length === 4`);
});

it("shows one of a plugin installed after this one, on the open page, after a reload and after a restart", async () => {
	const { world, browser } = await project({ later: true });
	await page!.open(world.path);
	await browser.settled("[data-projects-no-threads]");
	// As the Plugins page installs a folder.
	const { sources } = (await page!.server.host.registry(ServerRuntime, context)).value!.plugins;
	const staged = await sources.stage(join(folder!, "automation"), undefined, context);
	assert.ok(staged.kind === "staged", JSON.stringify(staged));
	await sources.submit([{ kind: "add", staged, turnOn: [] }], context);
	await add(world, "Check the release queue", waiting(nine(1)));
	const there = `document.querySelectorAll("${ROW}").length === 1`;
	await browser.wait(there);
	await browser.reload();
	await browser.wait(there);
	const signIn = `localStorage.getItem(${JSON.stringify(SIGN_IN_STORAGE)})`;
	const token = await browser.evaluate<string>(signIn);
	await world.restart();
	// The server has another port now, so the page another origin, where nobody is signed in yet.
	const origin = `http://127.0.0.1:${world.port}`;
	await browser.open(`${origin}/_pi-roam/signed-in`);
	await browser.evaluate(`localStorage.setItem(${JSON.stringify(SIGN_IN_STORAGE)}, ${JSON.stringify(token)})`);
	await browser.open(`${origin}${world.path}`);
	await browser.wait(there);
	assert.deepEqual(await rows(), ["Check the release queue | Next run: tomorrow, 09:00"]);
});

it("fits a phone", async () => {
	const { world, browser } = await project({ viewport: PHONE });
	await world.write("Save maps for offline use, please");
	await world.reports(1);
	await four(world);
	await page!.open(world.path);
	const tab = `[...document.querySelectorAll('[role="tab"]')].find((e) => e.textContent.includes("Project"))`;
	await browser.wait(`${tab} !== undefined`);
	await browser.evaluate(`${tab}.click()`);
	await browser.wait(`document.querySelectorAll("${ROW}").length === 4`);
	await shot("2-phone");
	assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
});

it("lets a run be a plain request: news comes ahead of it, and its thread reports as any other", async () => {
	const { world } = await project({
		main: (is) => [
			"Ready.",
			is.code('await spawn("Check the queue", "t0t: go");'),
			"A thread checks it.",
			"One new blocker.",
		],
	});
	await world.write("Hello");
	await world.view(undefined, (view) => !isBusy(view) && finals(view).length === 1, "its first answer");
	await world.withProject((is, ctx) => is.setMemory!({ memory: "- The queue moved to the new board", was: "" }, ctx));
	// As that plugin's `runs.ts` sends one.
	await world.asServer(async (ctx) => {
		await (await ctx.get(SessionControl, { session: sessionOf(world.workspace) })).send(
			{
				text: 'Scheduled task "Queue" (schedule 1, every 1d; run 1, previous run none). Do the task below now; your final answer is this run\'s report.\n\nCheck the queue.',
				author: { kind: "plugin", plugin: "badlogic.automation" as never, name: "Schedule: Queue" },
				requestId: "automation:1:1",
				whenBusy: "followUp",
			},
			ctx,
		);
	});
	const [report] = await world.reports(1);
	assert.equal(report!.came, undefined, "no word of a run nobody asked for");
	assert.equal(report!.text, "Maps are saved.");
	const second = JSON.stringify((await world.requests("main"))[1]);
	const [news, task] = [second.indexOf("The queue moved to the new board"), second.indexOf("Do the task below now")];
	assert.ok(news > 0 && task > news, "news of the project first, then the task");
});
