// stills.mjs LIST OUT [NAME...]: draws moments of many projects with Remotion and with Blotion and scores how alike they are. 1 is identical.
// A line of LIST is: NAME ENTRY COMPOSITION,COMPOSITION... [FRAMES] [PROPS]. FRAMES is how many moments, spread over the video (4).
// Run it where node_modules holds Remotion. PLAYER is the built react.main. Remotion's pictures are kept, so each is made once.
import {execFile, execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
const run = promisify(execFile), here = dirname(fileURLToPath(import.meta.url)), root = join(here, '../..'), req = createRequire(join(process.cwd(), 'x.js'));
const {openBrowser, renderStill, selectComposition} = await import(req.resolve('@remotion/renderer'));
const [list, outDir, ...only] = process.argv.slice(2), out = resolve(outDir), player = process.env.PLAYER ?? join(root, 'out/reactor'), gl = {gl: 'swangle', enableMultiProcessOnLinux: true};
const jobs = readFileSync(list, 'utf8').split('\n').filter((l) => l.trim() && l[0] !== '#').map((l) => { const m = /^(\S+)\s+(\S+)\s+(\S+)(?:\s+(\d+))?(?:\s+(\{.*\}))?$/.exec(l); return {name: m[1], entry: resolve(dirname(resolve(list)), m[2]), comps: m[3].split(','), n: +(m[4] ?? 4), props: JSON.parse(m[5] ?? '{}')}; }).filter((j) => !only.length || only.includes(j.name));
const first = (e) => String(e.stderr || e.message || e).replace(/\u001b\[[\d;]*m/g, '').split('\n').filter((l) => l.trim() && !/^Command failed/.test(l)).slice(0, 2).join(' | ').slice(0, 260);
const up = (e) => { let d = dirname(e); while (!existsSync(join(d, 'package.json')) && dirname(d) !== d) d = dirname(d); return existsSync(join(d, 'package.json')) ? d : dirname(e); };
const all = [], pool = async (l, n, f) => { let i = 0; await Promise.all(Array.from({length: n}, async () => { while (i < l.length) await f(l[i++]); })); };
let browser = null;
for (const j of jobs) {
  const d = join(out, j.name), shots = []; mkdirSync(join(d, 'r'), {recursive: true}); mkdirSync(join(d, 'b'), {recursive: true});
  try { await run('node', [join(root, 'react/bundle.mjs'), j.entry, join(d, 'bundle')]); } catch (e) { console.log(`${j.name}: Blotion can't bundle it: ${first(e)}`); continue; }
  for (const id of j.comps) {
    if (j.broken) break;
    const key = `${id.replace(/[^\w.-]/g, '_')}`, know = join(d, 'r', `${key}.json`);
    let info = existsSync(know) ? JSON.parse(readFileSync(know, 'utf8')) : null;
    if (!info) {
      const serveUrl = join(d, 'remotion');
      try {
        if (!existsSync(join(serveUrl, 'index.html'))) await run('npx', ['remotion', 'bundle', j.entry, `--out-dir=${serveUrl}`, '--log=error'], {cwd: up(j.entry), maxBuffer: 1e8});
        j.built = true; browser ??= await openBrowser('chrome', {chromiumOptions: gl});
        const composition = await selectComposition({serveUrl, id, inputProps: j.props, puppeteerInstance: browser, chromiumOptions: gl, logLevel: 'error'});
        info = {w: composition.width, h: composition.height, frames: composition.durationInFrames, at: [...new Set(Array.from({length: j.n}, (_, i) => Math.min(composition.durationInFrames - 1, Math.round(((i + 0.6) / j.n) * composition.durationInFrames))))]};
        await pool(info.at, 4, (frame) => renderStill({serveUrl, composition, frame, inputProps: j.props, output: join(d, 'r', `${key}-${frame}.png`), imageFormat: 'png', puppeteerInstance: browser, chromiumOptions: gl, logLevel: 'error', timeoutInMilliseconds: 60000}));
        writeFileSync(know, JSON.stringify(info));
      } catch (e) { console.log(`${j.name}/${id}: Remotion fails: ${first(e)}`); j.broken = !j.built; continue; }
    }
    for (const frame of info.at) shots.push({id, key, frame});
  }
  await pool(shots, 4, async (s) => {
    const r = join(d, 'r', `${s.key}-${s.frame}.png`), b = join(d, 'b', `${s.key}-${s.frame}.png`); rmSync(b, {force: true});
    try { await run(player, ['still', String(s.frame), b, '--comp', s.id, '--props', JSON.stringify(j.props), '--', join(d, 'bundle')], {timeout: 60000}); } catch (e) { s.bad = first(e); s.score = 0; return; }
    const size = 'format=rgba,split[p][q];[p]drawbox=c=black:t=fill:replace=1[p];[p][q]overlay=format=auto,format=yuv420p', {stderr} = await run('ffmpeg', ['-nostdin', '-i', r, '-i', b, '-filter_complex', `[0]${size}[a];[1]${size.replace(/\[([pq])\]/g, '[$12]')}[b];[a][b]ssim`, '-f', 'null', '-']).catch((e) => e);
    s.score = +(/All:([\d.]+)/.exec(stderr)?.[1] ?? 0);
  });
  for (const id of j.comps) { const l = shots.filter((s) => s.id === id); if (!l.length) continue; const m = l.reduce((a, s) => a + s.score, 0) / l.length, w = l.reduce((a, s) => (s.score < a.score ? s : a)); all.push(m); console.log(`${m.toFixed(4)} ${j.name}/${id}  worst ${w.score.toFixed(4)} at ${w.frame}${w.bad ? `  ${w.bad}` : ''}`); }
}
if (all.length) console.log(`mean ${(all.reduce((a, b) => a + b) / all.length).toFixed(4)}, ${all.filter((x) => x >= 0.98).length} of ${all.length} at .98 or better, ${all.filter((x) => x >= 0.95).length} at .95`);
await browser?.close({silent: true}); process.exit(0);
void execFileSync;
