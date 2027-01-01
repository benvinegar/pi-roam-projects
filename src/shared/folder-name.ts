// A folder in words.

/** A folder as people write it: from the home folder on, where it is in there. */
export function folderName(folder: string, home: string | undefined): string {
	return home !== undefined && (folder === home || folder.startsWith(`${home}/`))
		? `~${folder.slice(home.length)}`
		: folder;
}
