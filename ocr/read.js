import Tesseract from './tesseract.esm.min.js';

const asset = name => new URL(name, import.meta.url).href;

// Only propose a brand when the name is visible, or the label names it explicitly.
const brands = [
  'Polo Ralph Lauren', 'Ralph Lauren', 'The North Face', 'Tommy Hilfiger',
  'Calvin Klein', 'New Balance', 'Carhartt WIP', 'Carhartt', 'Hugo Boss', 'Lacoste',
  'Adidas', 'Nike', 'Jordan', 'Converse', 'Puma', "Levi's", 'Wrangler', 'Diesel',
  'Patagonia', 'Columbia', 'Arc’teryx', 'Champion', 'Reebok', 'Asics', 'Vans',
  'Timberland', 'Dickies', 'Guess', 'Massimo Dutti', 'Uniqlo', 'Zara', 'Mango',
  'H&M', 'Bershka', 'Pull&Bear', 'Stradivarius', 'Fjällräven', 'Stone Island',
  'Louis Vuitton', 'Gucci', 'Prada', 'Dior', 'Chanel', 'Burberry', 'Balenciaga'
];
const fibers = [
  ['algodão', /\b(?:algodao|cotton|coton|algodon|cotone|baumwolle)\b/i],
  ['poliéster', /\b(?:poliester|polyester|poliestere)\b/i],
  ['elastano', /\b(?:elastano|elastan|elasthan|elastane|spandex|lycra|elastam)\b/i],
  ['linho', /\b(?:linho|linen|lin|lino|leinen)\b/i],
  ['lã', /\b(?:wool|wolle|lana|laine)\b/i],
  ['seda', /\b(?:seda|silk|soie|seta|seide)\b/i],
  ['viscose', /\bviscos[ae]\b/i],
  ['poliamida', /\b(?:poliamida|polyamid[ae]?|nylon)\b/i],
  ['acrílico', /\b(?:acrilico|acrylic|acrylique)\b/i],
  ['caxemira', /\b(?:caxemira|cashmere|cachemire)\b/i]
];

const plain = text => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’']/g, '').toLowerCase();

function labelFields(text) {
  const logo = ' ' + plain(text).replace(/[^a-z0-9&]+/g, ' ') + ' ';
  const brand = brands.find(name => logo.includes(' ' + plain(name) + ' '))
    || text.match(/^(?:marca|brand)\s*[:–-]?\s*([^\n]{2,45})$/im)?.[1]?.trim() || '';
  const taggedSize = /\b(?:size|tamanho|tam\.?|taille|talla|eu|eur)\s*[:=/-]?\s*((?:[2-5]|X{1,3})?[SL]|M|\d{2,3}(?:[.,]5)?)\b(?!\s*%)/i;
  const standaloneSize = /^\s*((?:[2-5]|X{1,3})?[SL]|M)\s*$/im;
  const waist = /\bW\s*\d{2}\s*L\s*\d{2}\b/i;
  const size = (text.match(waist)?.[0] || text.match(taggedSize)?.[1]
    || text.match(standaloneSize)?.[1] || '').toUpperCase();
  const normalized = plain(text);
  const materials = fibers.filter(([, word]) => word.test(normalized)).map(([name]) => name);
  if (/\blã\b/iu.test(text) && !materials.includes('lã')) materials.push('lã');
  const material = materials.join(', ');
  return { text, brand, size, material: material.charAt(0).toUpperCase() + material.slice(1) };
}

async function preparePhoto(blob,fast) {
  if (!(blob instanceof Blob) || !blob.size) throw new Error('Escolhe uma fotografia ou captura válida.');
  const photo = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    const scale = fast ? Math.min(1.35,1750/Math.max(photo.width,photo.height)) : Math.min(2, 2800 / Math.max(photo.width, photo.height),
      Math.sqrt(4600000 / (photo.width * photo.height)), Math.max(1, 1500 / photo.width));
    canvas.width = Math.max(1, Math.round(photo.width * scale));
    canvas.height = Math.max(1, Math.round(photo.height * scale));
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(photo, 0, 0, canvas.width, canvas.height);
    if(fast){
      // Reduce patterned backgrounds before running sparse text recognition.
      const image=context.getImageData(0,0,canvas.width,canvas.height);
      const data=image.data;
      // Mask low-contrast textures, keeping shapes on bright label stock.
      for(let i=0;i<data.length;i+=4){
        const light=data[i]*.25+data[i+1]*.6+data[i+2]*.15;
        data[i]=data[i+1]=data[i+2]=light>180?Math.min(255,(light-180)*7+150):Math.max(0,(light-150)*5);
      }
      context.putImageData(image,0,0);
    }
    return canvas;
  } finally {
    photo.close();
  }
}

async function recognize(blob, report,fast) {
  report(0);
  const photo = await preparePhoto(blob,fast);
  report(0.06);
  let worker;
  let timeout;
  try {
    let fail;
    const failure = new Promise((_, reject) => {
      fail = reject;
      timeout = setTimeout(() => reject(new Error('A leitura demorou demasiado. Recorta a imagem e tenta de novo.')), fast?14000:90000);
    });
    const creation = Tesseract.createWorker(fast?'eng':'por+eng', Tesseract.OEM.LSTM_ONLY, {
      corePath: asset('tesseract-core-lstm.wasm.js'),
      workerPath: asset('worker.min.js'),
      langPath: asset('.'),
      workerBlobURL: false,
      cacheMethod: 'none',
      gzip: false,
      logger({ status, progress }) {
        if (status === 'recognizing text') report(0.25 + 0.74 * progress);
      },
      errorHandler(error) { fail(new Error(String(error))); }
    });
    worker = await Promise.race([creation, failure]);
    report(0.25);
    const { data } = await Promise.race([
      worker.recognize(photo, { tessedit_pageseg_mode: Tesseract.PSM.SPARSE_TEXT }),
      failure
    ]);
    report(1);
    return labelFields(data.text.trim());
  } finally {
    clearTimeout(timeout);
    photo.width = 0;
    await worker?.terminate();
  }
}

// Avoid overlapping memory-heavy WebAssembly workers on mobile devices.
let queue = Promise.resolve();
export async function readPhoto(blob, onProgress = () => {},fast=false) {
  const job = queue.then(() => recognize(blob, onProgress,fast));
  queue = job.catch(() => {});
  return job;
}
