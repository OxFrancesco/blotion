// record.mjs: calls Remotion's public functions and writes what they give to expected.json. Run it where node_modules holds Remotion 4.0.550.
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {calls} from './calls.js';
const req = createRequire(join(process.cwd(), 'x.js')), get = async (n) => import(pathToFileURL(req.resolve(n)));
const all = {...(await get('remotion/no-react')).NoReactInternals, ...(await get('remotion/no-react')), ...(await get('@remotion/paths')), ...(await get('@remotion/noise')), ...(await get('@remotion/shapes')), ...(await get('@remotion/captions')), ...(await get('@remotion/animation-utils')), ...(await get('@remotion/media-utils'))};
const own = await get('remotion'), {Easing} = own, out = {};
for (const [name, args] of calls(Easing)) { const f = own[name] ?? all[name]; let v; try { v = f(...args); if (v && v.instructions) v = {path: v.path, width: v.width, height: v.height}; } catch (e) { v = {error: String(e.message).slice(0, 80)}; } (out[name] ??= []).push(v === undefined ? null : v); }
writeFileSync(new URL('expected.json', import.meta.url), JSON.stringify(out)); console.log(Object.values(out).flat().length, 'values');
