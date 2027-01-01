// The menu of a row in the panel, opened as Pi's own sidebar rows open theirs: a right click, a long press or the row
// menu's key on the row, and a … that shows while the row is pointed at or has the keyboard's focus. On a phone the … is
// always there and opens the row's sheet.

import { IconButton } from "@earendil-works/elanor-react";
import {
	ActionRow,
	type Command,
	ContextMenu,
	Menu,
	MoreHorizIcon,
	RowList,
	RowSheet,
	useKeyMatch,
	useMessages,
	useNarrowViewport,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, Fragment, type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { messages } from "../../messages.ts";
import styles from "../shared/projects.module.css";

/** Pi's own "Open row menu", by its name: the keys a person gave it open this menu too. */
const OPEN_ROW_MENU: Command = { id: "pi.coding.open-row-menu", title: messages.message("rowOptions", "") };

/** One entry of a row's menu. */
export type RowAct = {
	readonly id: string;
	readonly Icon: ComponentType;
	readonly label: string;
	readonly run: () => void;
};

/** A row's head with its menu: `children` the row itself, `quick` what stands before the …. */
export function WithRowMenu({
	of,
	name,
	Icon,
	line,
	acts,
	quick,
	children,
}: {
	/** What the row is, for the style sheet and the tests. */
	readonly of: "thread" | "artifact";
	readonly name: string;
	/** What the sheet shows above its entries. */
	readonly Icon: ComponentType;
	readonly line: string;
	/** The entries, in groups. */
	readonly acts: readonly (readonly RowAct[])[];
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
	const head = of === "thread" ? styles.threadHead : styles.artifactRow;
	const button = (
		<IconButton
			aria-label={t("rowOptions", name)}
			className={styles.threadMore}
			{...{ [`data-projects-${of}-more`]: "" }}
			density="compact"
			hierarchy="tertiary"
			onClick={narrow ? () => setSheet(true) : undefined}
		>
			<MoreHorizIcon />
		</IconButton>
	);
	if (acts.length === 0) return <div className={head}>{children}</div>;
	if (narrow)
		return (
			<div className={head} data-narrow="">
				{children}
				{quick}
				{button}
				{sheet ? (
					<RowSheet
						data={{ [`data-projects-${of}-sheet`]: "" }}
						Icon={Icon}
						line={line}
						onClose={() => setSheet(false)}
						title={name}
					>
						{({ close }) =>
							acts.map((group) => (
								<RowList key={group[0]?.id}>
									{group.map((act) => (
										<ActionRow
											data={{ "data-projects-act": act.id }}
											Icon={act.Icon}
											key={act.id}
											label={act.label}
											onChoose={() => {
												close();
												act.run();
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
		acts.map((group, index) => (
			<Fragment key={group[0]?.id}>
				{index === 0 ? null : <parts.Separator />}
				{group.map((act) => (
					<parts.Item closeOnClick data-projects-act={act.id} icon={<act.Icon />} key={act.id} onClick={act.run}>
						{act.label}
					</parts.Item>
				))}
			</Fragment>
		));
	// As Pi's rows: only the keyboard gets its place back, so a click leaves no ring on the ….
	const finalFocus = (how: string) => {
		const from = keyedFrom.current;
		keyedFrom.current = null;
		return how === "keyboard" || how === "" ? (from ?? true) : false;
	};
	const popup = { [`data-projects-${of}-menu`]: "", finalFocus };
	return (
		<ContextMenu.Root popup={context}>
			<ContextMenu.Trigger onKeyDown={onKeyDown} render={<div className={head} />}>
				{children}
				{quick}
				<Menu.Root popup={more}>
					<Menu.Trigger render={button} />
					<Menu.Portal>
						<Menu.Positioner align="end" sideOffset={4}>
							<Menu.Popup {...popup}>{items(Menu)}</Menu.Popup>
						</Menu.Positioner>
					</Menu.Portal>
				</Menu.Root>
			</ContextMenu.Trigger>
			<ContextMenu.Portal>
				<ContextMenu.Positioner>
					<ContextMenu.Popup {...popup}>{items(ContextMenu)}</ContextMenu.Popup>
				</ContextMenu.Positioner>
			</ContextMenu.Portal>
		</ContextMenu.Root>
	);
}
