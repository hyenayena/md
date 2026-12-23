import type {ModulePlugin} from '../../../src/api.js';
import {ensureHub} from './hub.js';
import {adoptInstructions, INSTRUCTIONS, OLD_INSTRUCTIONS} from './instructions.js';

const plugin: ModulePlugin = host => {
	try {
		ensureHub(host.dataDir);
	} catch (error) {
		host.log.warn('hub not created', {dir: host.dataDir, err: error});
	}
	try {
		const adopted = adoptInstructions(host.dataDir);
		if (adopted === 'renamed') host.log.info('instructions renamed', {from: OLD_INSTRUCTIONS, to: INSTRUCTIONS});
		if (adopted === 'both') host.log.warn('two instruction files in the hub, only the first is loaded', {files: [INSTRUCTIONS, OLD_INSTRUCTIONS]});
	} catch (error) {
		host.log.warn('instructions not renamed', {dir: host.dataDir, err: error});
	}
	return [];
};

export default plugin;
