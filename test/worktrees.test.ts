// A thread's worktree in a real repository: its own folder and branch from the remote's default branch, and no removal
// while work in it isn't committed.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { setTimeout } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BRANCH_PATTERN, makeWorktree, REPO_PATTERN, removeWorktree } from "../src/agents/worktrees.ts";

let base: string;
let repo: string;
const git = (cwd: string, ...args: string[]) =>
	execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@t", ...args], { cwd, encoding: "utf8" }).trim();

/** What the commands find in their environment beside the home, and the group of the one started last. */
let more: Record<string, string> = {};
let group: number | undefined;

/** An environment that runs commands here, with a home of its own; each in a group of its own, as Pi runs them. */
const env = {
	exec: (argv: readonly string[], options: { env?: object; onOutput?: (...args: unknown[]) => void }) =>
		new Promise((done) => {
			const [program, ...args] = argv;
			const child = spawn(program!, args, {
				detached: true,
				env: { ...process.env, ...more, ...options.env, HOME: join(base, "home") },
			});
			group = child.pid;
			for (const stream of ["stdout", "stderr"] as const)
				child[stream].on("data", (data) => options.onOutput?.(String(data), context, { stream }));
			child.on("close", (exitCode) => done({ ok: true, value: { exitCode: exitCode ?? 137 } }));
		}),
} as unknown as Parameters<typeof makeWorktree>[0];

