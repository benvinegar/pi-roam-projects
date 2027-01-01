// Which machines the threads of a new project run on, by the defaults. No server or page code.

import type { Location } from "@earendil-works/pi-roam/v1/harness";
import type { Defaults, Place } from "../../contract.ts";

/**
 * The places a project starts with that works at `own`. `names` are the machines its agents may use, by id: a default one
 * that is gone from Pi or closed to agents isn't among them and is left out. None at all means what it means in a
 * project nobody touched: threads run where the project does.
 */
export function placesOf(
	{ own: withOwn, places }: Pick<Defaults, "own" | "places">,
	own: Location | undefined,
	names: ReadonlyMap<string, string>,
): Place[] {
	const atHome = places.find(({ machine }) => machine === own?.machine);
	const others = places.filter((place) => place !== atHome);
	const runsAtHome = own !== undefined && (withOwn || atHome !== undefined);
	// On its own machine threads start where the project works, not in the home folder.
	const home: Place[] = runsAtHome ? [{ ...own, name: "", vms: atHome?.vms ?? false }] : [];
	const found = [...home, ...others].flatMap((place) => {
		const name = names.get(place.machine);
		return name === undefined ? [] : [{ ...place, name: name.slice(0, 200) }];
	});
	const untouched = found.length === 1 && withOwn && found[0]!.machine === own?.machine && !found[0]!.vms;
	return untouched ? [] : found;
}
