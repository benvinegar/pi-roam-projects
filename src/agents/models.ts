// The models a person offers the orchestrator for its threads: which of them a `spawn` or `update` call names (the
// orchestrator also chooses the thinking level, the effort, itself), and how the list is written for the orchestrator
// and edited on the page.

import { type ModelChoice, THINKING_LEVELS, type ThinkingLevel } from "@earendil-works/pi-roam/v1/harness";
import type { PoolModel } from "../../contract.ts";

/** Whether two entries name the same model, whatever else they hold (a thinking level). */
export function sameModel(
	a: { readonly provider: string; readonly model: string },
	b: { readonly provider: string; readonly model: string },
): boolean {
	return a.provider === b.provider && a.model === b.model;
}

/** `value` as a thinking level, or `undefined` when it names none. */
function thinkingOf(value: unknown): ThinkingLevel | undefined {
	return typeof value === "string" && (THINKING_LEVELS as readonly string[]).includes(value)
		? (value as ThinkingLevel)
		: undefined;
}

/**
 * The choice a call's `model` argument makes from `pool`: its `provider` and `model` must be one of the pool, and its
 * `thinking` a thinking level the orchestrator chose. `undefined` when either is missing or the model isn't in the pool.
 */
export function fromPool(value: unknown, pool: readonly PoolModel[]): ModelChoice | undefined {
	if (typeof value !== "object" || value === null) return undefined;
	const { provider, model, thinking } = value as {
		readonly provider?: unknown;
		readonly model?: unknown;
		readonly thinking?: unknown;
	};
	if (typeof provider !== "string" || typeof model !== "string") return undefined;
	const level = thinkingOf(thinking);
	if (level === undefined) return undefined;
	const entry = pool.find((choice) => sameModel(choice, { provider, model }));
	return entry === undefined ? undefined : { provider: entry.provider, model: entry.model, thinking: level };
}

/** How the pool is written for the orchestrator: `provider/model`, comma-separated. */
export function poolWords(pool: readonly PoolModel[]): string {
	return pool.map((choice) => `${choice.provider}/${choice.model}`).join(", ");
}

/** Why a call was refused: the models to choose from, and that the effort is the orchestrator's to choose. */
export function chooseModelText(pool: readonly PoolModel[]): string {
	return (
		`projects: the person chose the models threads may run on: ${poolWords(pool)}. ` +
		"Give spawn the one that fits the work as `model` (`{ provider, model, thinking }`), choosing the thinking level " +
		`(the effort: ${THINKING_LEVELS.join(", ")}) yourself; a call naming another model, or without a thinking level, is refused.`
	);
}

/** `pool` with the model `choice` names: the same model kept once, else added at the end. */
export function withModel(
	pool: readonly PoolModel[],
	choice: { readonly provider: string; readonly model: string },
): PoolModel[] {
	const entry = { provider: choice.provider as PoolModel["provider"], model: choice.model as PoolModel["model"] };
	const at = pool.findIndex((each) => sameModel(each, entry));
	return at !== -1 ? [...pool] : [...pool, entry];
}

/** `pool` without the model `choice` names. */
export function withoutModel(
	pool: readonly PoolModel[],
	choice: { readonly provider: string; readonly model: string },
): PoolModel[] {
	return pool.filter((each) => !sameModel(each, choice));
}

/**
 * What `thread-model` held at `from` reads as in version 3 (the pool `{ provider, model }`, the effort no longer
 * stored): version 1 kept one model choice or none, version 2 a list of choices; a model kept once, in order.
 */
export function poolFromStored(old: unknown, from: number): PoolModel[] {
	const choices: readonly unknown[] =
		from === 1 ? (old === null || old === undefined ? [] : [old]) : Array.isArray(old) ? old : [];
	const pool: PoolModel[] = [];
	for (const choice of choices) {
		if (typeof choice !== "object" || choice === null) continue;
		const { provider, model } = choice as { readonly provider?: unknown; readonly model?: unknown };
		if (typeof provider !== "string" || typeof model !== "string") continue;
		const entry = { provider: provider as PoolModel["provider"], model: model as PoolModel["model"] };
		if (!pool.some((each) => sameModel(each, entry))) pool.push(entry);
	}
	return pool;
}
