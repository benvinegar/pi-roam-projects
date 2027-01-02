// All of the project's artifacts as a list, the last made or changed first: a screen of the panel, in the place of its tabs, which a
// search narrows by name and kind. Where the reader was in it stays until they go back: opening an artifact leaves it.

import { Button, IconButton, Text } from "@earendil-works/elanor-react";
import { type EpochMs, matchesWords, type SessionId, type ThingId } from "@earendil-works/pi-roam/v1";
import {
	type Action,
	ArrowBackIcon,
	ErrorLine,
	KeepIcon,
	KeepOffIcon,
	LinkIcon,
	SearchField,
	useAction,
	useKindIcon,
	useLinks,
	useMessages,
	useNames,
	usePageSlot,
	usePublicHref,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { memo, useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef } from "react";
import { projectsWeb } from "../../contract.web.ts";
import { messages } from "../../messages.ts";
import type { Mark } from "../shared/artifacts.ts";
import { useProject } from "../shared/project-hold.ts";
import styles from "../shared/projects.module.css";
import { ArtifactPreview } from "./artifact-preview.tsx";
import { ArtifactMark, PinMark } from "./artifacts.tsx";
import { useCalmOrder } from "./calm-order.ts";
import { type Artifact, useArtifactMarks, useDatedArtifacts } from "./dated-artifacts.ts";
import { type RowAct, WithRowMenu } from "./row-menu.tsx";

const READ = ["pins"] as const;

/** How many rows are drawn at first, and again each time the end of them comes near: hundreds at once take seconds. */
const STEP = 50;

const NONE: readonly never[] = [];

const START = { query: "", top: 0, count: STEP };
/** What was searched for, how far the list was scrolled and how many rows it had, while the page is loaded. */
const Place = projectsWeb.pageSlot<typeof START>("all-artifacts-place", { initial: START });

export function AllArtifacts({
	session,
	onBack,
	takesFocus,
}: {
	readonly session: SessionId;
	readonly onBack: () => void;
	/** Whether a press brought the reader here, whose control is gone: the focus goes to the way back. */
	readonly takesFocus: () => boolean;
}) {
	const { t } = useMessages(messages);
	const names = useNames();
	const items = useDatedArtifacts(session);
	const project = useProject(session, READ);
	const held = project.kind === "ready" ? project.held : undefined;
	const edit = held?.can.edit;
	const action = useAction(held);
	const side = useSessionSide();
	const hrefOf = useArtifactHref(session);
	const [{ query, top, count }, setPlace] = usePageSlot(Place, session);
	const list = useRef<HTMLDivElement>(null);
	const ready = items.kind === "ready";
	const whole = ready && items.whole;
	const [markOf, see] = useArtifactMarks(session, ready ? items.changed : undefined);
	const [all, order] = useCalmOrder(ready ? items.rows : NONE, whole);
	// Kept only as the screen goes: what a scroll changed on the way would draw the whole list again.
	const scrolled = useRef(top);
	const leave = useEffectEvent(() => setPlace((place) => ({ ...place, top: scrolled.current })));
	useEffect(() => () => leave(), []);
	useLayoutEffect(() => {
		if (whole && list.current !== null) list.current.scrollTop = scrolled.current;
	}, [whole]);
	const back = useCallback(
		(button: HTMLButtonElement | null) => {
			if (button !== null && takesFocus()) button.focus();
		},
		[takesFocus],
	);
	const open = useCallback(
		(thing: ThingId, at: EpochMs) => {
			see(thing, at);
			side?.open(thing);
		},
		[see, side],
	);
	const { overlap } = action;
	const setPin = useCallback(
		(thing: ThingId, name: string, on: boolean) => {
			const pin = { kind: "thing", thing, name: name.slice(0, 200) } as const;
			if (edit !== undefined) void overlap((ctx) => edit.setPin({ pin, pinned: on }, ctx));
		},
		[edit, overlap],
	);
	const searching = query.trim() !== "";
	const rows = searching ? all.filter(({ name, kind }) => matchesWords(`${name} ${names.kind(kind)}`, query)) : all;
	const drawn = rows.slice(0, count);
	const more = rows.length > count;
	const end = useRef<HTMLDivElement>(null);
	// Looks anew after each step: an end that stayed near says nothing by itself.
	// biome-ignore lint/correctness/useExhaustiveDependencies: another count is what asks for a new look.
	useEffect(() => {
		if (!more || end.current === null) return;
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some(({ isIntersecting }) => isIntersecting))
					setPlace((place) => ({ ...place, count: place.count + STEP }));
			},
			{ root: list.current, rootMargin: "600px" },
		);
		observer.observe(end.current);
		return () => observer.disconnect();
	}, [more, count, setPlace]);
	const pinned = new Set(held?.data.pins.flatMap((pin) => (pin.kind === "thing" ? [pin.thing] : [])));
	return (
		<div className={styles.panel} data-projects-artifacts-view="">
			<div className={styles.panelHead}>
				<IconButton
					aria-label={t("back")}
					density="compact"
					hierarchy="tertiary"
					onClick={() => {
						setPlace(START);
						scrolled.current = START.top;
						onBack();
					}}
					ref={back}
				>
					<ArrowBackIcon />
				</IconButton>
				<h2 className={styles.threadTitle}>
					{whole && all.length > 0 ? t("artifactsCount", all.length) : t("artifacts")}
				</h2>
			</div>
			<div className={styles.search}>
				<SearchField
					autoFocus={false}
					onChange={(next) => {
						setPlace({ ...START, query: next });
						scrolled.current = 0;
						if (list.current !== null) list.current.scrollTop = 0;
					}}
					placeholder={t("searchArtifacts")}
					value={query}
				/>
			</div>
			<ErrorLine text={action.error} />
			<div
				className={styles.allArtifacts}
				onScroll={({ currentTarget }) => {
					scrolled.current = currentTarget.scrollTop;
				}}
				ref={list}
			>
				{items.kind === "failed" ? <ErrorLine text={items.error} /> : null}
				{whole && rows.length === 0 ? (
					<Text className={styles.empty}>{t(searching ? "noArtifactMatch" : "noArtifacts")}</Text>
				) : null}
				<ul className={styles.items} ref={order}>
					{drawn.map((row) => (
						<Row
							at={ready ? items.at(row) : row.touchedAt}
							hrefOf={hrefOf}
							key={row.row}
							mark={markOf(row)}
							onOpen={side === undefined ? undefined : open}
							onPin={edit === undefined ? undefined : setPin}
							overlap={overlap}
							pinned={pinned.has(row.row as ThingId)}
							row={row}
							session={session}
						/>
					))}
				</ul>
				{more ? <div ref={end} /> : null}
				{ready && items.retry !== undefined ? (
					<>
						<ErrorLine text={items.error} />
						<Button hierarchy="tertiary" onClick={items.retry}>
							{t("more")}
						</Button>
					</>
				) : null}
			</div>
		</div>
	);
}

