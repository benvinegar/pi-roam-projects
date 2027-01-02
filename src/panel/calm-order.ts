// The order of a list that changes by itself, held while someone is at it: nothing moves away under a pointer.

import { usePaneShown } from "@earendil-works/pi-roam/v1/web/layout";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { inOrder } from "../shared/artifacts.ts";

/** How long the pointer must have been elsewhere before the list takes its new order. */
const CALM_MS = 1_000;

/** Whether someone may be about to press something in `box`: a pointer or the keyboard is there, or a menu is open. */
const isBusy = (box: HTMLElement) =>
	box.matches(":hover") || box.querySelector(":focus-visible, [data-popup-open]") !== null;

/**
 * `rows` in the order the list last took, and what goes on the list's element. It takes a new one while it doesn't show,
 * and once the pointer and the keyboard have left it for a moment. A finger gives no sign before it presses: on a touch
 * screen the list takes it only when it shows again. What is new meanwhile comes last. `ready`: all rows are in.
 */
export function useCalmOrder<R extends { readonly row: string }>(
	rows: readonly R[],
	ready: boolean,
): readonly [readonly R[], (box: HTMLElement | null) => void] {
	const [kept, setKept] = useState<readonly string[]>();
	const [box, setBox] = useState<HTMLElement | null>(null);
	const shown = usePaneShown();
	const due = ready && !(kept?.length === rows.length && rows.every(({ row }, place) => row === kept[place]));
	const take = useEffectEvent(() => setKept(rows.map(({ row }) => row)));
	const first = kept === undefined;
	useEffect(() => {
		if (!due) return;
		if (first || box === null || !shown || document.hidden) {
			take();
			return;
		}
		const again = () => take();
		document.addEventListener("visibilitychange", again);
		let calm = false;
		const looks = matchMedia("(hover: hover)").matches
			? setInterval(() => {
					const now = !isBusy(box);
					if (now && calm) take();
					calm = now;
				}, CALM_MS / 2)
			: undefined;
		return () => {
			document.removeEventListener("visibilitychange", again);
			clearInterval(looks);
		};
	}, [due, first, box, shown]);
	return [useMemo(() => (kept === undefined ? rows : inOrder(rows, kept)), [rows, kept]), setBox];
}
