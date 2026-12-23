import assert from 'node:assert/strict';
import {existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {after, test} from 'node:test';
import plugin from '../src/index.js';
import {adoptInstructions, editInstructions, INSTRUCTIONS_MAX, instructionsFile, readInstructions} from '../src/instructions.js';

const tmp = mkdtempSync(path.join(tmpdir(), 'md-instructions-'));
after(() => rmSync(tmp, {recursive: true, force: true}));

const hub = (files: Record<string, string> = {}): string => {
	const dir = mkdtempSync(path.join(tmp, 'hub-'));
	for (const [name, text] of Object.entries(files)) writeFileSync(path.join(dir, name), text);
	return dir;
};
const read = (dir: string, name: string) => readFileSync(path.join(dir, name), 'utf8');

test('the instructions of an older yena get their name, byte for byte, once', () => {
	const text = '# CLAUDE.md\r\n\ttext \u0457\n\n';
	const dir = hub({'CLAUDE.md': text, 'SOUL.md': 's'});
	assert.equal(instructionsFile(dir), path.join(dir, 'CLAUDE.md'), 'before the rename the old file counts');
	assert.equal(adoptInstructions(dir), 'renamed');
	assert.deepEqual(readdirSync(dir).sort(), ['SOUL.md', 'YENA.md']);
	assert.equal(read(dir, 'YENA.md'), text);
	assert.equal(adoptInstructions(dir), 'none');
	assert.equal(adoptInstructions(hub()), 'none');
	assert.equal(adoptInstructions(path.join(tmp, 'missing')), 'none');
});

test('two files are both left as they are, and YENA.md counts', () => {
	const dir = hub({'CLAUDE.md': 'old', 'YENA.md': 'new'});
	assert.equal(adoptInstructions(dir), 'both');
	assert.equal(read(dir, 'CLAUDE.md'), 'old');
	assert.equal(read(dir, 'YENA.md'), 'new');
	assert.equal(readInstructions({hub: dir}), 'new');
});

test('a folder with the old name stays; a link moves as a link', () => {
	const dir = hub();
	mkdirSync(path.join(dir, 'CLAUDE.md'));
	assert.equal(adoptInstructions(dir), 'none');
	const linked = hub({'mine.md': 'text'});
	symlinkSync('mine.md', path.join(linked, 'CLAUDE.md'));
	assert.equal(adoptInstructions(linked), 'renamed');
	assert.equal(read(linked, 'YENA.md'), 'text');
	assert.equal(readInstructions({hub: linked, followLink: true}), 'text');
	const notices: string[] = [];
	assert.equal(readInstructions({hub: linked, notice: t => notices.push(t)}), undefined);
	assert.match(notices[0]!, /YENA\.md .* it is a link/);
});

test('reading: imports stay text, a denied file is not read under either name, a long one is cut', () => {
	const dir = hub({'YENA.md': 'Answer in Ukrainian.\n@SOUL.md\n', 'SOUL.md': 'PERSONA'});
	assert.equal(readInstructions({hub: dir}), 'Answer in Ukrainian.\n@SOUL.md');
	for (const deny of [dir, path.join(dir, 'YENA.md'), path.join(dir, 'CLAUDE.md')]) assert.equal(readInstructions({hub: dir, deny: [deny]}), undefined);
	assert.ok(readInstructions({hub: dir, deny: [path.join(dir, 'SOUL.md'), `${dir}-other`]}));
	assert.equal(readInstructions({hub: hub()}), undefined);
	assert.equal(readInstructions({hub: hub({'YENA.md': ' \n'})}), undefined);
	const notices: string[] = [];
	assert.equal(readInstructions({hub: hub({'YENA.md': 'y'.repeat(INSTRUCTIONS_MAX + 9)}), notice: t => notices.push(t)})!.length, INSTRUCTIONS_MAX);
	assert.match(notices[0]!, /over 64 KB/);
});

test('the plugin renames at load and says so in the log', async () => {
	const dir = hub({'CLAUDE.md': 'mine'});
	const lines: string[] = [];
	const add = (m: string) => void lines.push(m);
	const log = {error: add, warn: add, info: add, debug: add, addRedactor: () => {}, child: () => log};
	const host = {dataDir: dir, log, events: {emit: () => {}, on: () => () => {}}};
	await plugin(host);
	assert.ok(!existsSync(path.join(dir, 'CLAUDE.md')));
	assert.equal(read(dir, 'YENA.md'), 'mine');
	writeFileSync(path.join(dir, 'CLAUDE.md'), 'again');
	await plugin(host);
	assert.deepEqual(lines, ['instructions renamed', 'two instruction files in the hub, only the first is loaded']);
	assert.equal(read(dir, 'CLAUDE.md'), 'again');
});

test('an edit replaces one piece and nothing else', () => {
	const dir = hub({'YENA.md': '\ufeffone two\r\ntwo three\n', 'SOUL.md': 's'});
	const edit = (from: string, to: string, dry = false) => editInstructions({hub: dir, from, to, dry});
	assert.match(edit('two', 'x')!, /more than once/);
	assert.match(edit('four', 'x')!, /not in the instructions/);
	assert.match(edit('one', 'one')!, /the same/);
	assert.match(edit('', 'x')!, /not empty/);
	assert.match(edit('one', 'y'.repeat(INSTRUCTIONS_MAX))!, /over 64 KB/);
	assert.equal(edit('two three', '$& new', true), undefined);
	assert.equal(read(dir, 'YENA.md'), '\ufeffone two\r\ntwo three\n', 'a dry run writes nothing');
	assert.equal(edit('two three', '$& new'), undefined);
	assert.equal(read(dir, 'YENA.md'), '\ufeffone two\r\n$& new\n');
	assert.deepEqual(readdirSync(dir).sort(), ['SOUL.md', 'YENA.md']);
});

test('an edit never follows a link, keeps bytes that are not text, and can write the first line', () => {
	const linked = hub({'SOUL.md': 'persona'});
	symlinkSync('SOUL.md', path.join(linked, 'YENA.md'));
	assert.match(editInstructions({hub: linked, from: 'persona', to: 'x'})!, /not a plain file/);
	assert.equal(read(linked, 'SOUL.md'), 'persona');
	const binary = hub();
	writeFileSync(path.join(binary, 'YENA.md'), Buffer.from([0x61, 0xff]));
	assert.match(editInstructions({hub: binary, from: 'a', to: 'b'})!, /cannot be read/);
	const fresh = hub();
	assert.equal(editInstructions({hub: fresh, from: '', to: 'first'}), undefined);
	assert.equal(read(fresh, 'YENA.md'), 'first');
});
