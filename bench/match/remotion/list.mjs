// Writes src/list.js: every public effect and transition, by name.
import {readFileSync, writeFileSync} from 'fs';
const names = (p) => Object.keys(JSON.parse(readFileSync(`node_modules/@remotion/${p}/package.json`)).exports).filter((k) => k !== '.' && k !== './package.json' && !k.includes('internal') && !k.includes('*') && !k.includes('preview')).map((k) => k.slice(2));
let s = ''; const e = names('effects'), t = names('transitions');
e.forEach((n, i) => (s += `import * as e${i} from '@remotion/effects/${n}';\n`));
t.forEach((n, i) => (s += `import * as t${i} from '@remotion/transitions/${n}';\n`));
s += `export const effects = {${e.map((n, i) => `'${n}': e${i}`)}};\nexport const transitions = {${t.map((n, i) => `'${n}': t${i}`)}};\n`;
writeFileSync('src/list.js', s); console.log(e.length, 'effects', t.length, 'transitions');
