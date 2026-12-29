import {closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readSync, realpathSync} from 'node:fs';
import path from 'node:path';

// The skills every model gets: those of the installed modules (manifest "skills") and the user's own in the hub
// (skills/<name>/SKILL.md). Claude Code reads the same files itself; these functions are for the providers whose
// model cannot. Nothing is linked or copied.
const SKILL_FILE = 'SKILL.md';
export const SKILL_MAX = 100 * 1024;
const MAX_DESCRIPTION = 1024;
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export type Skill = {name: string; description: string; dir: string; commands: readonly string[]};

type ModuleSkill = {name: string; commands: readonly string[]; file: string};

export type SkillSources = {
	hub: string;
	// BuildInfo.modules of the host.
	modules?: readonly {name: string; skills?: readonly ModuleSkill[]}[];
	// Paths closed to the reader.
	deny?: readonly string[];
	// Whether the reader may run a console command. A skill whose commands it lacks is no use to it and is left out.
	allowed?: (command: string) => boolean;
};

const covers = (dir: string, file: string): boolean => {
	const rel = path.relative(dir, file);
	return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
};

const real = (p: string): string | undefined => {
	try {
		return realpathSync(p);
	} catch {
		return undefined;
	}
};

// A file of the skill's folder: a link may not lead out of it, and a closed path stays closed by either name.
function readInside(dir: string, rel: string, deny: readonly string[]): string | undefined {
	const file = path.resolve(dir, rel);
	const root = real(dir);
	const target = real(file);
	if (root === undefined || target === undefined || !covers(dir, file) || !covers(root, target)) return undefined;
	if (path.relative(root, target).split(path.sep).some(p => p.startsWith('.'))) return undefined;
	if (deny.some(d => covers(d, file) || covers(real(d) ?? d, target))) return undefined;
	let fd: number;
	try {
		fd = openSync(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
	} catch {
		return undefined;
	}
	try {
		if (!fstatSync(fd).isFile()) return undefined;
		const buf = Buffer.alloc(SKILL_MAX + 1);
		let size = 0;
		for (let n = -1; n !== 0 && size < buf.length; size += n) n = readSync(fd, buf, size, buf.length - size, null);
		const text = buf.subarray(0, Math.min(size, SKILL_MAX)).toString('utf8');
		if (text.includes('\0')) return undefined;
		return size > SKILL_MAX ? `${text}\n[cut at ${SKILL_MAX / 1024} KB]` : text;
	} catch {
		return undefined;
	} finally {
		closeSync(fd);
	}
}

// Claude knows the console's tools by longer names than the other models.
const plainTools = (text: string): string => text.replace(/\bmcp__yena__(?=\w)/g, '');

const HEAD = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

// The plain `key: value` lines of the head, with quoted, folded and continued values; that is all a skill uses.
function headOf(text: string): Map<string, string> {
	const out = new Map<string, string>();
	let key: string | undefined;
	for (const line of (HEAD.exec(text)?.[1] ?? '').split(/\r?\n/)) {
		const m = /^([A-Za-z][\w-]*):(?:[ \t]+(.*))?$/.exec(line);
		if (m) {
			key = m[1]!;
			const value = (m[2] ?? '').trim();
			out.set(key, /^[>|][+-]?\d?$/.test(value) ? '' : value);
		} else if (key !== undefined && /^\s+\S/.test(line)) out.set(key, `${out.get(key)} ${line.trim()}`.trim());
	}
	for (const [k, v] of out) {
		if (/^'.*'$/.test(v)) out.set(k, v.slice(1, -1).replaceAll("''", "'"));
		else if (/^".*"$/.test(v)) out.set(k, v.slice(1, -1).replace(/\\(["\\])/g, '$1'));
	}
	return out;
}

const hubSkills = (hub: string): {name: string; dir: string}[] => {
	const root = path.join(hub, 'skills');
	try {
		return readdirSync(root).map(name => ({name, dir: path.join(root, name)}));
	} catch {
		return [];
	}
};

export function listSkills({hub, modules = [], deny = [], allowed = () => true}: SkillSources): Skill[] {
	const found = new Map<string, Skill>();
	const own = modules.flatMap(m => (m.skills ?? []).filter(s => path.basename(s.file) === SKILL_FILE).map(s => ({name: s.name, dir: path.dirname(s.file)})));
	// The user's own skill counts before a module's of the same name.
	for (const {name, dir} of [...own, ...hubSkills(hub)]) {
		if (!NAME.test(name) || !lstatSync(path.join(dir, SKILL_FILE), {throwIfNoEntry: false})) continue;
		const text = readInside(dir, SKILL_FILE, deny);
		if (text === undefined) continue;
		const head = headOf(text);
		if (head.get('disable-model-invocation') === 'true') continue;
		const description = plainTools(head.get('description') ?? '').replace(/\s+/g, ' ').slice(0, MAX_DESCRIPTION);
		const commands = (head.get('commands') ?? '').split(',').map(c => c.trim()).filter(Boolean);
		if (!commands.every(allowed)) {
			// A user's skill hides the module's of its name also when it cannot be used.
			found.delete(name);
			continue;
		}
		found.set(name, {name, description, dir, commands});
	}
	return [...found.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
}

// The text of a skill without its head, or of another file of its folder; undefined when there is none to read.
export function readSkill(sources: SkillSources, name: string, file = SKILL_FILE): string | undefined {
	const skill = listSkills(sources).find(s => s.name === name);
	const text = skill && readInside(skill.dir, file, sources.deny ?? []);
	if (text === undefined) return undefined;
	return plainTools(path.normalize(file) === SKILL_FILE ? text.replace(HEAD, '') : text).trim();
}
