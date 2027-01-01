// A thread's menu: what can be done with it now (`threadActs`), on its row in the panel's list.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	CheckIcon,
	ForumIcon,
	HistoryIcon,
	LinkIcon,
	StopCircleIcon,
	useLinks,
	useMessages,
	usePublicHref,
	VisibilityIcon,
	VisibilityOffIcon,
} from "@earendil-works/pi-roam/v1/web";
import type { ComponentType, ReactNode } from "react";
import { ThreadsPane } from "../../contract.web.ts";
import { messages } from "../../messages.ts";
import type { ThreadAct } from "../shared/thread-acts.ts";
import { WithRowMenu } from "./row-menu.tsx";

const ICONS: Readonly<Record<ThreadAct, ComponentType>> = {
	stop: StopCircleIcon,
	resolve: CheckIcon,
	reopen: HistoryIcon,
	unread: VisibilityOffIcon,
	read: VisibilityIcon,
	link: LinkIcon,
};

const WORDS = {
	stop: "stop",
	resolve: "resolve",
	reopen: "reopen",
	unread: "markUnread",
	read: "markRead",
	link: "copyLink",
} as const satisfies Record<ThreadAct, string>;

/** A thread's address, to hand to someone else; none until Pi's own is known, or where nothing can be copied. */
export function useThreadHref(session: SessionId): ((conversation: ConversationKey) => string) | undefined {
	const links = useLinks();
	const publicHref = usePublicHref();
	// A page over plain http has no clipboard.
	if (publicHref === undefined || navigator.clipboard === undefined) return undefined;
	return (conversation) =>
		publicHref(
			links.href(
				{ kind: "workspace", workspace: session },
				{ kind: "app", app: CodingApp, piece: ["~side", ThreadsPane.part, "thread", conversation] },
			),
		);
}

/** A row's head with its menu: `children` the row itself, `quick` what stands before the …. */
export function WithThreadMenu({
	name,
	stand,
	acts,
	onAct,
	quick,
	children,
}: {
	readonly name: string;
	/** How the thread stands, in words: the sheet's line. */
	readonly stand: string;
	readonly acts: readonly (readonly ThreadAct[])[];
	readonly onAct: (act: ThreadAct) => void;
	readonly quick: ReactNode;
	readonly children: ReactNode;
}) {
	const { t } = useMessages(messages);
	return (
		<WithRowMenu
			acts={acts.map((group) =>
				group.map((act) => ({ id: act, Icon: ICONS[act], label: t(WORDS[act]), run: () => onAct(act) })),
			)}
			Icon={ForumIcon}
			line={stand}
			name={name}
			of="thread"
			quick={quick}
		>
			{children}
		</WithRowMenu>
	);
}