/** One artifact's row, drawn again only when something of it changed: the list grows a page at a time. */
const Row = memo(function Row({
	session,
	row,
	at,
	mark,
	pinned,
	onOpen,
	onPin,
	hrefOf,
	overlap,
}: {
	readonly session: SessionId;
	readonly row: Artifact;
	/** When it was made or last changed. */
	readonly at: EpochMs;
	readonly mark: Mark | undefined;
	readonly pinned: boolean;
	/** Left out where the session shows without an area. */
	readonly onOpen: ((thing: ThingId, at: EpochMs) => void) | undefined;
	/** Left out for a reader. */
	readonly onPin: ((thing: ThingId, name: string, on: boolean) => void) | undefined;
	readonly hrefOf: ((thing: ThingId) => string) | undefined;
	readonly overlap: Action["overlap"];
}) {
	const { t } = useMessages(messages);
	const names = useNames();
	const iconOf = useKindIcon();
	// Every row of this list has a thing's page, so it is a thing.
	const thing = row.row as ThingId;
	const { name, kind } = row;
	const acts: RowAct[] = [];
	if (onPin !== undefined)
		acts.push({
			id: pinned ? "unpin" : "pin",
			Icon: pinned ? KeepOffIcon : KeepIcon,
			label: t(pinned ? "unpinIt" : "pinIt"),
			run: () => onPin(thing, name, !pinned),
		});
	if (hrefOf !== undefined)
		acts.push({
			id: "link",
			Icon: LinkIcon,
			label: t("copyLink"),
			run: () => void overlap(() => navigator.clipboard.writeText(hrefOf(thing))),
		});
	return (
		<li>
			<WithRowMenu
				acts={acts.length === 0 ? [] : [acts]}
				Icon={iconOf(kind)}
				line={names.kind(kind)}
				name={name}
				of="artifact"
				quick={null}
			>
				<button
					className={styles.artifactOpen}
					data-projects-artifact-row={thing}
					disabled={onOpen === undefined}
					onClick={() => onOpen?.(thing, at)}
					title={name}
					type="button"
				>
					<ArtifactPreview kind={kind} session={session} small thing={thing} />
					<span className={styles.itemName}>{name}</span>
					<span className={styles.itemAbout}>{names.kind(kind)}</span>
					<span className={styles.artifactEnd}>
						{pinned ? <PinMark /> : null}
						<ArtifactMark mark={mark} />
						<TimeAgo at={at} className={styles.threadTime} />
					</span>
				</button>
			</WithRowMenu>
		</li>
	);
});

/** An artifact's own address, to hand to someone else; none until Pi's own is known, or where nothing can be copied. */
function useArtifactHref(session: SessionId): ((thing: ThingId) => string) | undefined {
	const links = useLinks();
	const publicHref = usePublicHref();
	return useMemo(
		() =>
			// A page over plain http has no clipboard.
			publicHref === undefined || navigator.clipboard === undefined
				? undefined
				: (thing) => publicHref(links.href({ kind: "thing", workspace: session, thing })),
		[links, publicHref, session],
	);
}
