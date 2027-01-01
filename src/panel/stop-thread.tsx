// Stop from a thread's row, its menu's or the one beside a quiet thread: the Stop its own composer has, one press. What
// the thread did stays as it is.

import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { messages } from "../../messages.ts";
import styles from "../shared/projects.module.css";

const NO_READ = [] as const;

/** Stops a thread: `press` does it, `pending` until it did, `error` why it couldn't. */
export type Stop = { readonly press: () => void; readonly pending: boolean; readonly error: string | undefined };

export function useStop(session: SessionId, conversation: ConversationKey): Stop {
	// Reached once pressed: the list alone never wakes the session's worker.
	const [pressed, setPressed] = useState(false);
	const hold = useHeld(AgentConversation, pressed ? { session, conversation } : undefined, NO_READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const stop = held?.can.stop;
	const { run, error } = useAction(held);
	const [done, setDone] = useState(false);
	useEffect(() => {
		if (stop === undefined || done) return;
		setDone(true);
		void run((ctx) => stop.abort(ctx)).then((result) => {
			// Refused: the button is there again, with why beside it.
			if (result.kind !== "done") setPressed(false);
			setDone(result.kind === "done");
		});
	}, [stop, done, run]);
	const lost = pressed && (hold.kind === "unavailable" || hold.kind === "failed");
	return {
		press: () => {
			setDone(false);
			setPressed(true);
		},
		pending: pressed && !lost,
		error: hold.kind === "failed" ? hold.error : error,
	};
}

export function StopThread({ name, stop }: { readonly name: string; readonly stop: Stop }) {
	const { t } = useMessages(messages);
	return (
		<Button
			aria-label={t("stopThread", name)}
			className={styles.quietStop}
			data-projects-stop=""
			density="compact"
			hierarchy="tertiary"
			onClick={stop.press}
			pending={stop.pending}
		>
			{t("stop")}
		</Button>
	);
}
