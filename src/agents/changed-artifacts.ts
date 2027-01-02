// What an agent's own calls change of the project's artifacts: a document's or a widget's text, what is drawn on a board.
// Pi's lists say when a thing was made, not when it was last changed, and of a person's typing or drawing nobody is told.
// A call that fails, or leaves everything as it was, counts as none.

import { agentTool, type Context, reportError, type ThingId } from "@earendil-works/pi-roam/v1";
import { type BoardId, BoardKind, type Item, type ItemChange } from "@earendil-works/pi-roam/v1/canvas";
import { type WidgetId, WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { type DocumentId, DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { chord, hook, ToolTask } from "@earendil-works/pi-roam/v1/worker";
import { getThingWith } from "@earendil-works/pi-roam/v1/worker/harness";
import { type ProjectId, ProjectKind } from "../../contract.ts";

type Args = Readonly<Record<string, unknown>>;
type Edit = { readonly old: string; readonly new: string };

/** A tool that changes an artifact: which argument names it, and whether the call would change it, seen before it runs. */
type Changer = {
	readonly names: string;
	readonly changes: (thing: ThingId, args: Args, context: Context) => Promise<boolean>;
};

// What a call names is a thing of its tool's kind, or the tool refuses it, as these do.
const documentText = (thing: ThingId, context: Context) =>
	chord(async (ctx) => {
		const document = await getThingWith(DocumentKind, thing as string as DocumentId, "read", ctx);
		return (await document.readText({}, ctx)).markdown;
	}, context);

const widgetText = (thing: ThingId, context: Context) =>
	chord(async (ctx) => {
		const widget = await getThingWith(WidgetKind, thing as string as WidgetId, "source", ctx);
		return (await widget.readVersion({}, ctx)).html;
	}, context);

const boardItems = (thing: ThingId, context: Context) =>
	chord(async (ctx) => {
		const board = await getThingWith(BoardKind, thing as string as BoardId, "read", ctx);
		return (await board.readItems({}, ctx)).items;
	}, context);

/** `text` with `edits` applied in turn, as Pi applies them. */
export function edited(text: string, edits: readonly Edit[]): string {
	return edits.reduce((now, edit) => now.replace(edit.old, () => edit.new), text);
}

/** Whether `change` leaves `item` another one. */
export function isOther({ style, body, ...box }: Item, { item: _, ...change }: ItemChange): boolean {
	const now: Args = { ...box, ...style, ...(body.kind === "text" ? { text: body.text } : {}) };
	return Object.entries(change).some(([field, value]) => value !== undefined && now[field] !== value);
}

const always = async () => true;

const CHANGERS: ReadonlyMap<string, Changer> = new Map<string, Changer>([
	[
		agentTool(DocumentKind.name, "write"),
		{
			names: "document",
			changes: async (thing, { markdown }, context) => (await documentText(thing, context)) !== markdown,
		},
	],
	[
		agentTool(DocumentKind.name, "edit"),
		{
			names: "document",
			changes: async (thing, { edits }, context) => {
				const text = await documentText(thing, context);
				return edited(text, edits as readonly Edit[]) !== text;
			},
		},
	],
	[
		agentTool(WidgetKind.name, "write"),
		{ names: "widget", changes: async (thing, { html }, context) => (await widgetText(thing, context)) !== html },
	],
	[
		agentTool(WidgetKind.name, "edit"),
		{
			names: "widget",
			changes: async (thing, { edits }, context) => {
				const text = await widgetText(thing, context);
				return edited(text, edits as readonly Edit[]) !== text;
			},
		},
	],
	[agentTool(BoardKind.name, "draw"), { names: "board", changes: always }],
	[
		agentTool(BoardKind.name, "change"),
		{
			names: "board",
			changes: async (thing, { items }, context) => {
				const now = new Map((await boardItems(thing, context)).map((item) => [item.id, item]));
				return (items as readonly ItemChange[]).some((change) => {
					const item = now.get(change.item);
					return item !== undefined && isOther(item, change);
				});
			},
		},
	],
	// What it answers says whether anything was there to erase.
	[agentTool(BoardKind.name, "erase"), { names: "board", changes: always }],
]);

/** Whether a board's call answered that it touched nothing. */
const touchedNothing = (answer: unknown) => {
	const items = (answer as { readonly items?: unknown } | undefined)?.items;
	return Array.isArray(items) && items.length === 0;
};

/** The hook that tells the session's project (`project`, none without one) what its agents changed. */
export function artifactChanges(project: () => ProjectId | undefined) {
	/** Whether each call under way would change something, by its id. */
	const would = new Map<string, boolean>();
	return hook(ToolTask, {
		beforeTool: async (call, _api, context) => {
			const changer = CHANGERS.get(call.name);
			// Asked again as anything wakes the call: what stood there the first time counts.
			if (changer === undefined || project() === undefined || would.has(call.id)) return undefined;
			try {
				would.set(
					call.id,
					await changer.changes(call.arguments[changer.names] as ThingId, call.arguments, context),
				);
			} catch {
				context.abortSignal?.throwIfAborted();
				// What can't be read is the tool's own to refuse; where it doesn't, the call counts as a change.
			}
			return undefined;
		},
		afterTool: async (call, result, _api, context) => {
			const changer = CHANGERS.get(call.name);
			if (changer === undefined) return undefined;
			const changes = would.get(call.id) ?? true;
			would.delete(call.id);
			const to = project();
			if (to === undefined || result.isError === true || !changes || touchedNothing(result.structuredOutput))
				return undefined;
			try {
				const thing = call.arguments[changer.names] as ThingId;
				await chord(
					async (ctx) => (await getThingWith(ProjectKind, to, "write", ctx)).artifactChanged({ thing }, ctx),
					context,
				);
			} catch (error) {
				context.abortSignal?.throwIfAborted();
				// The artifact is changed all the same: it only doesn't say so in the panel.
				reportError("projects: noting that an artifact changed", error, context);
			}
			return undefined;
		},
	});
}
