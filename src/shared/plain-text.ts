// Text that agents wrote or named, as it goes into a line of a prompt or of the page: it stays the one line it is given,
// what it says is marked as its own, and nothing in it is there without being seen. No page or server code.

/**
 * What writing needs though nobody sees it: joiners (emoji, Persian, Hindi), marks of direction (Arabic, Hebrew), and what
 * chooses a form of the character before (emoji, Han, Mongolian).
 */
const NEEDED = "\\u200c-\\u200f\\u061c\\ufe00-\\ufe0f\\u{e0100}-\\u{e01ef}\\u034f\\u115f\\u1160\\u180b-\\u180d\\u180f";

/** A flag of a part of a country (first group), or a character nobody sees, or that turns the order of others round. */
const HIDDEN = new RegExp(
	`(\\u{1f3f4}[\\u{e0020}-\\u{e007e}]{1,6}\\u{e007f})|(?![${NEEDED}])[\\p{DI}\\ufff9-\\ufffb]`,
	"gu",
);

/** More needed ones in a row than writing has. */
const TOO_MANY = new RegExp(`([${NEEDED}]{2})[${NEEDED}]+`, "gu");

/** `text` without what nobody sees. */
export function withoutHidden(text: string): string {
	return text.replace(HIDDEN, (_, flag: string | undefined) => flag ?? "").replace(TOO_MANY, "$1");
}

/** `text` on one line, without control characters and what nobody sees. */
export function oneLine(text: string): string {
	return flat(withoutHidden(text));
}

const flat = (text: string) => text.replace(/[\s\p{Cc}]+/gu, " ").trim();

/** `text` with each character nobody sees written out, as `\\u202e`: for words that must stay exact, such as a path. */
export function shown(text: string): string {
	return text
		.replace(HIDDEN, (found, flag: string | undefined) => flag ?? escaped(found))
		.replace(TOO_MANY, (found, first: string) => first + escaped(found.slice(first.length)))
		.replace(/[\p{Cc}\u2028\u2029]/gu, escaped);
}

/** Each unit of `text` as JSON and JavaScript write it. */
const escaped = (text: string) =>
	Array.from({ length: text.length }, (_, at) => `\\u${text.charCodeAt(at).toString(16).padStart(4, "0")}`).join("");

/** `text` on one line in quotes; quotes of its own are escaped, so it ends where the last one stands. */
export function quoted(text: string): string {
	return shown(JSON.stringify(flat(text)));
}

/** The lines of `text` that say something, whatever ends one, without what nobody sees. */
export function linesOf(text: string): string[] {
	return withoutHidden(text)
		.split(/[\r\n\v\f\u0085\u2028\u2029]+/)
		.flatMap((line) => (line.trim() === "" ? [] : [line.trimEnd()]));
}

/** The lines of `text`, each after a bar: none can pass for a line of what stands around it. */
export function barred(text: string): string {
	return linesOf(text)
		.map((line) => `| ${line}`)
		.join("\n");
}
