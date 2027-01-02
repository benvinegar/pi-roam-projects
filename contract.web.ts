// What other plugins' pages use of this plugin: the person's projects as live data, and the project panel of a session's
// area, so other code can open it. `docs/for-plugins.md` shows how. It imports Pi Roam only: a plugin that can't
// install packages may take a copy of this file.

import type { EpochMs, KindName, SessionId, ThingId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { plugin } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";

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

/**
 * How an open thread stands, as the panel groups them: it asked a question (`needs`), is ready for review, failed, is at
 * work, waits for something that is no person (`waiting`), or rests with nothing for anyone (`idle`).
 */
export type ThreadState = "needs" | "ready" | "failed" | "working" | "waiting" | "idle";

/** A pull request a thread works on, as Projects last read it from GitHub. */
export type PullRequest = {
	readonly url: string;
	readonly number: number;
	/** `unknown`: not read yet, or not written by the account signed in to `gh`; then it has no title and no checks. */
	readonly state: "open" | "draft" | "merged" | "closed" | "unknown";
	readonly checks: "none" | "running" | "passed" | "failed" | undefined;
	readonly title: string | undefined;
};

/** A thread that isn't resolved. */
export type ProjectThread = {
	readonly conversation: ConversationKey;
	readonly name: string;
	readonly state: ThreadState;
	/** The question it waits on, else the line it set itself. */
	readonly line: string | undefined;
	readonly lastActivityAt: EpochMs;
	readonly pullRequests: readonly PullRequest[];
	/** Opens it in the project's panel. */
	readonly href: string;
};

/** A document, widget, board or other thing that lives in the project and that people open. */
export type ProjectArtifact = {
	readonly thing: ThingId;
	readonly kind: KindName;
	readonly name: string;
	readonly lastActivityAt: EpochMs;
	/** Opens it in the project. */
	readonly href: string;
};

/** A project of the person's. */
export type Project = {
	readonly session: SessionId;
	readonly name: string;
	readonly lastActivityAt: EpochMs;
	/** How many of its conversations, its own chat and its threads, wait for an answer this person may give. */
	readonly waiting: number;
	/** What needs the person first, then the newest. None given: not read yet, or not for this person to read. */
	readonly threads: readonly ProjectThread[] | undefined;
	/** The newest first, one page of them. None given: as for `threads`. */
	readonly artifacts: readonly ProjectArtifact[] | undefined;
	/** Opens the project. */
	readonly href: string;
};

/** The person's projects now. */
export type ProjectsNow =
	| { readonly kind: "loading" }
	| { readonly kind: "failed"; readonly error: string }
	| {
			readonly kind: "ready";
			/** Those in the person's sidebar, the newest activity first. */
			readonly projects: readonly Project[];
			/** Reads the next page of projects; none once all are here. */
			readonly more: (() => void) | undefined;
			/** Asks for a name and a folder, makes the project and opens it; none where the person may make none. */
			readonly newProject: (() => void) | undefined;
	  };

/**
 * The person's projects, live: draws what `children` makes of them, again whenever they change. It reads as the person
 * whose page it is, so it has only what they may see. `useComponent(ProjectsFeed)` is `undefined` while Projects isn't
 * installed or is off. Call no hooks in `children`. Later versions only add to what it gives.
 */
export const ProjectsFeed = projectsWeb.component<{ readonly children: (now: ProjectsNow) => ReactNode }>("feed");
