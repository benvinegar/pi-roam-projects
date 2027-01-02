// Where a board's items lie in a picture of it. No page or server code.

import type { Item, ItemBody } from "@earendil-works/pi-roam/v1/canvas";

/** A place on a board, in its units. */
export type Box = Pick<Item, "x" | "y" | "w" | "h">;

/** The least of a board a picture shows, about a card's own size: a small drawing isn't blown up. */
const LEAST = { w: 160, h: 78 };

/** How much of the picture stays free around what is drawn. */
const MARGIN = 0.1;

/** The part of the board that holds all of `items`, each turned as it is, with a margin. */
export function pictureBox(items: readonly (Box & Pick<Item, "rotation">)[]): Box {
	let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
	for (const { x, y, w, h, rotation } of items) {
		const [cos, sin] = [Math.abs(Math.cos(rotation)), Math.abs(Math.sin(rotation))];
		const [halfWide, halfHigh] = [(w * cos + h * sin) / 2, (w * sin + h * cos) / 2];
		const [middle, centre] = [x + w / 2, y + h / 2];
		left = Math.min(left, middle - halfWide);
		right = Math.max(right, middle + halfWide);
		top = Math.min(top, centre - halfHigh);
		bottom = Math.max(bottom, centre + halfHigh);
	}
	const w = Math.max((right - left) / (1 - MARGIN), LEAST.w);
	const h = Math.max((bottom - top) / (1 - MARGIN), LEAST.h);
	return { x: (left + right - w) / 2, y: (top + bottom - h) / 2, w, h };
}

/** A stroke as an SVG path, drawn smooth from the middle of each piece to the next as Pi draws it; its points are parts of its box. */
export function strokeOf(points: readonly number[], { x, y, w, h }: Box): string {
	const all = Array.from({ length: points.length / 2 }, (_, at) => {
		return [x + points[2 * at]! * w, y + points[2 * at + 1]! * h] as const;
	});
	const curves = all.slice(1, -1).map(([px, py], at) => {
		const [nextX, nextY] = all[at + 2]!;
		return `Q${px} ${py} ${(px + nextX) / 2} ${(py + nextY) / 2}`;
	});
	return [`M${all[0]!.join(" ")}`, ...curves, `L${all.at(-1)!.join(" ")}`].join("");
}

/** A line with its arrowheads, each wing `head` long, as an SVG path. */
export function lineOf(line: Extract<ItemBody, { kind: "line" }>, { x, y, w, h }: Box, head: number): string {
	const from = [x + line.x1 * w, y + line.y1 * h] as const;
	const to = [x + line.x2 * w, y + line.y2 * h] as const;
	const ends =
		line.arrow === "none"
			? []
			: line.arrow === "end"
				? [[from, to]]
				: ([
						[from, to],
						[to, from],
					] as const);
	const heads = ends.map(([[ax, ay], [bx, by]]) => {
		const back = Math.atan2(ay - by, ax - bx);
		const wing = (turn: number) => `${bx + head * Math.cos(back + turn)} ${by + head * Math.sin(back + turn)}`;
		return `M${wing(Math.PI / 7)}L${bx} ${by}L${wing(-Math.PI / 7)}`;
	});
	return [`M${from.join(" ")}L${to.join(" ")}`, ...heads].join("");
}
