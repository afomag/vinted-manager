import { gunzipSync } from 'node:zlib';
import { existsSync } from 'node:fs';
import { build } from 'esbuild';
import { mkdir, cp, readFile, writeFile, rm } from 'node:fs/promises';
const out = 'dist/client';
await rm('dist', { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp('public', out, { recursive: true });
await cp('ocr', out+'/ocr', { recursive: true });
for (const name of ['tesseract.esm.min.js','worker.min.js']) {
  await cp('node_modules/tesseract.js/dist/'+name, out+'/ocr/'+name);
}
await cp('node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',out+'/ocr/tesseract-core-lstm.wasm.js');
for (const language of ['eng','por']) {
  const packed=await readFile('node_modules/@tesseract.js-data/'+language+'/4.0.0_best_int/'+language+'.traineddata.gz');
  await writeFile(out+'/ocr/'+language+'.traineddata',gunzipSync(packed));
}
if(existsSync('.openai/hosting.json')) await cp('.openai/hosting.json','dist/.openai/hosting.json');
// A clean checkout contains only code. Use line drawings until the owner adds the studio photographs.
if (!existsSync('public/img/jacket.webp')) {
  const script = await readFile(out+'/app.js','utf8');
  await writeFile(out+'/app.js',script.replaceAll('.webp','.svg'));
  await mkdir(out+'/img',{recursive:true});
  const illustrations = {
    jacket:`<path fill="#93543c" d="M86 116 149 91 180 117 211 91 274 116 315 308 271 321 239 188 244 347H116L121 188 89 321 45 308Z"/>
      <path fill="#743e30" d="M149 91h62l-31 26zM86 116l35 72-6 28-20-60zM274 116l-35 72 6 28 20-60zM116 330h128v17H116z"/>
      <path fill="#b97b57" d="M149 91l-12 52 43-26 43 26-12-52-31 26zM131 226l34 10-4 12-34-10zM229 226l-34 10 4 12 34-10z"/>
      <path d="M180 117V346M45 294l47 13M315 294l-47 13"/><path d="M185 123V344" stroke="#e0b478" stroke-dasharray="3 3"/>`,
    shoes:`<g transform="rotate(-14 180 225)"><path fill="#faf3d8" d="M48 255 53 184Q88 173 117 197L166 162Q192 214 278 232Q328 243 311 280H68Q48 280 48 255Z"/>
      <path fill="#34584b" d="M52 190Q88 165 117 197L166 162 179 183 120 218Q100 198 52 206ZM112 251l63-65 12 12-48 53zM154 251l40-48 13 10-28 38z"/>
      <path fill="#bd9561" d="M48 251h266l-3 29H68q-20 0-20-29Z"/><path d="M59 264h242" stroke-dasharray="5 5"/></g>`,
    jeans:`<path fill="#436880" d="M100 56H260L288 384H209L180 187 151 384H72Z"/>
      <path fill="#305064" d="M100 56H260V78H100ZM73 366h79v18H72zM208 366h79v18h-78z"/>
      <path stroke="#dfa877" d="M174 78v93q23 0 23-28V78M96 124q42 0 44-46M264 124q-42 0-44-46M109 81 84 364M251 81l25 283" stroke-dasharray="4 3"/>
      <circle cx="184" cy="66" r="5" fill="#dfa877"/>`
  };
  for (const [id,shape] of Object.entries(illustrations)){
    const paper={jacket:'#efe1cc',shoes:'#b9cbbf',jeans:'#e0c5b1'}[id];
    await writeFile(out+'/img/'+id+'.svg',`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 450"><rect width="360" height="450" fill="${paper}"/><g stroke="#302d28" stroke-linejoin="round" stroke-width="2.5" fill="none">${shape}</g></svg>`);
  }
}
await cp('drizzle','dist/.openai/drizzle',{recursive:true});
const fonts = [
 ['@fontsource-variable/dm-sans', 'dm-sans-latin-wght-normal'],
 ['@fontsource/instrument-serif', 'instrument-serif-latin-400-normal'],
 ['@fontsource/instrument-serif', 'instrument-serif-latin-400-italic']
];
for (const [pkg,font] of fonts) {
 await cp('node_modules/'+pkg+'/files/'+font+'.woff2', out+'/'+font+'.woff2');
 await cp('node_modules/'+pkg+'/LICENSE',out+'/'+pkg.split('/')[1]+'-license.txt');
}
await cp('node_modules/lucide-static/LICENSE',out+'/lucide-license.txt');
const icons = 'plus x menu search camera images image-plus cloud-check cloud-off archive arrow-up-right check chevron-down check-check copy pen-line lock-keyhole trash-2 scan-text tag store shopping-bag eye circle-help chart-no-axes-column sliders-horizontal upload file-text list layout-grid ellipsis download star undo-2 rotate-ccw maximize-2 badge-check package-open scan-line layers-3 shirt bookmark dot info thermometer badge-euro circle-check clipboard-paste refresh-cw save image pencil arrow-left move-right chevron-left chevron-right loader-circle calendar-days banknote wallet package boxes trending-up clock-3 receipt-text chart-pie circle-alert shopping-cart folder-open circle-user'.split(' ');
icons.push('sun','moon');
const symbols = await Promise.all(icons.map(async name => {
  const svg = await readFile('node_modules/lucide-static/icons/'+name+'.svg','utf8');
  return '<symbol id="'+name+'" viewBox="0 0 24 24">'+svg.split(/<svg[^>]*>/)[1].split('</svg>')[0]+'</symbol>';
}));
await writeFile(out+'/icons.svg', '<svg xmlns="http://www.w3.org/2000/svg">'+symbols.join('')+'</svg>');
await build({entryPoints:['server/worker.js'], platform:'browser',format:'esm',target:'es2022',bundle:true,outfile:'dist/server/index.js'});
import {vision} from './model.mjs';
await vision(out);
