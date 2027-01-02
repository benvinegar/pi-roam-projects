// Which artifacts a custom view shows before the person opened them. A document's and a board's view only show what is in
// them. A widget is a page with scripts of its own, and what another plugin's kind does in its view isn't known here: those
// wait for a press.

import { idOf, type ThingId } from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";

export const DOCUMENT: string = DocumentKind.name;
export const BOARD: string = BoardKind.name;

const PLAIN: ReadonlySet<string> = new Set([DOCUMENT, BOARD]);

/** Whether an artifact of `kind` only shows what is in it, so that it may show without having been opened. */
export const isPlain = (kind: string): boolean => PLAIN.has(kind);

/** Widget `thing` as an id of its kind. */
export function widgetOf(thing: ThingId) {
	return idOf(WidgetKind, { thing, kind: WidgetKind.name });
}
