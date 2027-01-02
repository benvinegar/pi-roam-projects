// A git worktree per thread, on whichever machine the calling agent works on: a folder and a branch of its own, so
// threads in one repository never write over each other. Kept in the machine's home, outside every repository.

import type { ExecutionEnv } from "@earendil-works/pi-durable/env";
import { type Context, invalid } from "@earendil-works/pi-roam/v1";

/** What a branch may be called: nothing git, a shell or a path would read as something else. */
export const BRANCH_PATTERN = "^[A-Za-z0-9][A-Za-z0-9._-]*(/[A-Za-z0-9][A-Za-z0-9._-]*)*$";

/** Long enough for a first clone. */
const TIMEOUT_SECONDS = 600;
/** How old a clone's own folder is once nothing can be at work in it any more. */
const STALE_MINUTES = (6 * TIMEOUT_SECONDS) / 60;
const OUTPUT_MAX = 8_000;

/** A repository's address, for one that isn't on the machine yet: GitHub's, by https or ssh. */
export const REPO_PATTERN = "^(https://github\\.com/|git@github\\.com:)[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$";

/** The file in a worktree's own git folder that says it was made here. */
const MARK = "pi-projects";

/** How both scripts begin: with an older git, `--path-format` below is no option but printed as part of the answer. */
const START = `set -e
no() { echo "$1" >&2; exit 1; }
version=$(git version)
version=\${version#git version }
minor=\${version#*.}
[ "\${version%%.*}" -gt 2 ] || { [ "\${version%%.*}" -eq 2 ] && [ "\${minor%%[!0-9]*}" -ge 31 ]; } ||
	no "worktrees need git 2.31 or newer, and this machine has $version"`;

/** `$1` a folder in the repository, or its address (cloned once per machine), `$2` the branch. Prints the worktree's folder, what it starts from, and whether that is fresh. */
const MAKE = `${START}
# The GitHub repository folder $1 was cloned from, as owner/name in small letters; nothing for any other.
origin() {
	git config --file "$1/.git/config" --get remote.origin.url | tr A-Z a-z |
		sed -nE 's#^(https://([^/@]*@)?github\\.com/|(ssh://)?git@github\\.com[:/])([^/]+/[^/]+)/?$#\\4#p' | sed 's/\\.git$//'
}
# The finished clone of $want: the one whose origin it is, whatever its folder is called. An address may come in other
# capitals, and another repository may have the folder of this name, as a-b/c and a/b-c make the same. One without a
# commit was cut short: it stays as it is, and nobody's.
finished() {
	for one in "$clones"/*; do
		if [ "$(origin "$one")" = "$want" ] && git -C "$one" rev-parse --quiet --verify HEAD >/dev/null; then
			printf '%s\\n' "$one"
			return
		fi
	done
}
# Has ssh fail where it would ask something nobody can answer. What the person set for git in the repository $1 stays: its
# order is git's own, and a program that isn't ssh may not know the option.
batch() {
	ssh=\${GIT_SSH_COMMAND:-$(git -C "$1" config --get core.sshCommand || true)}
	[ -n "$ssh$GIT_SSH" ] || ssh=ssh
	program=\${ssh%% *}
	if [ "\${program##*/}" = ssh ]; then export GIT_SSH_COMMAND="$ssh -oBatchMode=yes"; fi
}
repo=$1
case "$1" in https://github.com/*|git@github.com:*)
	slug=\${1#*github.com?}; slug=\${slug%.git}
	clones="$HOME/.pi-projects/.clones"
	want=$(printf %s "$slug" | tr A-Z a-z)
	repo=$(finished)
	if [ -z "$repo" ]; then
		mkdir -p "$clones"
		# What runs killed half way left: none takes this long.
		find "$clones" -maxdepth 1 -name '.new-*' -mmin +${STALE_MINUTES} -exec rm -rf {} +
		# Cloned aside and moved in whole, so nobody takes one that is cut short or still under way.
		new=$(mktemp -d "$clones/.new-XXXXXX")
		trap 'rm -rf "$new"' EXIT
		# Settings may hold for some folders or addresses only: a repository there with this address has them.
		git init --quiet "$new/asked"
		git -C "$new/asked" remote add origin "$1"
		(
			batch "$new/asked"
			git clone --quiet -- "$1" "$new/clone" >&2 || gh repo clone "$slug" "$new/clone" -- --quiet >&2
		)
		git -C "$new/clone" rev-parse HEAD >/dev/null
		# Another thread may have been first.
		repo=$(finished)
	fi
	if [ -z "$repo" ]; then
		taken="$clones/$(printf %s "$slug" | tr / -)" n=2
		repo=$taken
		while [ -e "$repo" ]; do repo="$taken-$n"; n=$((n + 1)); done
		mv "$new/clone" "$repo"
	fi ;;
esac
cd "$repo"
common=$(git rev-parse --path-format=absolute --git-common-dir)
fresh=no
batch .
if git fetch --quiet origin 2>/dev/null; then fresh=yes; fi
base=$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD || git rev-parse --abbrev-ref HEAD)
folder="$HOME/.pi-projects/$(basename "$(dirname "$common")")/$(printf %s "$2" | tr / -)"
# Another branch may have this folder: a/b and a-b make the same.
taken=$folder n=2
while [ -e "$folder" ]; do folder="$taken-$n"; n=$((n + 1)); done
git worktree add --quiet --no-track -b "$2" "$folder" "$base" >&2
: > "$(git -C "$folder" rev-parse --absolute-git-dir)/${MARK}"
printf '%s\\n%s\\n%s\\n' "$folder" "$base" "$fresh"`;