/** Writes a program of the test's own, found before the machine's. */
const program = (name: string, script: string) => {
	const bin = join(base, "bin");
	mkdirSync(bin, { recursive: true });
	writeFileSync(join(bin, name), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
	more.PATH = `${bin}:${process.env.PATH}`;
	return join(bin, name);
};

const FILMS = "https://github.com/acme/films.git";

/**
 * GitHub, slow: its first two answers wait for `go(1)` and `go(2)`. `asked(n)` waits until it was asked n times.
 */
const slowGitHub = () => {
	const asks = join(base, "asks");
	const slow = program(
		"slow",
		`echo >> "${asks}"\nn=$(($(wc -l < "${asks}")))\nwhile [ "$n" -le 2 ] && [ ! -e "${base}/go-$n" ] && [ -e "${asks}" ]; do sleep 0.02; done\nexec git upload-pack "${base}/origin"`,
	);
	mkdirSync(join(base, "home"));
	writeFileSync(
		join(base, "home/.gitconfig"),
		`[protocol "ext"]\n\tallow = always\n[url "ext::${slow}"]\n\tinsteadOf = ${FILMS}\n`,
	);
	return {
		go: (n: number) => writeFileSync(join(base, `go-${n}`), ""),
		asked: async (times: number) => {
			while (!existsSync(asks) || readFileSync(asks, "utf8").length < times) await setTimeout(20);
		},
	};
};

beforeEach(() => {
	more = {};
	base = realpathSync(mkdtempSync(join(tmpdir(), "pi-projects-git-")));
	const origin = join(base, "origin");
	execFileSync("git", ["init", "-q", "-b", "main", origin]);
	writeFileSync(join(origin, "a.txt"), "one\n");
	git(origin, "add", ".");
	git(origin, "commit", "-qm", "one");
	repo = join(base, "films");
	execFileSync("git", ["clone", "-q", origin, repo]);
	// The remote moves on, and the clone has work of its own on another branch.
	writeFileSync(join(origin, "b.txt"), "two\n");
	git(origin, "add", ".");
	git(origin, "commit", "-qm", "two");
	git(repo, "checkout", "-qb", "mine");
	writeFileSync(join(repo, "a.txt"), "changed\n");
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

it("starts from the remote's newest default branch and leaves the repository's own work alone", async () => {
	const made = await makeWorktree(env, repo, "threads/trailer", context);
	assert.deepEqual(made, {
		folder: join(base, "home/.pi-projects/films/threads-trailer"),
		base: "origin/main",
		fresh: true,
	});
	assert.ok(existsSync(join(made.folder, "b.txt")), "the newest commit");
	assert.equal(git(made.folder, "branch", "--show-current"), "threads/trailer");
	assert.equal(git(repo, "status", "--short"), "M a.txt");
	await assert.rejects(makeWorktree(env, repo, "threads/trailer", context), /already exists/);
});

it("removes a worktree only once its work is committed, and never another folder", async () => {
	const { folder } = await makeWorktree(env, repo, "cut", context);
	writeFileSync(join(folder, "c.txt"), "three\n");
	await assert.rejects(removeWorktree(env, folder, context), /untracked|modified/);
	git(repo, "config", "status.showUntrackedFiles", "no");
	await assert.rejects(removeWorktree(env, folder, context), /untracked|modified/, "also where git doesn't show them");
	git(folder, "add", ".");
	git(folder, "commit", "-qm", "three");
	assert.equal(await removeWorktree(env, folder, context), repo, "back to the repository");
	assert.equal(existsSync(folder), false);
	assert.match(git(repo, "log", "-1", "--format=%s", "cut"), /three/, "the branch stays");
	await assert.rejects(removeWorktree(env, repo, context), /not a worktree made here/);
});

it("knows its own worktrees by where they really are", async () => {
	const { folder } = await makeWorktree(env, repo, "cut", context);
	const kept = join(base, "home/.pi-projects");
	const theirs = join(base, "theirs");
	git(repo, "worktree", "add", "-q", "-b", "theirs", theirs);
	const beside = join(kept, "films/by-hand");
	git(repo, "worktree", "add", "-q", "-b", "another", beside);
	symlinkSync(theirs, join(kept, "films/link"));
	for (const path of [
		theirs,
		join(kept, "films/link"),
		`${kept}/../../theirs`,
		`${folder}/../../../../theirs`,
		beside,
	])
		await assert.rejects(removeWorktree(env, path, context), /not a worktree made here/, path);
	assert.ok(existsSync(theirs) && existsSync(beside));
	// Its own by any path, also from a folder in it, and on another branch than it began with.
	mkdirSync(join(folder, "node_modules"));
	git(folder, "checkout", "-qb", "recut");
	assert.equal(await removeWorktree(env, `${folder}/../cut/node_modules`, context), repo);
	assert.equal(existsSync(folder), false);
});

it("removes one made before they were marked", async () => {
	const { folder } = await makeWorktree(env, repo, "threads/cut", context);
	rmSync(join(repo, ".git/worktrees/threads-cut/pi-projects"));
	assert.equal(await removeWorktree(env, folder, context), repo);
});

it("names the ignored files a removal would lose, but for what is installed or built", async () => {
	const { folder } = await makeWorktree(env, repo, "cut", context);
	writeFileSync(join(folder, ".gitignore"), "node_modules\ndist\n.env*\nnotes/\n*.pyc\n");
	git(folder, "add", ".");
	git(folder, "commit", "-qm", "ignore");
	for (const made of ["node_modules/a", "app/dist"]) mkdirSync(join(folder, made), { recursive: true });
	writeFileSync(join(folder, "node_modules/a/.env"), "");
	writeFileSync(join(folder, "app/dist/a.js"), "");
	writeFileSync(join(folder, "a.pyc"), "");
	mkdirSync(join(folder, "notes"));
	writeFileSync(join(folder, "notes/plan b.md"), "");
	writeFileSync(join(folder, ".env.local"), "");
	await assert.rejects(removeWorktree(env, folder, context), ({ message }: Error) => {
		assert.match(message, /would be lost: \.env\.local, notes\/plan b\.md\. Keep/);
		return true;
	});
	assert.ok(existsSync(join(folder, ".env.local")));
	rmSync(join(folder, ".env.local"));
	rmSync(join(folder, "notes"), { recursive: true });
	assert.equal(await removeWorktree(env, folder, context), repo);
});

it("gives branches whose names make the same folder one each", async () => {
	const made = [];
	for (const branch of ["threads/cut", "threads-cut", "threads-cut-2"])
		made.push(await makeWorktree(env, repo, branch, context));
	assert.deepEqual(
		made.map(({ folder }) => [
			folder.slice(join(base, "home/.pi-projects/films/").length),
			git(folder, "branch", "--show-current"),
		]),
		[
			["threads-cut", "threads/cut"],
			["threads-cut-2", "threads-cut"],
			["threads-cut-2-2", "threads-cut-2"],
		],
	);
	assert.equal(await removeWorktree(env, made[1]!.folder, context), repo);
	assert.ok(existsSync(made[0]!.folder), "the other stays");
});

it("clones a repository named by its address, once per machine", async () => {
	mkdirSync(join(base, "home"));
	// GitHub, for this test, is the repository next door.
	writeFileSync(
		join(base, "home/.gitconfig"),
		`[url "${join(base, "origin")}"]\n\tinsteadOf = https://github.com/acme/films.git\n`,
	);
	const first = await makeWorktree(env, "https://github.com/acme/films.git", "one", context);
	assert.equal(first.folder, join(base, "home/.pi-projects/acme-films/one"));
	assert.ok(existsSync(join(first.folder, "b.txt")));
	const second = await makeWorktree(env, "https://github.com/acme/films.git", "two", context);
	assert.equal(git(second.folder, "branch", "--show-current"), "two");
	for (const good of ["https://github.com/acme/films", "git@github.com:acme/films.git"])
		assert.match(good, new RegExp(REPO_PATTERN));
	for (const bad of ["https://evil.com/a/b", "https://github.com/a/b/../c", "ext::sh -c x"])
		assert.doesNotMatch(bad, new RegExp(REPO_PATTERN));
});

it("never takes one repository's clone for another whose address makes the same folder", async () => {
	const other = join(base, "other");
	execFileSync("git", ["init", "-q", "-b", "main", other]);
	writeFileSync(join(other, "other.txt"), "other\n");
	git(other, "add", ".");
	git(other, "commit", "-qm", "other");
	mkdirSync(join(base, "home"));
	writeFileSync(
		join(base, "home/.gitconfig"),
		`[url "${join(base, "origin")}"]\n\tinsteadOf = https://github.com/acme-films/cut\n[url "${other}"]\n\tinsteadOf = https://github.com/acme/films-cut\n`,
	);
	const clones = join(base, "home/.pi-projects/.clones");
	const first = await makeWorktree(env, "https://github.com/acme-films/cut", "one", context);
	const second = await makeWorktree(env, "https://github.com/acme/films-cut", "other", context);
	assert.ok(existsSync(join(first.folder, "b.txt")));
	assert.ok(existsSync(join(second.folder, "other.txt")), "its own code");
	assert.equal(existsSync(join(second.folder, "b.txt")), false);
	assert.deepEqual(readdirSync(clones).toSorted(), ["acme-films-cut", "acme-films-cut-2"]);

	// Each finds its own again, however the address and the clone's origin are written.
	const again = await makeWorktree(env, "git@github.com:Acme/films-cut.git", "two", context);
	assert.ok(existsSync(join(again.folder, "other.txt")));
	assert.equal(readdirSync(clones).length, 2, "none for other capitals");
	for (const [n, origin] of [
		"git@github.com:acme-films/cut.git",
		"ssh://git@github.com/acme-films/cut.git",
		"https://maya@github.com/acme-films/cut/",
	].entries()) {
		git(join(clones, "acme-films-cut"), "remote", "set-url", "origin", origin);
		git(join(clones, "acme-films-cut"), "config", `url.${join(base, "origin")}.insteadOf`, origin);
		const kept = await makeWorktree(env, "https://github.com/acme-films/cut", `again-${n}`, context);
		assert.ok(existsSync(join(kept.folder, "b.txt")), origin);
	}
	assert.equal(readdirSync(clones).length, 2, "no clone more");
	// A folder there of another host's repository, or of none, is nobody's.
	git(join(clones, "acme-films-cut"), "remote", "set-url", "origin", "https://example.com/github.com/acme-films/cut");
	git(join(clones, "acme-films-cut-2"), "remote", "remove", "origin");
	const third = await makeWorktree(env, "https://github.com/acme-films/cut", "last", context);
	assert.ok(existsSync(join(third.folder, "b.txt")));
	assert.ok(existsSync(join(clones, "acme-films-cut-3")));
});

it("takes no branch git or a shell would read as something else", () => {
	const pattern = new RegExp(BRANCH_PATTERN);
	for (const good of ["fix-login", "threads/v1.2_x"]) assert.match(good, pattern);
	for (const bad of ["-D", "a b", "a;b", "../x", "a//b", "a/"]) assert.doesNotMatch(bad, pattern);
});

it("names changes git was told to overlook, and leaves out files that are only absent", async () => {
	const { folder } = await makeWorktree(env, repo, "cut", context);
	for (const name of ["config.txt", "local.txt", "far.txt"]) writeFileSync(join(folder, name), "as it was\n");
	git(folder, "add", ".");
	git(folder, "commit", "-qm", "files");
	git(folder, "update-index", "--skip-worktree", "config.txt", "far.txt");
	git(folder, "update-index", "--assume-unchanged", "local.txt", "a.txt");
	writeFileSync(join(folder, "config.txt"), "my own\n");
	writeFileSync(join(folder, "local.txt"), "my own\n");
	rmSync(join(folder, "far.txt"));
	await assert.rejects(removeWorktree(env, folder, context), ({ message }: Error) => {
		assert.match(
			message,
			/git was told to overlook changes in these files, which would be lost: config\.txt, local\.txt\. /,
		);
		return true;
	});
	assert.equal(git(folder, "ls-files", "-v", "config.txt"), "S config.txt", "the person's own marks stay");
	// What it advises undoes both marks.
	writeFileSync(join(folder, "it's mine.txt"), "as it was\n");
	git(folder, "add", ".");
	git(folder, "commit", "-qm", "more");
	for (const mark of ["--skip-worktree", "--assume-unchanged"]) git(folder, "update-index", mark, "it's mine.txt");
	writeFileSync(join(folder, "it's mine.txt"), "my own\n");
	const { message } = await removeWorktree(env, folder, context).then(
		() => assert.fail("it went"),
		(error: Error) => error,
	);
	const advised = [...message.matchAll(/^(git update-index .+)$/gm)].map(([, command]) => command!);
	assert.equal(advised.length, 2, message);
	for (const command of advised) execFileSync("sh", ["-c", command], { cwd: folder });
	assert.doesNotMatch(git(folder, "ls-files", "-v"), /^[a-zS] (config|local|it's)/m);
	assert.match(git(folder, "status", "--short"), /M config\.txt[\s\S]*it's mine\.txt[\s\S]*M local\.txt/);
	git(folder, "checkout", "-q", "--", "it's mine.txt");
	for (const name of ["config.txt", "local.txt"]) writeFileSync(join(folder, name), "as it was\n");
	assert.equal(await removeWorktree(env, folder, context), repo);
});

it("keeps a worktree whose commits no branch has", async () => {
	const { folder } = await makeWorktree(env, repo, "cut", context);
	git(folder, "checkout", "-q", "--detach");
	for (const name of ["one", "two"]) git(folder, "commit", "-qm", name, "--allow-empty");
	await assert.rejects(
		removeWorktree(env, folder, context),
		/commits here are on no branch, tag or remote, and would be lost: 2\. /,
	);
	assert.ok(existsSync(folder));
	git(folder, "branch", "kept");
	assert.equal(await removeWorktree(env, folder, context), repo);
});

it("clones again after a first clone that was cut short", { timeout: 30_000 }, async () => {
	const github = slowGitHub();
	const stopped = makeWorktree(env, FILMS, "one", context);
	await github.asked(1);
	process.kill(-group!, "SIGKILL");
	await assert.rejects(stopped);
	github.go(2);
	const { folder } = await makeWorktree(env, FILMS, "one", context);
	assert.ok(existsSync(join(folder, "b.txt")));
});

it("gives each of two threads that need the same first clone its worktree", { timeout: 30_000 }, async () => {
	const github = slowGitHub();
	const first = makeWorktree(env, FILMS, "one", context);
	await github.asked(1);
	const second = makeWorktree(env, FILMS, "two", context);
	await github.asked(2);
	// The one that began later is done first.
	github.go(2);
	assert.ok(existsSync(join((await second).folder, "b.txt")));
	github.go(1);
	assert.ok(existsSync(join((await first).folder, "b.txt")));
	assert.deepEqual(
		readdirSync(join(base, "home/.pi-projects/.clones")),
		["acme-films"],
		"one clone, nothing beside it",
	);
});

it("passes by a clone that was cut short before, and leaves what is in it", async () => {
	const clones = join(base, "home/.pi-projects/.clones");
	const half = join(clones, "acme-films");
	mkdirSync(half, { recursive: true });
	git(half, "init", "-q");
	git(half, "remote", "add", "origin", FILMS);
	// Where git points it until a clone is whole.
	writeFileSync(join(half, ".git/HEAD"), "ref: refs/heads/.invalid\n");
	writeFileSync(join(half, "mine.txt"), "mine\n");
	// What later versions leave when they are killed: an old one goes, one that may be at work stays.
	for (const name of [".new-old", ".new-now"]) mkdirSync(join(clones, name));
	const before = Date.now() / 1000 - 7_200;
	utimesSync(join(clones, ".new-old"), before, before);
	writeFileSync(join(base, "home/.gitconfig"), `[url "${join(base, "origin")}"]\n\tinsteadOf = ${FILMS}\n`);
	for (const branch of ["one", "two"])
		assert.ok(existsSync(join((await makeWorktree(env, FILMS, branch, context)).folder, "b.txt")));
	assert.deepEqual(readdirSync(clones).toSorted(), [".new-now", "acme-films", "acme-films-2"]);
	assert.ok(existsSync(join(half, "mine.txt")));
});

it("keeps no clone of a repository without commits", async () => {
	mkdirSync(join(base, "home"));
	execFileSync("git", ["init", "-q", join(base, "empty")]);
	writeFileSync(join(base, "home/.gitconfig"), `[url "${join(base, "empty")}"]\n\tinsteadOf = ${FILMS}\n`);
	await assert.rejects(makeWorktree(env, FILMS, "one", context), /HEAD/);
	assert.deepEqual(readdirSync(join(base, "home/.pi-projects/.clones")), []);
});

it("reaches the remote the way the person set for git", async () => {
	const log = join(base, "log");
	const serve = `[ "$1" != -G ] || exit 1\necho "$(basename "$0") $*" >> "${log}"\nexec git upload-pack "${base}/origin"`;
	const ssh = program("ssh", serve);
	const tunnel = program("tunnel", serve);
	program("gh", "exit 1");
	mkdirSync(join(base, "home"));
	git(repo, "remote", "set-url", "origin", "git@github.com:acme/films.git");
	const reached = async (branch: string, from = repo) => {
		rmSync(log, { force: true });
		assert.equal((await makeWorktree(env, from, branch, context)).fresh, true);
		return readFileSync(log, "utf8");
	};
	assert.match(await reached("plain"), /^ssh -oBatchMode=yes /);
	git(repo, "config", "core.sshCommand", `${ssh} -i work`);
	assert.match(await reached("config"), /^ssh -i work -oBatchMode=yes /);
	more.GIT_SSH_COMMAND = "ssh -i mine";
	assert.match(await reached("variable"), /^ssh -i mine -oBatchMode=yes /);
	more.GIT_SSH_COMMAND = tunnel;
	assert.doesNotMatch(await reached("other"), /^ssh|BatchMode/);
	delete more.GIT_SSH_COMMAND;
	git(repo, "config", "--unset", "core.sshCommand");
	more.GIT_SSH = tunnel;
	assert.doesNotMatch(await reached("program"), /^ssh|BatchMode/);
	delete more.GIT_SSH;
	// For a first clone too, also where it is set for some addresses only.
	writeFileSync(join(base, "home/work"), `[core]\n\tsshCommand = ssh -i work\n`);
	writeFileSync(
		join(base, "home/.gitconfig"),
		`[includeIf "hasconfig:remote.*.url:git@github.com:acme/**"]\n\tpath = work\n`,
	);
	assert.match(await reached("clone", "git@github.com:acme/films.git"), /^(ssh -i work -oBatchMode=yes .*\n)+$/);
});

it("says so when git is too old", async () => {
	const { folder } = await makeWorktree(env, repo, "cut", context);
	const real = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
	const be = (version: string) =>
		program("git", `[ "$1" != version ] || { echo "git version ${version}"; exit; }\nexec ${real} "$@"`);
	for (const old of ["2.25.1", "2.30.2 (Apple Git-130)", "1.99.0"]) {
		be(old);
		const why = ({ message }: Error) => message.includes(`need git 2.31 or newer, and this machine has ${old}`);
		await assert.rejects(makeWorktree(env, repo, "old", context), why);
		await assert.rejects(removeWorktree(env, folder, context), why);
	}
	for (const [n, good] of ["2.31.0", "2.39.5 (Apple Git-154)", "2.52.0.windows.1", "3.0.0"].entries()) {
		be(good);
		await makeWorktree(env, repo, `good-${n}`, context);
	}
});
