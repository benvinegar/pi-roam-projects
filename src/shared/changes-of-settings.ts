// What a change of a project's settings, or of the defaults of new ones, makes of them. No page code.

import { forbidden, invalid } from "@earendil-works/pi-roam/v1";
import { LISTED_MODELS_MAX, type Place, type ThreadModels, type ThreadModelsChange } from "../../contract.ts";
import { sameModel } from "../agents/models.ts";

/** A machine's change: how threads run on it now, or (no place) that they no longer do. */
export type PlaceChange = { readonly machine: Place["machine"]; readonly place?: Place };

export function changedPlaces(before: readonly Place[], { machine, place }: PlaceChange): Place[] {
	if (place !== undefined && place.machine !== machine)
		throw invalid("args", "projects: a place is of the machine it is set for");
	const at = before.findIndex((one) => one.machine === machine);
	if (place === undefined) return before.filter((one) => one.machine !== machine);
	return at === -1 ? [...before, place] : before.with(at, place);
}

export function changedModels(before: ThreadModels, { choose, add, remove }: ThreadModelsChange): ThreadModels {
	const left = before.only.filter((model) => remove === undefined || !sameModel(model, remove));
	const only = add === undefined || left.some((model) => sameModel(model, add)) ? left : [...left, add];
	if (only.length > LISTED_MODELS_MAX)
		throw forbidden(`projects: at most ${LISTED_MODELS_MAX} models can be listed: remove one first`);
	return { choose: choose ?? before.choose, only };
}