/** What an install or a build makes again, as git's ignored paths name it: a folder anywhere in a path, or a file's end. */
const MADE_AGAIN = [
	"(^|/)(node_modules|bower_components|vendor|Pods|\\.venv|venv|__pycache__|\\.tox|\\.gradle|\\.terraform)(/|$)",
	"(^|/)(dist|build|out|target|coverage|\\.next|\\.nuxt|\\.output|\\.svelte-kit|\\.astro|\\.turbo|\\.vite|\\.cache|\\.parcel-cache)(/|$)",
	"(^|/)\\.(mypy_cache|pytest_cache|ruff_cache|eslintcache|DS_Store)(/|$)",
	"\\.(pyc|tsbuildinfo)$",
].join("|");

/**
 * `$1` a worktree's folder, `$2` what may go (`MADE_AGAIN`). Both it and the folder the worktrees are kept in are compared
 * with every link followed. git refuses one with uncommitted work, and keeps its branch. What it would delete without a
 * word is named here: files it ignores, changes it was told to overlook, and commits only this worktree knows of.
 */
const REMOVE = `${START}
# The first of the files in $1, a line each, and how many more there are.
some() {
	more=$(($(printf '%s\\n' "$1" | wc -l) - 10))
	[ "$more" -gt 0 ] && more=" and $more more" || more=
	printf '%s' "$(printf '%s\\n' "$1" | head -10 | paste -sd , - | sed 's/,/, /g')$more"
}
# The first of the files in $1 as words for a shell.
words() { printf '%s\\n' "$1" | head -10 | sed "s/'/'\\\\\\\\''/g; s/.*/'&'/" | paste -sd ' ' -; }
root=$(cd "$HOME/.pi-projects" 2>/dev/null && pwd -P) || no "not a worktree made here"
cd -- "$1"
cd "$(git rev-parse --show-toplevel)"
folder=$(pwd -P)
case "$folder" in "$root"/.clones/*) no "not a worktree made here" ;; "$root"/*/*) ;; *) no "not a worktree made here" ;; esac
common=$(git rev-parse --path-format=absolute --git-common-dir)
own=$(git rev-parse --absolute-git-dir)
[ "$own" != "$common" ] || no "not a worktree made here"
# One from before they were marked is known by its place: the repository's name, then its branch's.
[ -e "$own/${MARK}" ] || [ "$folder" = "$root/$(basename "$(dirname "$common")")/$(git branch --show-current | tr / -)" ] ||
	no "not a worktree made here: remove it with git if it is yours"
kept=$(git ls-files -z --others --ignored --exclude-standard | tr '\\n\\0' '?\\n' | grep -vE "$2" || true)
if [ -n "$kept" ]; then
	no "git ignores these files, which would be lost: $(some "$kept"). Keep what is needed elsewhere and delete them, then remove the worktree"
fi
# Changes in files marked skip-worktree or assume-unchanged show in no status. A copy of the index without the marks shows
# them; a file that is only absent, as in a sparse checkout, is no loss. Where git sees changes itself, it refuses below.
if [ -e "$own/index" ] && git diff --quiet; then
	index=$(mktemp)
	trap 'rm -f "$index"' EXIT
	cp "$own/index" "$index"
	for mark in --no-skip-worktree --no-assume-unchanged; do
		git ls-files -z | GIT_INDEX_FILE="$index" git update-index "$mark" -z --stdin
	done
	overlooked=$(GIT_INDEX_FILE="$index" git -c core.quotePath=false diff --name-only --diff-filter=d)
	[ -z "$overlooked" ] ||
		no "git was told to overlook changes in these files, which would be lost: $(some "$overlooked"). Make git see them again with both of these commands in the worktree's top folder, as one call undoes only one of the marks:
git update-index --no-skip-worktree -- $(words "$overlooked")
git update-index --no-assume-unchanged -- $(words "$overlooked")
Then commit them, or keep them elsewhere and undo them, and remove the worktree"
fi
if git rev-parse -q --verify HEAD >/dev/null; then
	alone=$(git rev-list --count HEAD --not --branches --tags --remotes)
	[ "$alone" = 0 ] ||
		no "commits here are on no branch, tag or remote, and would be lost: $alone. Make a branch of them (git switch -c NAME), then remove the worktree"
fi
cd "$common"
# Untracked files count as uncommitted work, whatever the person's git shows of them.
git -c status.showUntrackedFiles=all worktree remove "$folder" >&2
rmdir "$(dirname "$folder")" 2>/dev/null || true
dirname "$common"`;

