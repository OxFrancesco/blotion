// web.mjs JOBS.json OUTDIR CHROME: draws moments of Lottie files with lottie-web in headless Chrome. A job is {file, frame, out}.
import {createServer} from 'http';
import {readFileSync, existsSync} from 'fs';
import {createRequire} from 'module';
import {dirname, join, extname, resolve, sep} from 'path';
import {randomBytes} from 'crypto';
const need = createRequire(process.cwd() + '/');
const puppeteer = need('puppeteer-core');
const [jobs, out, chrome] = [JSON.parse(readFileSync(process.argv[2])), process.argv[3], process.argv[4]];
const player = readFileSync(join(process.cwd(), 'node_modules/lottie-web/build/player/lottie_svg.min.js'));
const files = [...new Set(jobs.map((j) => j.file))];
const kinds = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml'};
// Only this page knows the way in, and only files beside each animation are handed out.
const key = '/' + randomBytes(16).toString('hex');
const server = createServer((q, r) => {
  const all = decodeURIComponent(q.url);
  if (!all.startsWith(key + '/')) { r.statusCode = 404; return r.end(); }
  const p = all.slice(key.length);
  if (p === '/player.js') return r.end(player);
  const m = p.match(/^\/(\d+)\/(.*)$/);
  if (m && m[2] === '') { r.setHeader('content-type', 'text/html'); return r.end('<body style="margin:0;background:transparent"><div id="a" style="width:500px;height:500px"></div><script src="' + key + '/player.js"></script>'); }
  const f = m && (m[2] === 'data.json' ? files[+m[1]] : join(dirname(files[+m[1]]), m[2]));
  const home = m && files[+m[1]] ? resolve(dirname(files[+m[1]])) + sep : '';
  if (!f || !home || !resolve(f).startsWith(home) || !existsSync(f)) { r.statusCode = 404; return r.end(); }
  if (kinds[extname(f)]) r.setHeader('content-type', kinds[extname(f)]);
  r.end(readFileSync(f));
}).listen(0, '127.0.0.1');
await new Promise((k) => server.on('listening', k));
const browser = await puppeteer.launch({executablePath: chrome, args: ['--no-sandbox', '--force-color-profile=srgb', '--font-render-hinting=none']});
let at = 0;
const go = async () => {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('ERROR in the page:', String(e.message ?? e).slice(0, 200)));
  page.on('console', (e) => { if (e.type() === 'error' && !/404/.test(e.text())) console.log('page says:', e.text().slice(0, 200)); });
  await page.setViewport({width: 500, height: 500});
  while (at < files.length) {
    const i = at++;
    try {
      await page.goto(`http://127.0.0.1:${server.address().port}${key}/${i}/`);
      await page.evaluate(async () => { window.data = await (await fetch('data.json')).text(); });
      for (const j of jobs.filter((x) => x.file === files[i])) {
        // A fresh player for every moment: Chrome doesn't always repaint masks inside masks when one is moved on.
        await page.evaluate(async (f) => {
          if (window.item) item.destroy();
          window.item = lottie.loadAnimation({container: document.getElementById('a'), renderer: 'svg', loop: false, autoplay: false, animationData: JSON.parse(data)});
          item.addEventListener('error', (e) => console.error('lottie-web: ' + (e.nativeError && e.nativeError.stack || e.type)));
          if (!item.isLoaded) await Promise.race([new Promise((k) => item.addEventListener('DOMLoaded', k)), new Promise((k) => setTimeout(k, 5000))]);
          item.goToAndStop(f, true);
          await Promise.all([...document.querySelectorAll('image')].map((e) => { const m = new Image(); m.src = e.href.baseVal; return m.decode().catch(() => {}); }));
          await new Promise((k) => requestAnimationFrame(() => requestAnimationFrame(k)));
        }, j.frame);
        await page.screenshot({path: `${out}/${j.out}`, omitBackground: true});
      }
    } catch (e) { console.log('FAILED', files[i], String(e.message).slice(0, 200)); }
  }
};
await Promise.all([go(), go(), go(), go()]);
await browser.close(); server.close();
