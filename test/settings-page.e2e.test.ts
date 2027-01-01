// The plugin's page in Pi's settings, in the real app: the defaults of new projects and the list of projects, each
// opening its settings. `PROJECTS_SHOTS=<folder>` keeps screenshots.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type KindName,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Machines } from "@earendil-works/pi-roam/v1/environments";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { DESKTOP, type OpenedPage, openPage, owner, PHONE, person, within } from "@earendil-works/pi-roam/v1/testing";
import { type Defaults, DefaultsKind, type Place, ProjectKind } from "../contract.ts";
import { knownConflicts } from "./card-conflicts.ts";
import { pluginCopy } from "./plugin-copy.ts";
import { UNREACHED } from "./unreached.ts";

type PiCtx = Ctx<PiRoamPrincipal>;
let page: OpenedPage | undefined;
let copy: Awaited<ReturnType<typeof pluginCopy>> | undefined;
afterEach(async () => {
	try {
		await page?.close(context);
	} finally {
		await copy?.remove();
		page = copy = undefined;
	}
});

const SHOTS = process.env.PROJECTS_SHOTS;
const shot = async (name: string) => {
	if (SHOTS === undefined) return;
	await new Promise((done) => setTimeout(done, 600));
	await page!.browser.screenshot(join(SHOTS, `settings-page-${name}.png`));
};

async function openAs(as: NonNullable<Parameters<typeof openPage>[0]>["as"]) {
	copy = await pluginCopy();
	page = await openPage(
		{
			plugins: [copy.dir],
			as,
			viewport: DESKTOP,
			colorScheme: "dark",
			ownServer: "the case builds its own copy",
			idleMs: 60_000,
		},
		context,
	);
	await knownConflicts(page.browser);
	const { server, browser } = page;
	const ann = await owner(server, context);
	const asOwner = <T>(work: (ctx: PiCtx) => Promise<T>) => server.host.root(work, context, { principal: ann });
	const only = async (ctx: PiCtx, workspace: WorkspaceId, kind: KindName) => {
		const { list } = await ctx.get(ThingsList, { workspace, kind, from: "" });
		return (await until(list, ({ rows }) => rows.length > 0, within(kind, ctx))).rows[0]!;
	};
	const pi = await asOwner(
		async (ctx) => (await ctx.get(Workspace, { workspace: PI_WORKSPACE })).info.value.workspace,
	);
	const defaults = async (ctx: PiCtx) =>
		ctx.get(DefaultsKind.contract, {
			workspace: pi,
			thing: idOf(DefaultsKind, await only(ctx, pi, DefaultsKind.name))!,
		});
	const projectIn = async (ctx: PiCtx, workspace: WorkspaceId) =>
		ctx.get(ProjectKind.contract, {
			workspace,
			thing: idOf(ProjectKind, await only(ctx, workspace, ProjectKind.name))!,
		});
	return {
		browser,
		server,
		asOwner,
		pi,
		projectIn,
		addMachine: (name: string) =>
			asOwner(async (ctx) => {
				const top = await ctx.get(Workspace, { workspace: PI_WORKSPACE });
				const input = {
					address: { host: "127.0.0.1", port: 9 },
					hostKeys: [UNREACHED],
					signIn: { kind: "system" },
				};
				const { thing } = await top.makeThing!({ kind: "pi.ssh.host" as KindName, name, input }, ctx);
				const { machines } = await ctx.get(Machines, { workspace: pi });
				await until(machines, ({ rows }) => rows.some((row) => (row.machine as string) === thing), ctx);
				return thing as string as Place["machine"];
			}),
		make: (name: string, folder = "/tmp") =>
			asOwner(async (ctx) => {
				const top = await ctx.get(Workspace, { workspace: PI_WORKSPACE });
				const { machines } = await ctx.get(Machines, { workspace: pi });
				const { rows } = await until(machines, (all) => all.rows.length > 0, ctx);
				const { machine } = rows.find((row) => row.name === "This device")!;
				const location = { kind: "folder", location: { machine, folder } };
				const made = await top.makeWorkspace!(
					{ kind: SessionWorkspace.name, name, input: { model: null, location } } as never,
					ctx,
				);
				const { workspace } = made as { workspace: WorkspaceId };
				const here = await ctx.get(Workspace, { workspace });
				await here.makeThing!({ kind: ProjectKind.name, name, input: {} }, ctx);
				return workspace;
			}),
		set: (next: Parameters<NonNullable<Awaited<ReturnType<typeof defaults>>["change"]>>[0]) =>
			asOwner(async (ctx) => void (await (await defaults(ctx)).change!(next, ctx))),
		/** Waits until the defaults are as `done` says. */
		stored: (done: (now: Defaults) => boolean) =>
			asOwner(async (ctx) => until((await defaults(ctx)).defaults!, done, within("the defaults", ctx))),
		openSettings: async () => {
			await page!.open(`/w/${pi}/-/~settings?app=pi.coding.app`);
			const row = `[...document.querySelectorAll('[data-things-list] button')].find((e) => e.textContent.trim() === 'Projects')`;
			await browser.wait(`${row} !== undefined`);
			await browser.evaluate(`${row}.click()`);
			await browser.settled("[data-projects-defaults]");
		},
		rows: () =>
			browser.evaluate<string[]>(
				`[...document.querySelectorAll('[data-projects-project]')].map((e) => e.innerText.split('\\n').map((s) => s.trim()).filter(Boolean).join(' | '))`,
			),
		/** Waits until the list reads like this. */
		list: async (want: readonly string[]) => {
			const now = `JSON.stringify([...document.querySelectorAll('[data-projects-project]')].map((e) => e.innerText.split('\\n').map((s) => s.trim()).filter(Boolean).join(' | ')))`;
			await browser.wait(`${now} === ${JSON.stringify(JSON.stringify(want))}`);
		},
	};
}

