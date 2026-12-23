import {randomBytes} from 'node:crypto';
import {closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, readSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';

// The instructions every model gets. Each provider shows them to its model under the name of its own ecosystem
// (CLAUDE.md, GEMINI.md, AGENTS.md): only a name, never a file, a link or a copy in the hub.
export const INSTRUCTIONS = 'YENA.md';
// The name they had while Claude was the only model.
export const OLD_INSTRUCTIONS = 'CLAUDE.md';
export const INSTRUCTIONS_MAX = 64 * 1024;

const kind = (file: string): 'none' | 'folder' | 'file' => {
	const st = lstatSync(file, {throwIfNoEntry: false});
	return st === undefined ? 'none' : st.isDirectory() ? 'folder' : 'file';
};

export type Adopted = 'renamed' | 'both' | 'none';

// Gives the instructions of an older yena their name. With both files there, neither is touched: YENA.md counts.
export function adoptInstructions(hub: string): Adopted {
	const from = path.join(hub, OLD_INSTRUCTIONS);
	const to = path.join(hub, INSTRUCTIONS);
	if (kind(from) !== 'file') return 'none';
	if (kind(to) !== 'none') return 'both';
	try {
		renameSync(from, to);
		return 'renamed';
	} catch (error) {
		// Another yena process was first.
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 'none';
		throw error;
	}
}

// Where the instructions are: under the old name only while they could not be renamed (a read-only hub).
export function instructionsFile(hub: string): string {
	const file = path.join(hub, INSTRUCTIONS);
	const old = path.join(hub, OLD_INSTRUCTIONS);
	return kind(file) === 'none' && kind(old) === 'file' ? old : file;
}

export type ReadInstructions = {
	hub: string;
	// Paths closed to the reader; a rule on the old name holds too.
	deny?: readonly string[];
	followLink?: boolean;
	notice?: (text: string) => void;
};

const covers = (dir: string, file: string): boolean => {
	const rel = path.relative(dir, file);
	return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
};

export const instructionsClosed = (hub: string, deny: readonly string[]): boolean =>
	[INSTRUCTIONS, OLD_INSTRUCTIONS].some(n => deny.some(d => covers(d, path.join(hub, n))));

// Only this file: what it imports with @ is not read.
export function readInstructions({hub, deny = [], followLink = false, notice = () => {}}: ReadInstructions): string | undefined {
	const file = instructionsFile(hub);
	const name = path.basename(file);
	if (instructionsClosed(hub, deny)) return undefined;
	let fd: number;
	try {
		// A link could name any other file; a pipe must not hold the start.
		fd = openSync(file, constants.O_RDONLY | (followLink ? 0 : constants.O_NOFOLLOW) | constants.O_NONBLOCK);
	} catch (err) {
		const code = (err as NodeJS.ErrnoException).code;
		if (code !== 'ENOENT' && code !== 'ENOTDIR') notice(`${name} of the md hub is not loaded: ${code === 'ELOOP' ? 'it is a link' : 'it cannot be read'}.`);
		return undefined;
	}
	try {
		if (!fstatSync(fd).isFile()) return undefined;
		const buf = Buffer.alloc(INSTRUCTIONS_MAX + 1);
		let size = 0;
		for (let n = -1; n !== 0 && size < buf.length; size += n) n = readSync(fd, buf, size, buf.length - size, null);
		if (size > INSTRUCTIONS_MAX) notice(`${name} of the md hub is over ${INSTRUCTIONS_MAX / 1024} KB; only its beginning is loaded.`);
		const text = buf.subarray(0, Math.min(size, INSTRUCTIONS_MAX)).toString('utf8').trim();
		return text === '' ? undefined : text;
	} catch {
		notice(`${name} of the md hub is not loaded: it cannot be read.`);
		return undefined;
	} finally {
		closeSync(fd);
	}
}

export type InstructionsEdit = {
	hub: string;
	from: string;
	to: string;
	// Only says whether the edit would go through.
	dry?: boolean;
};

// Replaces one piece of the instructions, for a model whose own tools cannot reach the hub. Returns why not, or
// undefined when it is done. An empty `from` writes the first text of a missing or empty file.
export function editInstructions({hub, from, to, dry = false}: InstructionsEdit): string | undefined {
	if (from === to) return 'old_string and new_string are the same.';
	const file = instructionsFile(hub);
	const st = lstatSync(file, {throwIfNoEntry: false});
	if (st && !st.isFile()) return 'The instructions are not a plain file (a link or a folder); only the user can change them.';
	let before = '';
	if (st) {
		try {
			// A byte that is not UTF-8 would be lost on the way back.
			before = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(readFileSync(file));
		} catch {
			return 'The instructions cannot be read as text.';
		}
	}
	if (from === '' && before.trim() !== '') return 'The instructions are not empty: give the text to replace in old_string.';
	const at = before.indexOf(from);
	if (at < 0) return 'old_string is not in the instructions. They may have changed since this chat began.';
	if (from !== '' && before.indexOf(from, at + 1) >= 0) return 'old_string is there more than once: give more of the text around it.';
	const after = from === '' ? to : before.slice(0, at) + to + before.slice(at + from.length);
	if (Buffer.byteLength(after) > INSTRUCTIONS_MAX) return `The instructions would be over ${INSTRUCTIONS_MAX / 1024} KB.`;
	if (dry) return undefined;
	const tmp = `${file}.${randomBytes(4).toString('hex')}.tmp`;
	try {
		writeFileSync(tmp, after, {flag: 'wx', mode: st ? st.mode & 0o777 : 0o644});
		renameSync(tmp, file);
	} catch {
		rmSync(tmp, {force: true});
		return 'The instructions could not be written.';
	}
	return undefined;
}
