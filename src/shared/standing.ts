// When what was said of a thread's work no longer holds. No server or page code.

import type { Notes, Outputs, PullState, Pulls } from "../../contract.ts";

type Output = Outputs[string];

/** What a thread made, without what was said of it. */
export function withoutStatus({ files, pulls }: Output): Output {
	return { files, pulls };
}

const isOver = (is: PullState | undefined) => is?.state === "merged" || is?.state === "closed";

/**
 * The threads whose review is over: ready, and their last open pull request was merged or closed between `before` and
 * `now`. `closed` is when, as GitHub writes it: one that said it is ready after that is so with something else.
 */
export function reviewedNow(
	outputs: Outputs,
	notes: Notes,
	before: Pulls,
	now: Pulls,
	closed: (url: string) => string | undefined,
): readonly string[] {
	return Object.entries(outputs).flatMap(([conversation, { status, pulls }]) => {
		if (status !== "ready" || !pulls.every((url) => isOver(now[url]?.is))) return [];
		const said = notes[conversation]?.at ?? 0;
		const over = pulls.some((url) => {
			const was = before[url]?.is.state;
			const at = Date.parse(closed(url) ?? "");
			return (was === "open" || was === "draft") && (Number.isNaN(at) || at >= said);
		});
		return over ? [conversation] : [];
	});
}

/** What holds of a resting thread, as far as its project knows: what was said of it, else its open pull request. */
export type Standing = "ready" | "waiting" | "pull" | "nothing";

export function standingOf(output: Output | undefined, isSettled: boolean, pulls: Pulls): Standing {
	if (output?.status !== undefined) return output.status;
	// One not read from GitHub yet is most likely just opened, so it counts as open.
	const isOpen = output?.pulls.some((url) => (pulls[url]?.is.state ?? "open") === "open") === true;
	return isOpen && !isSettled ? "pull" : "nothing";
}
