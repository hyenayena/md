import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {after, test} from 'node:test';
import {listSkills, readSkill, SKILL_MAX} from '../src/skills.js';

const tmp = mkdtempSync(path.join(tmpdir(), 'md-skills-'));
after(() => rmSync(tmp, {recursive: true, force: true}));

const put = (file: string, text: string): string => {
	mkdirSync(path.dirname(file), {recursive: true});
	writeFileSync(file, text);
	return file;
};
const skill = (description: string, body = 'body', more = ''): string => `---\nname: x\ndescription: ${description}\n${more}---\n\n${body}\n`;
const hubWith = (files: Record<string, string>): string => {
	const hub = mkdtempSync(path.join(tmp, 'hub-'));
	for (const [name, text] of Object.entries(files)) put(path.join(hub, 'skills', name), text);
	return hub;
};

test('module skills and the hub ones are one list; the user\'s own counts first', () => {
	const hub = hubWith({'notes/SKILL.md': skill('My notes'), 'doer/SKILL.md': skill('My doer'), 'synced/a/SKILL.md': skill('no'), '.trash/SKILL.md': skill('no'), 'hidden/SKILL.md': skill('no', 'x', 'disable-model-invocation: true\n')});
	const mods = mkdtempSync(path.join(tmp, 'mods-'));
	const modules = ['doer', 'pin'].map(name => ({name, skills: [{name, commands: [], file: put(path.join(mods, name, 'SKILL.md'), skill(`Module ${name}`))}]}));
	const list = listSkills({hub, modules: [...modules, {name: 'core'}, {name: 'gone', skills: [{name: 'gone', commands: [], file: path.join(mods, 'gone', 'SKILL.md')}]}]});
	assert.deepEqual(list.map(s => [s.name, s.description]), [['doer', 'My doer'], ['notes', 'My notes'], ['pin', 'Module pin']]);
	assert.deepEqual(listSkills({hub: path.join(tmp, 'missing')}), []);
});

test('descriptions: quoted, folded and continued', () => {
	const hub = hubWith({
		'a/SKILL.md': skill(`'It''s: one'`), 'b/SKILL.md': skill('"say \\"hi\\""'), 'c/SKILL.md': skill('>-\n  two\n  lines'),
		'd/SKILL.md': skill('goes\n  on: here'), 'e/SKILL.md': '---\r\ndescription: crlf\r\n---\r\ntext', 'f/SKILL.md': 'no head',
	});
	assert.deepEqual(listSkills({hub}).map(s => s.description), [`It's: one`, 'say "hi"', 'two lines', 'goes on: here', 'crlf', '']);
	assert.equal(readSkill({hub}, 'e'), 'text');
	assert.equal(readSkill({hub}, 'f'), 'no head');
});

test('a skill is read without its head and with plain tool names, its other files too', () => {
	const hub = hubWith({'a/SKILL.md': skill('d', 'Use `mcp__yena__run_command`.\n---\nmore'), 'a/reference/x.md': '---\nkept: 1\n---\n', 'a/.env': 'secret', 'a/big.md': 'x'.repeat(SKILL_MAX + 1), 'a/bin': 'a\0b'});
	const read = (file?: string) => readSkill({hub}, 'a', file);
	assert.equal(read(), 'Use `run_command`.\n---\nmore');
	assert.equal(read('reference/x.md'), '---\nkept: 1\n---');
	assert.match(read('big.md')!, /\[cut at 100 KB\]$/);
	for (const file of ['.env', 'bin', 'reference', 'none.md', '../b', '/etc/hosts']) assert.equal(read(file), undefined, file);
	assert.equal(readSkill({hub}, 'b'), undefined);
});

test('nothing outside the folder and nothing closed is read, by a link either', () => {
	const hub = hubWith({'a/SKILL.md': skill('d'), 'a/closed.md': 'x', 'b/SKILL.md': skill('d')});
	const secret = put(path.join(tmp, 'secret.md'), 'secret');
	symlinkSync(secret, path.join(hub, 'skills', 'a', 'link.md'));
	mkdirSync(path.join(hub, 'skills', 'c'));
	symlinkSync(secret, path.join(hub, 'skills', 'c', 'SKILL.md'));
	assert.equal(readSkill({hub}, 'a', 'link.md'), undefined);
	const deny = [path.join(hub, 'skills', 'b'), path.join(hub, 'skills', 'a', 'closed.md')];
	assert.deepEqual(listSkills({hub, deny}).map(s => s.name), ['a']);
	assert.equal(readSkill({hub, deny}, 'a', 'closed.md'), undefined);
	assert.equal(readSkill({hub}, 'a', 'closed.md'), 'x');
	// A folder of skills kept elsewhere is fine, unless that place is closed.
	symlinkSync(path.join(hub, 'skills', 'b'), path.join(hub, 'skills', 'z'));
	assert.deepEqual(listSkills({hub, deny}).map(s => s.name), ['a']);
	assert.deepEqual(listSkills({hub}).map(s => s.name), ['a', 'b', 'z']);
});

test('a module can have several skills; a reader gets only those whose commands it may run', () => {
	const mods = mkdtempSync(path.join(tmp, 'many-'));
	const of = (name: string, commands: string[]) => ({name, commands, file: put(path.join(mods, name, 'SKILL.md'), skill(name, 'body', `commands: ${commands.join(', ')}\n`))});
	const sources = {hub: hubWith({}), modules: [{name: 'm', skills: [of('read', ['m']), of('send', ['m', 'mail'])]}]};
	assert.deepEqual(listSkills(sources).map(s => [s.name, s.commands]), [['read', ['m']], ['send', ['m', 'mail']]]);
	const worker = {...sources, allowed: (c: string) => c === 'm'};
	assert.deepEqual(listSkills(worker).map(s => s.name), ['read']);
	assert.equal(readSkill(worker, 'send'), undefined);
});
