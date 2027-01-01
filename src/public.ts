import path from 'node:path';
import {ensureHub, HUB_DIRS, HUB_SHARED, hubDir} from './hub.js';

export {ensureHub, HUB_DIRS, HUB_SHARED};
export {adoptInstructions, editInstructions, INSTRUCTIONS, INSTRUCTIONS_MAX, instructionsClosed, instructionsFile, OLD_INSTRUCTIONS, readInstructions} from './instructions.js';
export {listSkills, readSkill, SKILL_MAX, type Skill, type SkillSources} from './skills.js';

export const hubDirFor = (moduleDataDir: string): string => hubDir(path.dirname(moduleDataDir));
