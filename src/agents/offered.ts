// The models on offer to the session's agents, asked when they are needed: Pi's list says nothing when one of a
// provider's models comes or goes.

import { type Context, reportError, until, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import { type ProviderRows, SessionModels } from "@earendil-works/pi-roam/v1/providers";
import { chord } from "@earendil-works/pi-roam/v1/worker";

/** How long an agent's request waits for them. */
const WAIT_MS = 3_000;

export function offeredModels() {
	let last: readonly ProviderRows[] | undefined;
	const ask = (workspace: WorkspaceId, context: Context) =>
		chord(async (ctx) => {
			const models = withTicks(await ctx.get(SessionModels, { workspace, agents: "own" }), "worker");
			if (models === undefined) return undefined;
			// Until then some providers are missing.
			await until(models.complete, (complete) => complete, ctx);
			return models.list({}, ctx);
		}, context);
	return {
		/** Those on offer now; where they can't be had, those seen last, or `undefined`. */
		async now(workspace: WorkspaceId, context: Context): Promise<readonly ProviderRows[] | undefined> {
			let timer: ReturnType<typeof setTimeout> | undefined;
			const late = new Promise<undefined>((done) => {
				timer = setTimeout(() => done(undefined), WAIT_MS);
			});
			try {
				const asked = ask(workspace, context);
				asked.catch(() => {});
				last = (await Promise.race([asked, late])) ?? last;
			} catch (error) {
				context.abortSignal?.throwIfAborted();
				reportError("projects: reading the models on offer", error, context);
			} finally {
				clearTimeout(timer);
			}
			return last;
		},
	};
}
