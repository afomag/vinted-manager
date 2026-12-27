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
    jacket:'<path d="M92 121 150 98 180 119 210 98 268 121 308 293 266 305 235 198 239 328H121L125 198 94 305 52 293Z"/><path d="M180 119V328M150 98l-8 43 38-22 38 22-8-43M136 254l22-12M224 254l-22-12"/>',
    shoes:'<path d="M65 252 57 184 Q92 154 126 197L173 162Q194 214 275 234Q321 250 302 284H83Q68 284 65 252ZM65 252H305M180 197l22-13M195 212l24-12M211 223l22-11"/>',
    jeans:'<path d="M110 82H250L278 351H211L180 183 149 351H82ZM109 107H251M174 103v61q20 0 20-28v-29M110 145q29 0 34-38M251 145q-29 0-34-38"/>'
  };
  for (const [id,shape] of Object.entries(illustrations)){
    await writeFile(out+'/img/'+id+'.svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 450"><rect width="360" height="450" fill="#e1dfd7"/><g stroke="#554d42" stroke-linejoin="round" stroke-width="4" fill="none">'+shape+'</g></svg>');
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
const symbols = await Promise.all(icons.map(async name => {
  const svg = await readFile('node_modules/lucide-static/icons/'+name+'.svg','utf8');
  return '<symbol id="'+name+'" viewBox="0 0 24 24">'+svg.split(/<svg[^>]*>/)[1].split('</svg>')[0]+'</symbol>';
}));
await writeFile(out+'/icons.svg', '<svg xmlns="http://www.w3.org/2000/svg">'+symbols.join('')+'</svg>');
await build({entryPoints:['server/worker.js'], platform:'browser',format:'esm',target:'es2022',bundle:true,outfile:'dist/server/index.js'});
import {vision} from './model.mjs';
await vision(out);
