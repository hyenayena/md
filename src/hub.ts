import {mkdirSync} from 'node:fs';
import path from 'node:path';
import {INSTRUCTIONS, OLD_INSTRUCTIONS} from './instructions.js';

export const HUB_DIRS = ['agents', 'skills', 'commands', 'output-styles'] as const;

/** What of the hub every chat sees, whatever it was given: the instructions, under the old name too, and the folders above. The rest is knowledge. */
export const HUB_SHARED: readonly string[] = [INSTRUCTIONS, OLD_INSTRUCTIONS, ...HUB_DIRS];

export const hubDir = (yenaData: string): string => path.join(yenaData, 'md');

export function ensureHub(dir: string): void {
	for (const name of HUB_DIRS) mkdirSync(path.join(dir, name), {recursive: true});
}
