// A project's artifacts in the panel: which its first tab shows, in which order, and what is new to the reader. No page or
// server code.

import type { EpochMs } from "@earendil-works/pi-roam/v1";
import type { Changed, Pin } from "../../contract.ts";

/** How many rows of cards there are room for above the threads. */
const ROWS = 2;

/**
 * The artifacts shown above the threads, of `rows` (the last made or changed first), where `columns` cards fit side by side: the
 * pinned ones, the newest pin first, then the others. Where not all fit, pins take one row at most: what is new shows.
 */
export function firstArtifacts<R extends { readonly row: string }>(
	rows: readonly R[],
	pins: readonly Pin[],
	columns: number,
): readonly R[] {
	const room = columns * ROWS;
	const pinned = pins
		.flatMap((pin) => (pin.kind === "thing" ? (rows.find(({ row }) => row === pin.thing) ?? []) : []))
		.toReversed()
		.slice(0, rows.length > room ? columns : room);
	return [...pinned, ...rows.filter((row) => !pinned.includes(row))].slice(0, room);
}

type Made = { readonly row: string; readonly touchedAt: EpochMs };

/** When an artifact was made or, as far as the project knows, last changed: Pi's own list only says the first. */
export function lastChange({ row, touchedAt }: Made, changed: Changed): EpochMs {
	const at = changed[row];
	return at === undefined || at < touchedAt ? touchedAt : at;
}

/** `rows`, the last made or changed first; those of one time stay as they come. */
export function byLastChange<R extends Made>(rows: readonly R[], changed: Changed): readonly R[] {
	return rows.toSorted((a, b) => lastChange(b, changed) - lastChange(a, changed));
}

/** `rows` in the order `kept` has them; those it lacks last. */
export function inOrder<R extends { readonly row: string }>(rows: readonly R[], kept: readonly string[]): readonly R[] {
	const places = new Map(kept.map((row, place) => [row, place]));
	const placeOf = ({ row }: R) => places.get(row) ?? kept.length;
	return rows.toSorted((a, b) => placeOf(a) - placeOf(b));
}

export type Mark = "new" | "updated";

/**
 * What an artifact is to someone who last opened it as it was at `opened` (never: none). What was made before `since` and
 * never opened counts as seen by then.
 */
export function markOf(
	{ row, touchedAt }: Made,
	changed: Changed,
	opened: number | undefined,
	since: number,
): Mark | undefined {
	if (opened === undefined && touchedAt > since) return "new";
	return lastChange({ row, touchedAt }, changed) > (opened ?? since) ? "updated" : undefined;
}
