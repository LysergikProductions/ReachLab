import { compactPcm } from './audio/compact.mjs'
import { creditHTML, creditText } from './audio/pack.mjs'
import { build } from 'esbuild'
import { guideHTML } from './tools/truck-guides.mjs'
import { englishReport, frenchReport } from './tools/reports-fr.mjs'
import { mkdirSync, readFileSync as read, writeFileSync as write } from 'node:fs'
const sightCode = (await build({
  entryPoints: ['src/sightWorker.js'], bundle: true, format: 'iife',
  platform: 'browser', target: ['chrome100','edge100'], minify: true,
  legalComments: 'inline', write: false,
})).outputFiles[0].text
const workerCode = (await build({
  entryPoints: ['src/forecastWorker.js'], bundle: true, format: 'iife',
  platform: 'browser', target: ['chrome100','edge100'], minify: true,
  legalComments: 'inline', write: false,
})).outputFiles[0].text
const bundle = (
  await build({
    entryPoints: ['src/main.js'],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['chrome100', 'edge100'],
    minify: true,
    plugins: [compactPcm],
    loader: {'.css':'text','.html':'text'},
    define: { __SIGHT_CODE__: JSON.stringify(sightCode), __FORECAST_CODE__: JSON.stringify(workerCode), __INITIAL_TPS__: 'RL_INITIAL_TPS' },
    legalComments: 'inline',
    write: false,
  })
).outputFiles[0].text
let html = read('src/template.html', 'utf8'),
  css = read('src/style.css', 'utf8') + '\n' + read('src/support.css', 'utf8') + '\n' + read('src/setup209.css', 'utf8') + '\n' + read('src/trailer.css', 'utf8') + '\n' + read('src/cargoProgress.css', 'utf8')
css += ['compare','usb','strain','fleet','donate','launch'].map(k=>read('src/'+k+'.css','utf8')).join('\n')
html = html.replace('<!--ACCESSORIES-->',()=>['compare','usb','donate'].map(k=>read('src/'+k+'.html','utf8')).join('\n'))
html = html.replace('<!--LAUNCH-->',()=>read('src/launch.html','utf8'))
const preview = id => 'data:image/webp;base64,' + read('src/launch/'+id+'.webp').toString('base64')
for (const id of ['7500','4250','5500']) html = html.replace('@'+id+'@',()=>preview(id))
css = css.replace('@warehouse@',()=>preview('warehouse'))
// Generate each page once. The hosted and offline guides share the same bytes.
function embed(id, en, fr) {
  html = html.replace('/*REFERENCE_'+id+'*/',()=>read(en).toString('base64'))
    .replace('/*FRENCH_'+id+'*/',()=>read(fr).toString('base64'))
}
const french = 'fr/reachlab/'
mkdirSync(french+'guides', {recursive:true})
for (const id of ['7500','4250','5500']) {
  const path = 'guides/'+id+'.html'
  if (id !== '5500') {
    write(path,guideHTML(id))
    write(french+path,guideHTML(id,'fr'))
  }
  embed(id, path, french+path)
}
for (const [slug,version] of [['traction','3.0.3'],['acceleration','3.0.9']]) {
  const original=read('verification/'+slug+'-'+version+'.html','utf8')
  const path=slug+'/index.html'
  mkdirSync('reports/'+slug, {recursive:true})
  mkdirSync(french+slug, {recursive:true})
  write('reports/'+path,englishReport(slug,original))
  write(french+path,frenchReport(slug,original))
  embed(slug,'reports/'+path,french+path)
}
const translation=['controls','operation','handling','readings']
  .map(part=>read('src/fr/'+part+'.html','utf8')).join('\n')
  .replace('<!--SOUND_SOURCES-->','').replace('<!--REACHLAB_LICENSE-->','')
html=html.replace('<!--FRENCH_GUIDE-->',()=>
  '<template id="frManual"><div class="body"><div class="page" id="controls">'+translation+'</template>')
const fonts = [
  ['Inter', '@fontsource-variable/inter', 'wght', '100 900'],
  ['Plex', '@fontsource/ibm-plex-mono', '500', 500],
  ['Barlow', '@fontsource/barlow-condensed', '600', 600],
  ['Barlow', '@fontsource/barlow-condensed', '700', 700],
]
const licence = read('LICENSE', 'utf8').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
let credits = creditText
for (const [name, pkg, f, w] of fonts) {
  const file = 'node_modules/' + pkg + '/files/' + pkg.split('/')[1] + '-latin-' + f + '-normal.woff2'
  css +=
    '@font-face{font-family:' +
    name +
    ';font-weight:' +
    w +
    ';src:url(data:font/woff2;base64,' +
    read(file).toString('base64') +
    ') format("woff2")}'
}
for (const pkg of new Set(['three', ...fonts.map((f) => f[1])]))
  credits += pkg + '\n' + read('node_modules/' + pkg + '/LICENSE', 'utf8') + '\n'
if (!bundle.includes('RL_INITIAL_TPS')) throw new Error('Rate placeholder missing')
for(const hz of [60,120,240]) {
 const game=html
    .replace('<!--REACHLAB_LICENSE-->', () => licence)
    .replace('<!--SOUND_SOURCES-->', () => creditHTML)
    .replace('/*CSS*/', () => css)
    .replace('/*BUNDLE*/', () => bundle.replaceAll('RL_INITIAL_TPS', String(hz)).replaceAll('</script', '<\\/script')) +
    '\n<!--\n' +
    credits.replaceAll('--', '—') +
    '\n-->'
 const content=game.replace('<title>Reach Lab 3.1.4','<title>Reach Lab 3.1.4 · '+hz+' TPS')
 write('ReachLab-3.1.4-'+hz+'TPS.html',content)
 if(hz===240)write('ReachLab.html',content)
}
write('Third-party.txt', credits)
