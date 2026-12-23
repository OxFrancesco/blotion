// shot.mjs JOBS.json OUTDIR: renders many stills with one browser. A job is {id, comp, frame, props}.
import {openBrowser, renderStill, selectComposition} from '@remotion/renderer';
import {readFileSync, mkdirSync} from 'fs';
const [jobs, out] = [JSON.parse(readFileSync(process.argv[2])), process.argv[3]];
mkdirSync(out, {recursive: true});
const gl = {gl: 'swangle', enableMultiProcessOnLinux: true};
const browser = await openBrowser('chrome', {chromiumOptions: gl});
const serveUrl = 'bundle';
let i = 0;
const go = async () => { while (i < jobs.length) { const j = jobs[i++]; try {
  const composition = await selectComposition({serveUrl, id: j.comp, inputProps: j.props, puppeteerInstance: browser, chromiumOptions: gl, logLevel: 'error'});
  await renderStill({serveUrl, composition, frame: j.frame ?? 0, inputProps: j.props, output: `${out}/${j.id}.png`, imageFormat: 'png', puppeteerInstance: browser, chromiumOptions: gl, logLevel: 'error'});
} catch (e) { console.log('FAILED', j.id, String(e.message).slice(0, 160).replace(/\n/g, ' ')); } } };
await Promise.all([go(), go(), go(), go()]);
await browser.close({silent: true});
console.log(jobs.length, 'jobs'); process.exit(0);
