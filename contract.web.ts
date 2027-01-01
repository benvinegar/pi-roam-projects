// The plugin's page tokens: the project panel of a session's area, so other code can open it.

import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { plugin } from "@earendil-works/pi-roam/v1/web";

/** What the panel shows: the list (none), the project's context or settings, all its artifacts, a custom view, or one thread. */
export type ThreadsSpot =
	| { readonly kind: "context" }
	| { readonly kind: "settings" }
	| { readonly kind: "artifacts" }
	| { readonly kind: "view"; readonly view: string }
	| { readonly kind: "thread"; readonly conversation: ConversationKey }
	| undefined;

export const projectsWeb = plugin("benv.projects");

/** The project panel, beside the orchestrator's conversation. Its id is from when it was called Threads: saved layouts name it. */
export const ThreadsPane = projectsWeb.sidePart<ThreadsSpot>("threads");
