// A document as a still picture: the beginning of its text, read and drawn here as it changes. Pi's own view of a document
// answers the page's commands (Copy link, Share), also where nobody can press it, and is an editor while the reader edits
// the document elsewhere.

import { Markdown } from "@earendil-works/elanor-markdown/react";
import { idOf, type SessionId, type ThingId } from "@earendil-works/pi-roam/v1";
import { DocumentKind, DocumentText } from "@earendil-works/pi-roam/v1/markdown-documents";
import { type CollabText, useCollabText, useThing } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useSyncExternalStore } from "react";
import styles from "../shared/projects.module.css";

const NO_READ = [] as const;

/** How much of a document is drawn, in characters: more than a card has room for. */
const DRAWN_MAX = 4_000;

/** The document's first lines; nothing for an empty one and until it is read. */
export function DocumentPicture({ session, thing }: { readonly session: SessionId; readonly thing: ThingId }) {
	const document = useThing(DocumentKind, session, idOf(DocumentKind, { thing, kind: DocumentKind.name }), NO_READ);
	// Read only: without the right to write there is no cursor of the reader's for others to see.
	const text = useCollabText(DocumentText, document.kind === "ready" ? document.held.can.read : undefined, undefined);
	return text.kind === "open" ? <Beginning text={text.session} /> : null;
}

function Beginning({ text }: { readonly text: Extract<CollabText, { readonly kind: "open" }>["session"] }) {
	const follow = useCallback((onChange: () => void) => text.follow(onChange), [text]);
	const words = useSyncExternalStore(follow, () => text.text.toString().slice(0, DRAWN_MAX));
	return words.trim() === "" ? null : (
		<div className={styles.documentPicture} data-projects-document="">
			<Markdown text={words} />
		</div>
	);
}
