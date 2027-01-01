// Which of a project's artifacts the panel's first tab shows. No page or server code.

import type { Pin } from "../../contract.ts";

/** How many rows of cards there are room for above the threads. */
const ROWS = 2;

/**
 * The artifacts shown above the threads, of `rows` (the newest first), where `columns` cards fit side by side: the
 * pinned ones, the newest pin first, then the newest. Where not all fit, pins take one row at most: what is new shows.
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
