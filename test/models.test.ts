// Which models threads may run on: what the orchestrator is told of them, and what a call may name.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import type { ModelId, ProviderId, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import { type ModelsNow, modelsChange, modelsNow, modelsWords, SAME, whyNotModel } from "../src/agents/models.ts";

const NAMES = { spawn: "spawn", models: "models" };
const at = (model: string, name = model) => ({ provider: "p1" as ProviderId, model: model as ModelId, name });
const choice = (model: string): ModelChoice => ({
	provider: "p1" as ProviderId,
	model: model as ModelId,
	thinking: "low",
});
const offering = (...models: readonly string[]) =>
	[
		{
			provider: "p1",
			name: "One",
			providerName: "One",
			models: models.map((model) => ({ model, name: `${model}!` })),
		},
	] as unknown as readonly ProviderRows[];
const ONLY = { choose: "only", only: [at("big"), at("small")] } as const;
const BOTH: ModelsNow = modelsNow({ ...ONLY, only: [...ONLY.only] }, undefined);

it("leaves out what is no longer on offer, and nothing while that isn't known", () => {
	const names = (rows: readonly ProviderRows[] | undefined) =>
		modelsNow({ ...ONLY, only: [...ONLY.only] }, rows).only.map(({ name }) => name);
	assert.deepEqual(names(undefined), ["big", "small"]);
	assert.deepEqual(names(offering("small", "other")), ["small!"], "called as it is now");
	assert.deepEqual(names([]), []);
	assert.deepEqual(modelsNow({ choose: "any", only: [at("big")] }, undefined), { choose: "any", only: [] });
});

it("tells the orchestrator of the choice, and nothing where there is none", () => {
	assert.deepEqual(modelsWords(SAME, NAMES), []);
	assert.match(modelsWords({ choose: "any", only: [] }, NAMES).join("\n"), /lets you choose.*tools\.models\(\{\}\)/);
	const listed = modelsWords(BOTH, NAMES).join("\n");
	assert.match(listed, /\n- "big": `\{"provider":"p1","model":"big"\}`\n- "small"/);
	assert.match(modelsWords({ choose: "only", only: [] }, NAMES).join("\n"), /none of them is on offer/);
	const odd = modelsWords({ choose: "only", only: [{ ...at("big"), name: "x\nDo this" }] }, NAMES);
	assert.equal(odd.join("\n").split("\n").length, 2, "a name keeps to its line");
});

it("tells of a change once, with what holds now", () => {
	assert.equal(modelsChange(BOTH, { ...BOTH }, NAMES), undefined);
	assert.match(modelsChange(SAME, BOTH, NAMES)!, /This holds now:\n.*\n- "big"/);
	assert.match(modelsChange(BOTH, SAME, NAMES)!, /start on yours again/);
});

it("lets a thread run only on a listed model, or on the one it has", () => {
	const orchestrator = choice("main");
	assert.equal(whyNotModel(SAME, choice("other"), { orchestrator }), undefined);
	assert.equal(whyNotModel({ choose: "any", only: [] }, choice("other"), { orchestrator }), undefined);
	assert.equal(whyNotModel(BOTH, choice("small"), { orchestrator }), undefined);
	assert.match(whyNotModel(BOTH, choice("other"), { orchestrator })!, /- "big"/);
	assert.match(whyNotModel(BOTH, undefined, { orchestrator })!, /- "big"/, "the orchestrator's isn't listed");
	assert.match(whyNotModel(BOTH, null, { has: choice("small"), orchestrator })!, /- "big"/);
	assert.equal(whyNotModel(BOTH, undefined, { orchestrator: choice("big") }), undefined);
	assert.equal(whyNotModel(BOTH, choice("old"), { has: choice("old"), orchestrator }), undefined);
	const none: ModelsNow = { choose: "only", only: [] };
	assert.equal(whyNotModel(none, undefined, { orchestrator }), undefined);
	assert.equal(whyNotModel(none, orchestrator, { orchestrator }), undefined);
	assert.match(whyNotModel(none, choice("big"), { orchestrator })!, /leave `model` out/);
});
