// A thread opens a pull request with `gh`: it hears of that one, whatever else its command printed. With a real worker.
import assert from "node:assert/strict";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { it } from "node:test";
import { openWorld } from "./session-world.ts";

const MADE = "https://github.com/maya/films/pull/7";
const OLD = "https://github.com/maya/films/pull/3";

it("hears of the pull request it opened, and not of an older one its command printed", async (t) => {
	const bin = await mkdtemp(join(tmpdir(), "pi-projects-gh-"));
	const path = process.env.PATH;
	const failing = `"state":"OPEN","title":"Cut","headRefOid":"abc1234def","author":{"login":"maya"},"statusCheckRollup":[{"conclusion":"FAILURE"}]`;
	await writeFile(
		join(bin, "gh"),
		`#!/bin/sh
cd "$(dirname "$0")"
case "$1 $2" in
"api "*) echo maya ;;
"pr create") date -u +%Y-%m-%dT%H:%M:%SZ > made; echo "${MADE}" ;;
"pr list") echo "${OLD}" ;;
"pr view") echo "$3" >> looks; case "$3" in *7) at=$(cat made) ;; *) at=2020-01-01T00:00:00Z ;; esac
	echo "{${failing.replaceAll('"', '\\"')},\\"createdAt\\":\\"$at\\"}" ;;
esac
`,
	);
	await chmod(join(bin, "gh"), 0o755);
	process.env.PATH = `${bin}${delimiter}${path}`;
	process.env.BENV_PROJECTS_WATCH_MS = "500";
	const w = await openWorld();
	t.after(async () => {
		await w.close();
		process.env.PATH = path;
		delete process.env.BENV_PROJECTS_WATCH_MS;
		await rm(bin, { recursive: true, force: true });
	});
	await w.start({
		main: [w.code('await spawn("Cut", "aa: go");'), "Started.", ...Array.from({ length: 9 }, () => "Heard.")],
		aa: [
			w.code('return (await tools.bash({ command: "gh pr list; gh pr create --fill; gh pr list" })).output;'),
			"OPENED.",
			...Array.from({ length: 9 }, () => "FIXED."),
		],
	});
	await w.write("Cut the film");
	const [, news] = await w.reports(2);
	assert.match(news!.came!, new RegExp(`Checks failed on your pull request ${MADE}`));
	const looks = async () =>
		(await readFile(join(bin, "looks"), "utf8")).split("\n").filter((line) => line === OLD).length;
	const before = await looks();
	await new Promise((done) => setTimeout(done, 2_000));
	assert.equal(await looks(), before, "the older one is not looked at again");
	assert.equal((await w.reports(2)).length, 2);
	assert.doesNotMatch(JSON.stringify(await w.reports(2)), /pull\/3 /);
});
