import {writeFile} from 'node:fs/promises';
import {starter,propose} from './domain/project.js';
import {showcase} from './drawings/deliver.js';
const d=propose(starter('Modern Farmhouse · Bloodfloor Studio'),{risers:16});
await writeFile('public/modern-farmhouse.html',showcase(d,'draft'));
