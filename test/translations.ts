// Lists, for each language of `messages.ts`, the texts it lacks and those whose English changed after the translation
// last did, by git's history: `npm run translations`. It decides nothing: the old words may still fit.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const git = (...args: string[]) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" });

type Texts = ReadonlyMap<string, string>;

/** Each language's texts in `source`, as they are written there: Biome puts a language and a key at one depth each. */
function languagesIn(source: string): ReadonlyMap<string, Texts> {
	const languages = new Map<string, Map<string, string>>();
	let texts: Map<string, string> | undefined;
	let key: string | undefined;
	for (const line of source.split("\n")) {
		const language = /^\t"?([\w-]+)"?: \{$/.exec(line)?.[1];
		if (language !== undefined) {
			texts = new Map();
			languages.set(language, texts);
			key = undefined;
			continue;
		}
		if (line === "\t},") texts = undefined;
		if (texts === undefined || /^\s*\/\//.test(line)) continue;
		key = /^\t\t(\w+):/.exec(line)?.[1] ?? key;
		if (key !== undefined) texts.set(key, `${texts.get(key) ?? ""} ${line.trim()}`.trim());
	}
	return languages;
}

// The file as it is, then as each commit of this branch left it, the newest first. A merge counts as one change.
const commits = git("log", "--first-parent", "--format=%H", "--", "messages.ts").split("\n").filter(Boolean);
const versions = [
	readFileSync(`${ROOT}messages.ts`, "utf8"),
	...commits.map((commit) => git("show", `${commit}:messages.ts`)),
].map(languagesIn);

/** The first version, from the newest, before which the text was another one. */
function changedAt(language: string, key: string): number {
	const textOf = (at: number) => versions[at]?.get(language)?.get(key)?.replace(/\s/g, "");
	let at = 0;
	while (at + 1 < versions.length && textOf(at + 1) === textOf(0)) at += 1;
	return at;
}

const [english, ...others] = [...versions[0]!.keys()];
for (const language of others) {
	const texts = versions[0]!.get(language)!;
	const source = versions[0]!.get(english!)!;
	const missing = [...source.keys()].filter((key) => !texts.has(key));
	const outdated = [...texts.keys()].filter((key) => changedAt(english!, key) < changedAt(language, key));
	console.log(`${language}: ${missing.length} missing, ${outdated.length} whose English changed since`);
	for (const key of missing) console.log(`\n  missing   ${source.get(key)}`);
	for (const key of outdated) {
		console.log(`\n  was       ${versions[changedAt(language, key)]!.get(english!)?.get(key) ?? "(not there)"}`);
		console.log(`  is        ${source.get(key)}`);
		console.log(`  ${language.padEnd(10)}${texts.get(key)}`);
	}
}
