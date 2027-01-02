// A board as a still picture: its items read from the board and drawn here. Pi's own view of a board is a tool, which
// takes keys from the whole page (undo, Space, the pens), lists the reader as looking at it and answers commands, all of
// it also where nobody can press it.

import { idOf, type SessionId, type ThingId } from "@earendil-works/pi-roam/v1";
import { BoardKind, type Item, type ItemStyle } from "@earendil-works/pi-roam/v1/canvas";
import { useThing } from "@earendil-works/pi-roam/v1/web";
import { memo } from "react";
import { type Box, lineOf, pictureBox, strokeOf } from "../shared/board-drawing.ts";
import styles from "../shared/projects.module.css";

const ITEMS = ["items"] as const;

/** The board's drawing, whole; nothing for an empty one and until it is read. */
export function BoardPicture({ session, thing }: { readonly session: SessionId; readonly thing: ThingId }) {
	const board = useThing(BoardKind, session, idOf(BoardKind, { thing, kind: BoardKind.name }), ITEMS);
	const items = board.kind === "ready" ? board.held.data.items.rows : [];
	if (items.length === 0) return null;
	const { x, y, w, h } = pictureBox(items);
	return (
		<svg aria-hidden="true" className={styles.boardPicture} data-projects-board="" viewBox={`${x} ${y} ${w} ${h}`}>
			{items.map((item) => (
				<Drawn item={item} key={item.id} />
			))}
		</svg>
	);
}

/** The board's colours, as Pi's view of it has them. */
const COLORS: Readonly<Record<ItemStyle["color"], string>> = {
	ink: "var(--semantic-color-text-primary)",
	gray: "var(--semantic-color-text-secondary)",
	red: "var(--semantic-color-text-message-sender-2)",
	orange: "var(--semantic-color-background-fill-data-viz-200)",
	yellow: "var(--semantic-color-text-message-sender-6)",
	green: "var(--semantic-color-text-message-sender-3)",
	blue: "var(--semantic-color-text-message-sender-1)",
	violet: "var(--semantic-color-text-message-sender-4)",
};
const WIDTHS: Readonly<Record<ItemStyle["stroke"], number>> = { thin: 2, medium: 4, thick: 8 };
const FILLED: Readonly<Record<ItemStyle["fill"], number>> = { none: 0, tint: 0.18, solid: 1 };

/** One item, drawn again only when it changed. */
const Drawn = memo(function Drawn({ item }: { readonly item: Item }) {
	const { x, y, w, h, rotation, style, body } = item;
	const color = COLORS[style.color];
	const width = WIDTHS[style.stroke];
	const look = {
		fill: "none",
		stroke: color,
		strokeLinecap: "round",
		strokeLinejoin: "round",
		strokeWidth: width,
		transform: rotation === 0 ? undefined : `rotate(${(rotation * 180) / Math.PI} ${x + w / 2} ${y + h / 2})`,
	} as const;
	const filled = { ...look, fill: color, fillOpacity: FILLED[style.fill] };
	switch (body.kind) {
		case "pencil":
			return <path {...look} d={strokeOf(body.points, item)} />;
		case "rect":
			return <rect {...filled} height={h} width={w} x={x} y={y} />;
		case "ellipse":
			return <ellipse {...filled} cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} />;
		case "line":
			return <path {...look} d={lineOf(body, item, Math.max(10, width * 4))} />;
		case "text":
			return <Words box={item} color={color} size={body.size} text={body.text} turned={look.transform} />;
	}
});

/** A text, which wraps at its box's width in the page's own font, a little wider than the one the box was measured in. */
function Words({
	box: { x, y, w, h },
	text,
	size,
	color,
	turned,
}: {
	readonly box: Box;
	readonly text: string;
	readonly size: number;
	readonly color: string;
	readonly turned: string | undefined;
}) {
	return (
		<foreignObject
			height={Math.max(h, size * 1.4)}
			overflow="visible"
			transform={turned}
			width={Math.max(w, 1) * 1.3 + size}
			x={x}
			y={y}
		>
			<div className={styles.boardWords} style={{ color, fontSize: size }}>
				{text}
			</div>
		</foreignObject>
	);
}