export type Worktree = { readonly folder: string; readonly base: string; readonly fresh: boolean };

/** Makes branch `branch` in a worktree of the repository at `repo`, from its remote's default branch as it is now. */
export async function makeWorktree(
	env: ExecutionEnv,
	repo: string,
	branch: string,
	context: Context,
): Promise<Worktree> {
	const [folder, base, fresh] = (await run(env, MAKE, [repo, branch], context)).trim().split("\n");
	if (folder === undefined || base === undefined) throw invalid("args", "projects: git answered no folder");
	return { folder, base, fresh: fresh === "yes" };
}

/** Removes the worktree at `folder`; its branch stays. Answers the repository's own folder. */
export async function removeWorktree(env: ExecutionEnv, folder: string, context: Context): Promise<string> {
	return (await run(env, REMOVE, [folder, MADE_AGAIN], context)).trim();
}

/** What `script` printed, run with `args`; its error's words when it fails. */
async function run(env: ExecutionEnv, script: string, args: readonly string[], context: Context): Promise<string> {
	let stdout = "";
	let stderr = "";
	const result = await env.exec(
		["sh", "-c", script, "sh", ...args],
		{
			timeout: TIMEOUT_SECONDS,
			// Never a question nobody can answer; ssh's are in the script (`batch`).
			env: { GIT_TERMINAL_PROMPT: "0" },
			onOutput: (text, _context, { stream }) => {
				if (stream === "stderr") stderr = (stderr + text).slice(-OUTPUT_MAX);
				else stdout = (stdout + text).slice(-OUTPUT_MAX);
			},
		},
		context,
	);
	if (!result.ok) throw invalid("args", `projects: git didn't run: ${result.error.message}`);
	if (result.value.exitCode !== 0) throw invalid("args", `projects: ${stderr.trim() || "git failed"}`);
	return stdout;
}
