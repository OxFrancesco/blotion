// bundle.mjs ENTRY OUTDIR: turns a Remotion project into one script and one style sheet that Blotion runs. `remotion` and `@remotion/*` become shim/.
// React and everything else come from the project's own node_modules, or from ours (made by ../setup.sh react) when it has none.
// --watch keeps going and writes again on every change.
import {existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname, extname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const here = realpathSync(dirname(fileURLToPath(import.meta.url))), native = join(here, 'js/native.js'), tools = join(here, 'tools/node_modules');
const {build, context} = createRequire(join(here, 'tools/x.js'))('esbuild');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--')), entry = resolve(args[0]), out = resolve(args[1]);
if (!existsSync(entry)) { console.error(`blotion: there is no ${entry}`); process.exit(1); }
let root = dirname(entry); while (!existsSync(join(root, 'package.json')) && dirname(root) !== root) root = dirname(root);
if (!existsSync(join(root, 'package.json'))) root = dirname(entry);
mkdirSync(out, {recursive: true});
const read = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const find = (name, from = root) => { for (let d = from; ; d = dirname(d)) { const p = join(d, 'node_modules', name); if (existsSync(p)) return p; if (dirname(d) === d) break; } const p = join(tools, name); return existsSync(p) ? p : null; };

// ---- our own @remotion packages

const camel = (s) => s.replace(/-(.)/g, (_, c) => c.toUpperCase());
const SHIM = {
  remotion: 'remotion', 'remotion/no-react': 'remotion', '@remotion/media': 'remotion', '@remotion/transitions': 'transitions', '@remotion/motion-blur': 'transitions', '@remotion/animation-utils': 'transitions', '@remotion/paths': 'paths', '@remotion/shapes': 'paths', '@remotion/noise': 'paths',
  '@remotion/captions': 'media', '@remotion/layout-utils': 'media', '@remotion/media-utils': 'media', '@remotion/fonts': 'media', '@remotion/gif': 'media', '@remotion/lottie': 'media', '@remotion/animated-emoji': 'media', '@remotion/preload': 'media', '@remotion/openai-whisper': 'media', '@remotion/elevenlabs': 'media', '@remotion/rounded-text-box': 'media', '@remotion/light-leaks': 'media', '@remotion/starburst': 'media', '@remotion/three': 'three', '@remotion/zod-types': 'zod'
};
const STYLES = ['fade', 'slide', 'wipe', 'flip', 'clock-wipe', 'iris', 'none', 'cube'];
const NOT = {'@remotion/rive': 'Rive runs as WebAssembly, which Blotion’s JavaScript engine doesn’t have', '@remotion/skia': 'Skia runs as WebAssembly, which Blotion’s JavaScript engine doesn’t have', '@remotion/player': '<Player> shows a video on a web page', '@remotion/web-renderer': 'it renders in a browser'};
const ours = (p) => {
  // The name becomes part of a script below.
  if (!/^[\w@/.-]+$/.test(p) || !/^[A-Za-z0-9-]*$/.test(p.split('/').slice(2).join('/')) && !SHIM[p] && !/^@remotion\/(tailwind|cli|bundler|renderer|studio|eslint)/.test(p)) return {errors: [{text: `Blotion has no ${p}`}]};
  if (SHIM[p]) return {path: join(here, 'shim', `${SHIM[p]}.js`)};
  let m;
  if ((m = /^@remotion\/transitions\/(.+)$/.exec(p))) return STYLES.includes(m[1]) ? {path: join(here, 'shim/transitions.js')} : {path: p, namespace: 'blot', pluginData: `export {mixed} from ${JSON.stringify(join(here, 'shim/transitions.js'))}; import {mixed as m} from ${JSON.stringify(join(here, 'shim/transitions.js'))}; export const ${camel(m[1])} = m(${JSON.stringify(m[1])});`};
  if ((m = /^@remotion\/effects(?:\/(.+))?$/.exec(p))) { const names = m[1] ? [m[1]] : EFFECTS(); return {path: p, namespace: 'blot', pluginData: `import {effect} from ${JSON.stringify(join(here, 'shim/media.js'))};\n${names.map((n) => `export const ${camel(n)} = effect(${JSON.stringify(n)});`).join('\n')}`}; }
  if ((m = /^@remotion\/google-fonts(?:\/(.+))?$/.exec(p))) return m[1] ? {path: p, namespace: 'blot', pluginData: `import {googleFont} from ${JSON.stringify(join(here, 'shim/media.js'))};\nexport const {loadFont, getInfo, fontFamily} = googleFont(${JSON.stringify(family(m[1]))}, ${JSON.stringify(m[1])});`} : {path: join(here, 'shim/media.js')};
  if (/^@remotion\/(tailwind|tailwind-v4|cli|bundler|renderer|studio|eslint)/.test(p)) return {path: p, namespace: 'blot', pluginData: 'module.exports = new Proxy({}, {get: (_, k) => k === "Config" ? new Proxy({}, {get: () => () => {}}) : k === "__esModule" ? true : () => {}});'};
  const why = NOT[p.split('/').slice(0, 2).join('/')];
  return {errors: [{text: `Blotion has no ${p}${why ? `: ${why}` : ''}`}]};
};
const EFFECTS = () => [...new Set(readFileSync(join(here, '../blotion/fx.blood'), 'utf8').match(/"[a-z][-a-z]+"/g)?.map((s) => s.slice(1, -1)) ?? [])];
// "DMSans" is "DM Sans". Google's own list settles the odd ones, such as "M PLUS 1p".
const family = (n) => {
  const list = join(here, 'tools/fonts.json'), l = read(list); const hit = l?.find((f) => f.replace(/[^A-Za-z0-9]/g, '') === n); if (hit) return hit;
  return n.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/([0-9])([A-Z][a-z])/g, '$1 $2');
};

