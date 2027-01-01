// A thread's menu, opened as Pi's own sidebar rows open theirs: a right click, a long press or the row menu's key on the
// row, and a … that shows while the row is pointed at or has the keyboard's focus. On a phone the … is always there and
// opens the row's sheet.

import { IconButton } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	ActionRow,
	CheckIcon,
	type Command,
	ContextMenu,
	ForumIcon,
	HistoryIcon,
	LinkIcon,
	Menu,
	MoreHorizIcon,
	RowList,
	RowSheet,
	StopCircleIcon,
	useKeyMatch,
	useLinks,
	useMessages,
	useNarrowViewport,
	usePopup,
	usePublicHref,
	VisibilityIcon,
	VisibilityOffIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, Fragment, type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { ThreadsPane } from "../../contract.web.ts";
import { messages } from "../../messages.ts";
import styles from "../shared/projects.module.css";
import type { ThreadAct } from "../shared/thread-acts.ts";

/** Pi's own "Open row menu", by its name: the keys a person gave it open this menu too. */
const OPEN_ROW_MENU: Command = { id: "pi.coding.open-row-menu", title: messages.message("threadOptions", "") };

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
	const narrow = useNarrowViewport();
	const context = usePopup();
	const more = usePopup();
	const [sheet, setSheet] = useState(false);
	const isMenuKey = useKeyMatch(OPEN_ROW_MENU);
	// Where the key was pressed: closing the menu gives it the focus back, not the ….
	const keyedFrom = useRef<HTMLElement | null>(null);
	const button = (
		<IconButton
			aria-label={t("threadOptions", name)}
			className={styles.threadMore}
			data-projects-thread-more=""
			density="compact"
			hierarchy="tertiary"
			onClick={narrow ? () => setSheet(true) : undefined}
		>
			<MoreHorizIcon />
		</IconButton>
	);
	if (acts.length === 0) return <div className={styles.threadHead}>{children}</div>;
	if (narrow)
		return (
			<div className={styles.threadHead} data-narrow="">
				{children}
				{quick}
				{button}
				{sheet ? (
					<RowSheet
						data={{ "data-projects-thread-sheet": "" }}
						Icon={ForumIcon}
						line={stand}
						onClose={() => setSheet(false)}
						title={name}
					>
						{({ close }) =>
							acts.map((run) => (
								<RowList key={run[0]}>
									{run.map((act) => (
										<ActionRow
											data={{ "data-projects-act": act }}
											Icon={ICONS[act]}
											key={act}
											label={t(WORDS[act])}
											onChoose={() => {
												close();
												onAct(act);
											}}
											plain
										/>
									))}
								</RowList>
							))
						}
					</RowSheet>
				) : null}
			</div>
		);
	const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		const { target } = event;
		// A press in the open menu comes here through React, and is the menu's own.
		if (!(target instanceof HTMLElement) || !event.currentTarget.contains(target) || !isMenuKey(event.nativeEvent))
			return;
		event.preventDefault();
		keyedFrom.current = target;
		more.onOpenChange(true);
	};
	const items = (parts: Pick<typeof Menu, "Item" | "Separator">) =>
		acts.map((run, index) => (
			<Fragment key={run[0]}>
				{index === 0 ? null : <parts.Separator />}
				{run.map((act) => {
					const Icon = ICONS[act];
					return (
						<parts.Item closeOnClick data-projects-act={act} icon={<Icon />} key={act} onClick={() => onAct(act)}>
							{t(WORDS[act])}
						</parts.Item>
					);
				})}
			</Fragment>
		));
	// As Pi's rows: only the keyboard gets its place back, so a click leaves no ring on the ….
	const finalFocus = (how: string) => {
		const from = keyedFrom.current;
		keyedFrom.current = null;
		return how === "keyboard" || how === "" ? (from ?? true) : false;
	};
	return (
		<ContextMenu.Root popup={context}>
			<ContextMenu.Trigger onKeyDown={onKeyDown} render={<div className={styles.threadHead} />}>
				{children}
				{quick}
				<Menu.Root popup={more}>
					<Menu.Trigger render={button} />
					<Menu.Portal>
						<Menu.Positioner align="end" sideOffset={4}>
							<Menu.Popup data-projects-thread-menu="" finalFocus={finalFocus}>
								{items(Menu)}
							</Menu.Popup>
						</Menu.Positioner>
					</Menu.Portal>
				</Menu.Root>
			</ContextMenu.Trigger>
			<ContextMenu.Portal>
				<ContextMenu.Positioner>
					<ContextMenu.Popup data-projects-thread-menu="" finalFocus={finalFocus}>
						{items(ContextMenu)}
					</ContextMenu.Popup>
				</ContextMenu.Positioner>
			</ContextMenu.Portal>
		</ContextMenu.Root>
	);
}
