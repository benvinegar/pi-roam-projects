// The automations living in a session, which another plugin makes and runs: github.com/badlogic/pi-roam-automation. Read
// off Pi's own list of the session's things, as it is: nothing of that plugin is imported, and what it says of one may be
// missing or another thing in a later version. No page code.

import type { SelectionRow, ThingId } from "@earendil-works/pi-roam/v1";

/** The kind of its things. */
export const AUTOMATION = "badlogic.automation.schedule";

/** An automation as the panel lists it. */
export type Automation = {
	readonly thing: ThingId;
	readonly name: string;
	/** Whether it waits for its next run, is paused or is done; none where that isn't known. */
	readonly phase: "waiting" | "paused" | "done" | undefined;
	/** When it runs next, while it waits. */
	readonly next: number | undefined;
	/** Whether its last run failed. */
	readonly failed: boolean;
};

/** The latest time a `Date` holds. */
const LAST = 8.64e15;
const PHASES = ["waiting", "paused", "done"] as const;

/** Those of `rows` that are automations: the next to run first, then the paused and the done. */
export function automationsIn(
	rows: readonly Pick<SelectionRow, "row" | "kind" | "name" | "summary">[],
): readonly Automation[] {
	const rank = ({ phase }: Automation) => (phase === undefined ? PHASES.length : PHASES.indexOf(phase));
	return rows
		.filter(({ kind }) => kind === AUTOMATION)
		.map(({ row, name, summary }): Automation => {
			const phase = PHASES.find((one) => one === summary?.phase);
			const at = summary?.nextAt;
			return {
				// A row of this kind is a thing.
				thing: row as ThingId,
				name,
				phase,
				next: phase === "waiting" && typeof at === "number" && at > 0 && at <= LAST ? at : undefined,
				failed: summary?.failed === true,
			};
		})
		.sort((a, b) => rank(a) - rank(b) || (a.next ?? LAST) - (b.next ?? LAST) || (a.name < b.name ? -1 : 1));
}

const DAY_MS = 86_400_000;

/** When `at` is, seen from `now`: the time alone today, with the day before it on another. */
export function whenWords(at: number, now: number, locale?: string, timeZone?: string): string {
	const say = (options: Intl.DateTimeFormatOptions, of = at) =>
		new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(of);
	const time = say({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
	const day = (of: number) => say({ dateStyle: "short" }, of);
	if (day(at) === day(now)) return time;
	if (day(at) === day(now + DAY_MS))
		return `${new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(1, "day")}, ${time}`;
	// A day of the week names one day for six days.
	if (at > now && at < now + 6 * DAY_MS) return `${say({ weekday: "long" })}, ${time}`;
	return `${say({ day: "numeric", month: "short" })}, ${time}`;
}
