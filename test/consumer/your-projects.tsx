import { type Project, ProjectsFeed } from "@benvinegar/pi-roam-projects/contract.web";
import { Button, Link, Stack, Text } from "@earendil-works/elanor-react";
import { ErrorLine, useComponent, useMessages } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./plugin.ts";

/** The person's projects; nothing while Projects isn't installed or is off. */
export function YourProjects() {
	const { t } = useMessages(messages);
	if (useComponent(ProjectsFeed) === undefined) return null;
	return (
		<ProjectsFeed>
			{(now) => {
				if (now.kind === "loading") return null;
				if (now.kind === "failed") return <ErrorLine text={now.error} />;
				return (
					<Stack gap="medium">
						<h2>{t("projects")}</h2>
						{now.projects.map((project) => (
							<ProjectCard key={project.session} project={project} />
						))}
						{now.newProject === undefined ? null : <Button onClick={now.newProject}>{t("newProject")}</Button>}
					</Stack>
				);
			}}
		</ProjectsFeed>
	);
}

function ProjectCard({ project: { name, href, waiting, threads, artifacts } }: { readonly project: Project }) {
	const { t } = useMessages(messages);
	return (
		<Stack data-overview-project={name} gap="xSmall">
			<Link href={href}>{name}</Link>
			{waiting === 0 ? null : <Text>{t("waiting", waiting)}</Text>}
			{threads?.map((thread) => (
				<Text data-overview-thread={thread.state} key={thread.conversation}>
					<Link href={thread.href}>{thread.name}</Link> {thread.line}{" "}
					{thread.pullRequests.map(({ url, number, state }) => (
						<Link href={url} key={url}>
							#{number} {state}
						</Link>
					))}
				</Text>
			))}
			{artifacts?.map((artifact) => (
				<Link data-overview-artifact="" href={artifact.href} key={artifact.thing}>
					{artifact.name}
				</Link>
			))}
		</Stack>
	);
}
