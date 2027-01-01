// The person's projects for other plugins' pages (`ProjectsFeed` in `contract.web.ts`): the sidebar's list, and for each
// what its panel shows of its threads and artifacts. All of it is held as the person, so Pi decides what they may see.

import { PI_WORKSPACE, type SessionId, sessionOf, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	SheetFrame,
	useAction,
	useLinks,
	useMessages,
	useSelection,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ComponentProps, type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { ProjectSessions } from "../../contract.ts";
import {
	type Project,
	type ProjectsFeed,
	type ProjectsNow,
	type ProjectThread,
	ThreadsPane,
} from "../../contract.web.ts";
import { messages } from "../../messages.ts";
import { projectsPlugin } from "../../plugin.ts";
import { useArtifacts } from "../panel/use-artifacts.ts";
import { usePullRefresh } from "../pull-requests/pull-refresh.ts";
import { NewProjectForm } from "../rail.tsx";
import { useProject } from "../shared/project-hold.ts";
import { GROUPS, type Thread, threadGroups } from "../shared/threads.ts";
import { useClock } from "../shared/use-quiet.ts";
import { useWaiting } from "../shared/waiting.ts";

type Children = ComponentProps<typeof ProjectsFeed>["children"];

const PI = ["info", "makes"] as const;
/** One list for the whole page: going from screen to screen doesn't read it again. */
const SCREEN = projectsPlugin.id("feed");

export function ProjectsFeedView({ children }: { readonly children: Children }): ReactNode {
	const pi = useWorkspace(PI_WORKSPACE, PI);
	switch (pi.kind) {
		case "loading":
			return children({ kind: "loading" });
		case "unavailable":
			return children(NOTHING_HERE);
		case "failed":
			return children({ kind: "failed", error: pi.error });
		case "ready": {
			const { info, makes } = pi.held.data;
			return (
				<Feed makes={makes.includes(SessionWorkspace.name)} root={info.workspace}>
					{children}
				</Feed>
			);
		}
	}
}

const NOTHING_HERE: ProjectsNow = { kind: "ready", projects: [], more: undefined, newProject: undefined };
const NO_QUESTIONS: ReadonlyMap<string, string> = new Map();
const NEW = "new-project";

/** What is read of a project beside its row in the list. */
type Inside = Pick<Project, "threads" | "artifacts">;
const UNREAD: Inside = { threads: undefined, artifacts: undefined };

function Feed({
	root,
	makes,
	children,
}: {
	readonly root: WorkspaceId;
	readonly makes: boolean;
	readonly children: Children;
}) {
	const { t } = useMessages(messages);
	const list = useSelection(ProjectSessions, { workspace: root, screen: SCREEN });
	const { waiting } = useWaiting();
	const { overlap } = useAction();
	const links = useLinks();
	const sheet = useSheet();
	const [insides, setInsides] = useState<ReadonlyMap<SessionId, Inside>>(new Map());
	const onRead = useCallback(
		(session: SessionId, inside: Inside) => setInsides((before) => new Map(before).set(session, inside)),
		[],
	);
	const now = useMemo((): ProjectsNow => {
		if (list.kind === "unavailable") return NOTHING_HERE;
		if (list.kind !== "ready") return list;
		return {
			kind: "ready",
			projects: list.rows.map((row) => {
				const session = sessionOf(row.row);
				return {
					session,
					name: row.name,
					lastActivityAt: row.touchedAt,
					waiting: waiting.get(session)?.size ?? 0,
					...(insides.get(session) ?? UNREAD),
					href: links.href({ kind: "workspace", workspace: session }, inCoding([])),
				};
			}),
			more: list.moreAfter ? () => void overlap((ctx) => list.more(ctx)) : undefined,
			newProject: makes ? () => sheet.open(NEW) : undefined,
		};
	}, [list, waiting, insides, links, makes, overlap, sheet]);
	return (
		<>
			{list.kind === "ready"
				? list.rows.map(({ row }) => (
						<ReadInside
							key={row}
							onRead={onRead}
							questions={waiting.get(row) ?? NO_QUESTIONS}
							session={sessionOf(row)}
						/>
					))
				: null}
			{children(now)}
			{sheet.isOpen(NEW) ? (
				<SheetFrame onClose={sheet.close} title={t("newProject")}>
					<NewProjectForm close={sheet.close} root={root} />
				</SheetFrame>
			) : null}
		</>
	);
}

/** A place of the coding app's, wherever the link stands. */
const inCoding = (piece: readonly string[]) => ({ kind: "app", app: CodingApp, piece }) as const;

const AGENT_READ = ["subagents"] as const;
const PROJECT_READ = ["notes", "outputs", "pulls", "settled"] as const;
const NO_NOTES = { notes: {}, outputs: {}, pulls: {}, settled: {} };

/** Reads one project's threads and artifacts and tells them, each time they are others. Draws nothing. */
function ReadInside({
	session,
	questions,
	onRead,
}: {
	readonly session: SessionId;
	readonly questions: ReadonlyMap<string, string>;
	readonly onRead: (session: SessionId, inside: Inside) => void;
}) {
	const links = useLinks();
	const agent = useSessionAgent(session, AGENT_READ);
	const project = useProject(session, PROJECT_READ);
	const items = useArtifacts(session, false);
	const open = agent.kind === "ready" ? agent.held.data.subagents.rows : undefined;
	const href = (piece: readonly string[]) => links.href({ kind: "workspace", workspace: session }, inCoding(piece));
	const held = project.kind === "ready" ? project.held : undefined;
	const notes = held?.data ?? NO_NOTES;
	const clock = useClock(session, open ?? NO_ROWS, notes.notes);
	usePullRefresh(held, notes.outputs, false);
	// Without its notes a thread would stand for a moment as it doesn't.
	const known = open !== undefined && project.kind !== "loading";
	const groups = known ? threadGroups({ ...notes, open, archived: [], questions, clock }) : undefined;
	const inside: Inside = {
		threads:
			groups &&
			GROUPS.flatMap((group) => groups.get(group) ?? []).flatMap((thread) =>
				toldThread(thread, href(["~side", ThreadsPane.part, "thread", thread.conversation])),
			),
		artifacts:
			items.kind === "ready"
				? items.rows.map((row) => ({
						// Every row of this list has a thing's page, so it is a thing.
						thing: row.row as ThingId,
						kind: row.kind,
						name: row.name,
						lastActivityAt: row.touchedAt,
						href: href(["~thing", row.row]),
					}))
				: undefined,
	};
	const said = JSON.stringify(inside);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `said` is all of `inside`: the same words tell nothing new.
	useEffect(() => onRead(session, inside), [session, onRead, said]);
	return null;
}

const NO_ROWS = [] as const;

function toldThread(
	{ conversation, name, group, line, active, pulls }: Thread,
	href: string,
): readonly ProjectThread[] {
	if (group === "resolved") return [];
	const pullRequests = pulls.map(({ url, number, is }) => ({
		url,
		number: Number(number),
		state: is?.state ?? "unknown",
		...(is === undefined || is.state === "unknown"
			? { checks: undefined, title: undefined }
			: { checks: is.checks, title: is.title }),
	}));
	return [{ conversation, name, state: group, line, lastActivityAt: active, pullRequests, href }];
}