// ---- Tailwind: its own compiler writes the style sheet, from the classes in the project

const isTailwind = (css) => /@tailwind\s|@import\s+['"]tailwindcss|@apply\s|@theme\b/.test(css);
const files = (dir, o = []) => { for (const f of readdirSync(dir, {withFileTypes: true})) { if (/^(node_modules|\.|out$|build$|dist$|public$)/.test(f.name)) continue; const p = join(dir, f.name); if (f.isDirectory()) files(p, o); else if (/\.(jsx?|tsx?|mjs|html|mdx?)$/.test(f.name)) o.push(p); } return o; };
const tailwind = async (path, css) => {
  const own = find('tailwindcss'), v = own ? +read(join(own, 'package.json')).version.split('.')[0] : 0, base = dirname(path), req = createRequire(join(root, 'x.js')), mine = createRequire(join(here, 'tools/x.js')), get = async (n) => { let p; try { p = req.resolve(n); } catch { p = mine.resolve(n); } return import(pathToFileURL(p)); };
  if (v === 3 || (!v && /@tailwind\s/.test(css))) {
    const [{default: postcss}, {default: tw}] = [await get('postcss'), await get('tailwindcss')], cfg = ['tailwind.config.js', 'tailwind.config.ts', 'tailwind.config.cjs', 'tailwind.config.mjs'].map((f) => join(root, f)).find(existsSync); let c = {};
    if (cfg) { const t = join(out, 'tailwind.config.mjs'); await build({entryPoints: [cfg], bundle: true, platform: 'node', format: 'esm', outfile: t, packages: 'external', logLevel: 'error'}); c = (await import(pathToFileURL(t) + `?${Date.now()}`)).default; }
    return (await postcss([tw({...c, content: files(root).map((f) => ({raw: readFileSync(f, 'utf8'), extension: extname(f).slice(1)}))})]).process(css, {from: path})).css;
  }
  const {compile} = await get('@tailwindcss/node'), {Scanner} = await get('@tailwindcss/oxide'), c = await compile(css, {base, onDependency() {}}), scan = new Scanner({sources: [{base: root, pattern: '**/*', negated: false}, ...c.sources]});
  return c.build(scan.scan());
};

// ---- the build

const sheets = [], used = new Set(); // `used`: the files that are only pointed at, wherever they are
// A picture, sound or font that a script or style sheet points at may be read from anywhere. Nothing else is, and nothing hidden.
const MEDIA = 'png|jpe?g|webp|gif|avif|bmp|svg|mp4|mov|webm|mkv|mp3|wav|aac|m4a|ogg|opus|flac|ttf|otf|woff2?|lottie|riv|glb|gltf|hdr|bin', media = new RegExp(`\\.(${MEDIA})$`, 'i');
const realRoot = realpathSync(root);
const point = (p) => { try { p = realpathSync(p); } catch { return; } if (media.test(p) && statSync(p).isFile() && !relative(realRoot, p).split(sep).some((s, i, a) => s[0] === '.' && s !== '..' && !a.slice(0, i).includes('node_modules'))) used.add(p); };
const plugin = {name: 'blotion', setup(b) {
  b.onStart(() => { sheets.length = 0; used.clear(); });
  // The first script, and what js/native.js holds. Both have a name of their own that no file can have: a project that asks for either is refused.
  b.onResolve({filter: /^blotion:start$/}, (a) => (a.kind === 'entry-point' ? {path: 'start', namespace: 'blotion-start'} : {errors: [{text: `${a.path} is Blotion's own`}]}));
  b.onLoad({filter: /.*/, namespace: 'blotion-start'}, () => ({contents: `import '../js/native.js'; import ${JSON.stringify(entry)}; import ${JSON.stringify(join(here, 'js/run.js'))};`, loader: 'js', resolveDir: root}));
  b.onResolve({filter: /native\.js$/}, (a) => (a.path === '../js/native.js' || a.path === './native.js') && (a.namespace === 'blotion-start' || (a.namespace === 'file' && a.importer.startsWith(here + sep))) ? {path: native, namespace: 'blotion-native'} : undefined);
  b.onLoad({filter: /.*/, namespace: 'blotion-native'}, () => ({contents: readFileSync(native, 'utf8'), loader: 'js'}));
  b.onLoad({filter: /native\.js$/}, (a) => (a.path === native ? {errors: [{text: 'react/js/native.js is Blotion\'s own'}]} : undefined));
  b.onResolve({filter: /^(remotion|@remotion\/.+)(\/.*)?$/}, (a) => (a.importer.startsWith(join(here, 'shim')) ? undefined : ours(a.path)));
  b.onLoad({filter: /.*/, namespace: 'blot'}, (a) => ({contents: a.pluginData, loader: 'js', resolveDir: here}));
  // The project's first file does its work by being loaded, whatever its package.json says about side effects.
  b.onResolve({filter: /^\//}, (a) => (a.path === entry ? {path: entry, sideEffects: true} : undefined));
  // What a style sheet points at stays a file, wherever the sheet came from.
  b.onResolve({filter: /.*/}, (a) => { if (a.kind !== 'url-token') return; const p = join(a.resolveDir, a.path.split(/[?#]/)[0]), there = /^\.{0,2}\/?[^/:#]/.test(a.path) && !/^\//.test(a.path) && existsSync(p); if (there) point(p); return {path: there ? p : a.path, external: true}; });
  // One React for everything: the project's.
  b.onResolve({filter: /^(react|react-dom|scheduler|zod|three|@react-three\/fiber)(\/.*)?$/}, async (a) => { if (a.pluginData?.seen) return; const from = a.importer.startsWith(here) || !find(a.path.startsWith('@') ? a.path.split('/').slice(0, 2).join('/') : a.path.split('/')[0], a.resolveDir) ? root : a.resolveDir; let r = await b.resolve(a.path, {resolveDir: from, kind: a.kind, pluginData: {seen: true}}); if (r.errors.length) r = await b.resolve(a.path, {resolveDir: join(here, 'tools'), kind: a.kind, pluginData: {seen: true}}); return r; });
  // A picture, sound or font that's imported stays where it is: the script gets its path.
  b.onLoad({filter: media}, (a) => (point(a.path), {contents: `module.exports = ${JSON.stringify(a.path.split('/').map((s) => encodeURIComponent(s).replace(/['()]/g, (c) => '%' + c.charCodeAt(0).toString(16))).join('/'))};`, loader: 'js'}));
  b.onLoad({filter: /\.css$/}, async (a) => {
    let css = readFileSync(a.path, 'utf8'); const mod = /\.module\.css$/.test(a.path); if (isTailwind(css)) css = await tailwind(a.path, css);
    if (mod) return {contents: css, loader: 'local-css', resolveDir: dirname(a.path)};
    return {contents: css, loader: 'css', resolveDir: dirname(a.path)};
  });
  for (const [end, name] of [['scss', 'sass'], ['sass', 'sass'], ['less', 'less']]) b.onLoad({filter: new RegExp(`\\.${end}$`)}, async (a) => { const p = find(name); if (!p) return {errors: [{text: `${a.path} needs the ${name} package in the project`}]}; const m = await import(pathToFileURL(createRequire(join(p, 'x.js')).resolve(p))), css = name === 'sass' ? (m.compile ?? m.default.compile)(a.path, {loadPaths: [join(root, 'node_modules')]}).css : (await m.default.render(readFileSync(a.path, 'utf8'), {filename: a.path})).css; return {contents: css, loader: a.path.includes('.module.') ? 'local-css' : 'css', resolveDir: dirname(a.path)}; });
}};
const tsconfig = [join(root, 'tsconfig.json')].find(existsSync), env = {}; for (const f of ['.env']) if (existsSync(join(root, f))) for (const l of readFileSync(join(root, f), 'utf8').split('\n')) { const m = /^\s*(?:export\s+)?(\w+)\s*=\s*(.*?)\s*$/.exec(l); if (m && /^REMOTION_/.test(m[1])) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2'); }
for (const k in process.env) if (/^REMOTION_/.test(k)) env[k] = process.env[k];
const common = {bundle: true, format: 'iife', platform: 'browser', target: 'es2022', logLevel: 'warning', legalComments: 'none', minifySyntax: true, minifyWhitespace: true, keepNames: false, charset: 'utf8', define: {'process.env.NODE_ENV': '"production"', 'import.meta.env': '{"PROD":true,"MODE":"production"}', 'import.meta.url': '"http://localhost:3000/bundle.js"', global: 'globalThis', __dirname: '"/"', 'process.env': JSON.stringify({NODE_ENV: 'production', ...env})}};
const app = {...common, entryPoints: ['blotion:start'], outfile: join(out, 'app.new.js'), plugins: [plugin], jsx: 'automatic', loader: {'.js': 'jsx', '.txt': 'text', '.srt': 'text', '.vtt': 'text', '.glsl': 'text', '.vert': 'text', '.frag': 'text', '.md': 'text'}, mainFields: ['browser', 'module', 'main'], conditions: ['browser', 'import', 'module'], nodePaths: [tools], sourcemap: 'external', metafile: true, ...(tsconfig ? {tsconfig} : {})};
const page = {...common, entryPoints: [join(here, 'js/web.js')], outfile: join(out, 'page.js')};
const swap = (r) => {
  if (r.errors?.length) return false;
  renameSync(join(out, 'app.new.js'), join(out, 'app.js')); renameSync(join(out, 'app.new.js.map'), join(out, 'app.js.map'));
  const css = join(out, 'app.new.css'); writeFileSync(join(out, 'app.css'), existsSync(css) ? readFileSync(css) : '');
  const pub = [join(root, 'public'), join(dirname(entry), 'public')].find((p) => existsSync(p) && statSync(p).isDirectory()) ?? join(root, 'public');
  mkdirSync(join(out, 'cache'), {recursive: true}); writeFileSync(join(out, 'places.json'), JSON.stringify({public: resolve(process.env.BLOTION_PUBLIC || pub), dir: root, cache: join(out, 'cache'), read: [...used]})); writeFileSync(join(out, "stamp"), String(Date.now()));
  return true;
};
try {
  await build(page);
  if (process.argv.includes('--watch')) { const c = await context({...app, plugins: [plugin, {name: 'swap', setup(b) { b.onEnd((r) => { if (swap(r)) console.error('blotion: built'); }); }}]}); await c.watch(); }
  else if (!swap(await build(app))) process.exit(1);
} catch (e) { if (!e.errors) console.error(e); else if (e.errors.some((x) => /^Could not resolve/.test(x.text)) && read(join(root, 'package.json'))?.dependencies && !existsSync(join(root, 'node_modules'))) console.error(`blotion: the project's packages aren't there yet: run "npm install" in ${root}`); process.exit(1); }
void isAbsolute;