const SHEET = "[data-projects-sheet]";
const sheetGone = `document.querySelector('${SHEET}') === null`;
const box = (place: string) => `${SHEET} [data-projects-place="${place}"] [role="checkbox"]`;
const OWN = `${SHEET} [data-projects-own-machine] [role="checkbox"]`;
const isOn = (selector: string) => `document.querySelector('${selector}')?.getAttribute('aria-checked') === 'true'`;
const isOff = (selector: string) =>
	`(document.querySelector('${selector}')?.disabled || document.querySelector('${selector}')?.getAttribute('aria-disabled') === 'true')`;

it("sets the defaults of new projects, and each project's settings", async () => {
	const w = await openAs(owner);
	const { browser } = w;
	const workshop = await w.addMachine("workshop");
	const trail = await w.make("Trail guide");
	await w.make("Posters");
	await w.openSettings();
	await w.list(["Posters | /tmp", "Trail guide | /tmp"]);
	assert.match(await browser.text("[data-projects-defaults]"), /^Defaults$/);

	await browser.click("[data-projects-defaults]");
	await browser.wait(`${isOn(OWN)} && ${isOff(OWN)}`);
	// It starts in no folder: each project has its own.
	assert.equal(await browser.evaluate(`document.querySelector('${SHEET} button[aria-label^="Threads start"]')`), null);
	// No home folder is known of a machine that never answered, so it is ticked here as it was while it did.
	await w.set({
		places: [
			{
				machine: workshop,
				place: { machine: workshop, name: "workshop", folder: "/home/maya" as never, vms: false },
			},
		],
	});
	await browser.wait(`${isOn(box("workshop"))} && !${isOff(OWN)}`);
	await browser.click(`${SHEET} [data-projects-vms] [role="checkbox"]`);
	await w.stored(({ places }) => places[0]?.vms === true);
	await browser.click(OWN);
	await w.stored(({ own }) => !own);
	await browser.wait(isOff(box("workshop")));
	await browser.click(OWN);
	await w.stored(({ own }) => own);
	await browser.click(`${SHEET} [data-projects-models-choice="any"]`);
	await w.stored(({ threadModels }) => threadModels.choose === "any");
	await browser.click(`${SHEET} [data-projects-reacts] [role="checkbox"]`);
	await w.stored(({ reacts }) => !reacts);
	await browser.back();
	await browser.wait(sheetGone);
	await browser.wait(
		"document.querySelector('[data-projects-defaults]').textContent.includes('2 machines · Any model · No follow-up')",
	);

	// Only the one made now has them.
	await w.make("Waymark");
	await w.list(["Posters | /tmp", "Trail guide | /tmp", "Waymark | /tmp | 2 machines · Any model · No follow-up"]);

	await shot("1-list");
	await browser.click("[data-projects-defaults]");
	await browser.wait(isOn(box("workshop")));
	await shot("2-defaults");
	await browser.back();
	await browser.wait(sheetGone);
	// Another width is another page, with no sheet open.
	await browser.size(PHONE);
	await browser.settled("[data-projects-defaults]");
	await shot("3-list-phone");
	assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
	await browser.click("[data-projects-defaults]");
	await browser.wait(isOn(box("workshop")));
	await shot("4-defaults-phone");
	assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
	await browser.back();
	await browser.wait(sheetGone);
	await browser.size(DESKTOP);
	await browser.settled("[data-projects-defaults]");

	// A project's settings are those behind its gear.
	await browser.click('[data-projects-project="Trail guide"]');
	// Alone, it can't be unticked.
	await browser.wait(`${isOn(box("This device"))} && ${isOff(box("This device"))}`);
	await browser.click(`${SHEET} [data-projects-models-choice="only"]`);
	await w.asOwner(async (ctx) =>
		until((await w.projectIn(ctx, trail)).threadModels!, ({ choose }) => choose === "only", ctx),
	);
	await browser.back();
	await browser.wait(sheetGone);
	await w.list([
		"Posters | /tmp",
		"Trail guide | /tmp | 0 models",
		"Waymark | /tmp | 2 machines · Any model · No follow-up",
	]);

	// An archived project is gone.
	await w.asOwner(async (ctx) => {
		const top = await ctx.get(Workspace, { workspace: PI_WORKSPACE });
		await top.archiveWorkspace!({ workspace: trail, archived: true }, ctx);
	});
	await w.list(["Posters | /tmp", "Waymark | /tmp | 2 machines · Any model · No follow-up"]);

	// A default machine that went says so, and can be taken off.
	await w.asOwner(async (ctx) => {
		const top = await ctx.get(Workspace, { workspace: PI_WORKSPACE });
		await top.removeThing!({ thing: workshop as never }, ctx);
	});
	await browser.click("[data-projects-defaults]");
	await browser.wait(`document.querySelector('${SHEET}')?.textContent.includes('Removed from Pi')`);
	await browser.wait(`${isOn(OWN)} && ${isOff(OWN)}`);
	await browser.click(box("workshop"));
	await w.stored(({ places }) => places.length === 0);

	// Where a new project starts is Pi's own setting.
	await browser.click("[data-projects-session-defaults]");
	await browser.settled("[data-sessions-defaults]");
	await browser.wait(sheetGone);
	await browser.back();
	await browser.settled("[data-projects-project]");
	await browser.click('[data-projects-project="Posters"]');
	// Its machines come last and push the row down.
	await browser.wait(isOn(box("This device")));
	await browser.settled("[data-projects-open]");
	await browser.click("[data-projects-open]");
	await browser.settled('[data-coding-session] [contenteditable="true"]');
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(w.server.errors, []);
});

it("shows a viewer the values, and nothing to change", async () => {
	const w = await openAs(async (server, ctx) => {
		const pi = await server.host.root(
			async (root) => (await root.get(Workspace, { workspace: PI_WORKSPACE })).info.value.workspace,
			ctx,
		);
		return person(server, { name: "Noor", in: [pi], role: "viewer" }, ctx);
	});
	const { browser } = w;
	await w.set({ reacts: false });
	await w.make("Posters");
	await w.openSettings();
	await browser.settled("[data-projects-project]");
	for (const row of ["[data-projects-defaults]", "[data-projects-project]"]) {
		await browser.click(row);
		await browser.settled(`${SHEET} [data-projects-settings]`);
		await browser.wait(`document.querySelector('${SHEET}').textContent.includes('Read only')`);
		assert.equal(
			await browser.evaluate(
				`[...document.querySelectorAll('${SHEET} :is([role="checkbox"], [role="radio"])')].every((e) => e.disabled || e.getAttribute('aria-disabled') === 'true' || e.hasAttribute('data-disabled'))`,
			),
			true,
			row,
		);
		await browser.back();
		await browser.wait(sheetGone);
	}
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(w.server.errors, []);
});
