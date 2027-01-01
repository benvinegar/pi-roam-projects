// The models threads run on, as their agents are told them, and which a call may give a thread. Plain text, no state: the
// worker says what the person chose and what is on offer (`offered.ts`).

import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import type { ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import type { ListedModel, ThreadModels } from "../../contract.ts";
import { quoted } from "../shared/plain-text.ts";

/** A model threads may run on: its name, and the provider and model of a call's `model`. */
export type ModelNow = { readonly name: string; readonly provider: string; readonly model: string };

/** Who chooses the models of threads, and with `only` those of the person's list that are on offer. */
export type ModelsNow = { readonly choose: ThreadModels["choose"]; readonly only: readonly ModelNow[] };

/** As it is until a person chooses: a thread starts on the orchestrator's model. */
export const SAME: ModelsNow = { choose: "same", only: [] };

type Named = Pick<ListedModel, "provider" | "model">;

export const sameModel = (a: Named | ModelNow, b: Named | ModelNow) => a.provider === b.provider && a.model === b.model;

/** What `chosen` comes to with `offered` on offer; `undefined`, not known: all that is listed. */
export function modelsNow(chosen: ThreadModels, offered: readonly ProviderRows[] | undefined): ModelsNow {
	if (chosen.choose !== "only") return { choose: chosen.choose, only: [] };
	const only = chosen.only.flatMap(({ provider, model, name }) => {
		if (offered === undefined) return [{ name, provider, model }];
		const found = offered.find((row) => row.provider === provider)?.models.find((info) => info.model === model);
		return found === undefined ? [] : [{ name: found.name, provider, model }];
	});
	return { choose: "only", only };
}

const FITS =
	"that fits its work, with a thinking level: a small lookup or a simple edit needs neither the strongest model nor deep thinking, careful reasoning or a delicate change does";

/** What the orchestrator is told of the models; nothing while threads just start on its own. */
export function modelsWords({ choose, only }: ModelsNow, names: { spawn: string; models: string }): string[] {
	if (choose === "same") return [];
	if (choose === "any")
		return [
			`The person lets you choose the model of each thread, among all on offer: \`tools.${names.models}({})\` lists them. Give ${names.spawn} a \`model\` (\`{ provider, model, thinking }\`) ${FITS}.`,
		];
	if (only.length === 0)
		return [
			"The person chose the models threads may run on, and none of them is on offer now. Until one is, threads run on your model: leave `model` out. Any other is refused.",
		];
	return [
		`The person chose the models threads may run on. Give ${names.spawn} a \`model\` of these ${FITS}. Any other is refused, also when a thread changes its own:`,
		...modelLines(only),
	];
}

/** The news that the models changed. */
export function modelsChange(
	before: ModelsNow,
	now: ModelsNow,
	names: { spawn: string; models: string },
): string | undefined {
	if (JSON.stringify(before) === JSON.stringify(now)) return undefined;
	if (now.choose === "same")
		return "The person no longer chooses models for threads: they start on yours again. Leave `model` out, unless the person asks for another.";
	return ["Which models threads run on has changed. This holds now:", ...modelsWords(now, names)].join("\n");
}

const modelLines = (only: readonly ModelNow[]) =>
	only.map(({ name, provider, model }) => `- ${quoted(name)}: \`${JSON.stringify({ provider, model })}\``);

/**
 * Why a thread may not run on the model a call asks for; `undefined`: it may. `asked` `null` or left out is the
 * orchestrator's, `has` the one the thread runs on, which it may keep, at any thinking level.
 */
export function whyNotModel(
	{ choose, only }: ModelsNow,
	asked: ModelChoice | Named | null | undefined,
	{ has, orchestrator }: { readonly has?: ModelChoice | null | undefined; readonly orchestrator: ModelChoice | null },
): string | undefined {
	if (choose !== "only") return undefined;
	const model = asked ?? orchestrator;
	if (model === null) return undefined;
	if (only.some((each) => sameModel(each, model)) || (has && sameModel(has, model))) return undefined;
	if (only.length === 0)
		return orchestrator !== null && sameModel(orchestrator, model)
			? undefined
			: "projects: none of the models the person chose for threads is on offer, so threads run on the orchestrator's: leave `model` out.";
	return [
		"projects: the person chose the models threads may run on. Give one of these as `model`, with a thinking level, or ask the person to add another in the project's settings:",
		...modelLines(only),
	].join("\n");
}
