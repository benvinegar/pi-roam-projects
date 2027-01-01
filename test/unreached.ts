/** The key of an SSH host nobody reaches. */
export const UNREACHED = `ssh-ed25519 ${Buffer.concat([
	Buffer.from([0, 0, 0, 11]),
	Buffer.from("ssh-ed25519"),
	Buffer.from([0, 0, 0, 32]),
	Buffer.alloc(32, 7),
]).toString("base64")}`;
