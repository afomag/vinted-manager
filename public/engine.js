// Work entirely with the seller's fields and pasted asking prices.
function clean(value) {
  return String(value ?? '').replace(/\s+/gu, ' ').trim();
}

function normalized(value) {
  return clean(value).normalize('NFD').replace(/\p{M}/gu, '')
    .toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

function contains(text, phrase) {
  return Boolean(phrase) && (' ' + normalized(text) + ' ').includes(' ' + normalized(phrase) + ' ');
}

function headline(fields, includeColour) {
  const values = [fields.name, fields.brand, fields.size];
  if (includeColour) values.push(fields.color);
  const parts = [];
  for (const raw of values) {
    const value = clean(raw);
    if (value && !contains(parts.join(' '), value)) parts.push(value);
  }
  return parts;
}

// A text warning only. A positive or negative match does not establish authenticity.
export function flagged(fields = {}) {
  const text = normalized([fields.name, fields.brand, fields.condition, fields.details,
    fields.title, fields.description].map(clean).join(' '));
  const explicit = /\b(replicas?|contrafac(?:ao|oes)|contrafeit[oa]s?|falsificad[oa]s?|falsificac(?:ao|oes)|counterfeits?|knockoffs?|fake|nao (?:e |sao )?(?:original|originais|autentic[ao]s?)|(?:copia|imitacao) (?:da marca|de marca))\b/;
  const doubtful = /\b(?:autenticidade|originalidade) (?:incerta|duvidosa|desconhecida|por confirmar|nao (?:garantida|confirmada|verificada))\b|\bnao (?:sei|tenho (?:a )?certeza|posso (?:garantir|confirmar)|garanto|consigo confirmar) (?:(?:se|que) (?:e|seja|sao) (?:mesmo )?(?:original|originais|autentic[ao]s?)|(?:a )?(?:autenticidade|originalidade))\b/;
  const assertion = text.replace(/\bnao (?:e|sao) (?:uma? )?(?:replicas?|fake|contrafacao|falsificad[oa]s?)\b/g, '');
  return explicit.test(assertion) || doubtful.test(assertion);
}

const reviewItems = [
  ['As fotografias mostram o artigo real à venda.', 'Confirma que as fotos são da peça real.'],
  ['O estado e os defeitos estão descritos.', 'Descreve o estado, as medidas e os defeitos na ficha.'],
  ['O preço anunciado está definido.', 'Indica o preço antes de publicar.'],
  ['A autenticidade da peça foi confirmada.', 'Confirma a autenticidade antes de preparar o anúncio.']
];

export function reviewList(previous = []) {
  const prior = Array.isArray(previous) ? previous : [];
  return reviewItems.map(([text, hint]) => ({
    text, hint, done: Boolean(prior.find(item => item?.text === text)?.done)
  }));
}

export function reviewPending(item) {
  if (item?.example || !item?.draft) return false;
  const checks = Array.isArray(item.checks) ? item.checks : [];
  return !checks.length || checks.some(check => !check.done);
}

export function movePhoto(photos, id, offset) {
  const list = Array.isArray(photos) ? photos.slice() : [];
  const from = list.indexOf(id);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= list.length) return list;
  list.splice(from, 1);
  list.splice(to, 0, id);
  return list;
}

export function moveVisiblePhoto(photos, id, offset, hidden) {
  const list = Array.isArray(photos) ? photos : [];
  const visible = list.filter(photo => photo !== hidden);
  const next = movePhoto(visible, id, offset);
  if (next.join() === visible.join()) return list.slice();
  let index = 0;
  return list.map(photo => photo === hidden ? photo : next[index++]);
}

export function draft(fields = {}) {
  const name = clean(fields.name);
  const brand = clean(fields.brand);
  const model = clean(fields.model);
  const article = [name, contains(name, brand) ? '' : brand].filter(Boolean).join(' ');
  const titleParts = headline(fields, true);
  if (model && !contains(article, model)) titleParts.splice(1, 0, model);
  const title = titleParts.join(' · ');
  const state = clean(fields.condition);
  const condition = {Bom:'Bom estado', 'Muito bom':'Muito bom estado', Satisfatório:'Estado satisfatório'}[state] || state;
  const size = clean(fields.size);
  const colour = clean(fields.color);
  const material = clean(fields.material);
  const details = String(fields.details ?? '').trim();
  const lines = [
    [article, size && 'tamanho ' + size].filter(Boolean).join(', '),
    [condition, colour && 'Cor: ' + colour, material && 'Material: ' + material,
      model && !contains(article, model) && 'Referência: ' + model].filter(Boolean).join('\n'),
    details
  ].filter(Boolean);
  if (lines.length && (condition || details || colour || material)) {
    lines.push('Fotos reais da peça. Se precisares de mais pormenores, envia mensagem.');
  }
  return { title, description: lines.join('\n\n') };
}

export function searchUrl(fields = {}) {
  const url = new URL('https://www.vinted.pt/catalog');
  const terms = headline(fields, false).join(' ');
  if (terms) url.searchParams.set('search_text', terms);
  return url.href;
}

function money(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : 0;
  let amount = clean(value).replace(/(?:€|EUR)/gi, '').trim();
  if (/^\d{1,3}(?:[. ]\d{3})+(?:,\d{1,2})?$/.test(amount)) amount = amount.replace(/[. ]/g, '');
  if (!/^\d+(?:[,.]\d{1,2})?$/.test(amount)) return 0;
  return money(Number(amount.replace(',', '.')));
}

export function listingUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !/^(?:www\.)?vinted\.(?:pt|es|fr|it|de|nl|be|lu|co\.uk|com)$/.test(url.hostname)
      || !/^\/items\/\d+(?:-|\/|$)/.test(url.pathname)) return '';
    return url.origin + url.pathname;
  } catch {
    return '';
  }
}

const priceToken = /(?:\d{1,3}(?:[. ]\d{3})+|\d+)(?:[,.]\d{1,2})?\s*(?:€|EUR\b)|€\s*\d+(?:[,.]\d{1,2})?/gi;
const fees = /\b(?:protecao (?:do |de )?comprador|taxa (?:da )?vinted|com protecao|buyer protection|protection acheteurs?|proteccion al comprador|incl(?:ui|uido|uida)? (?:a )?taxa)\b/;
const shipping = /\b(?:portes de envio|envio desde|envio a partir de|a partir de|shipping from|delivery from|envio por|portes desde)\b/;
const skip = /^(?:favoritos|artigos semelhantes|comprar agora|propor outro preco|enviar mensagem|anuncio|vendido|reservado|retirado|ver mais|image|imagem|anuncio patrocinado|promovido|portes|envio|portes de envio|preco|price|tamanho|estado|marca|cor|material)$/;
const urlPattern = /https?:\/\/[^\s<>()\[\]]+/gi;

// The cart total is often printed on a separate line above “incl. taxa Vinted”.
export function parseListings(text) {
  const lines = String(text ?? '').split(/\r?\n/).map(clean).filter(Boolean);
  const data = lines.map((line) => {
    const link = (line.match(urlPattern) || []).map(listingUrl).find(Boolean) || '';
    const raw = line.replace(urlPattern, '').replace(/^[\s#|•]+|[\s|•]+$/g, '').trim();
    return { raw, normalized: normalized(raw), link };
  });
  const pricesOnly = data.every(({ raw }) => !raw || /^(?:(?:€|EUR)\s*)?[\d,. ]+(?:\s*(?:€|EUR))?$/i.test(raw));
  const result = [];
  let pending = [];
  let link = '';
  for (let index = 0; index < data.length; index++) {
    const { raw, normalized: label, link: source } = data[index];
    if (source && !raw && !pending.length && result.length && !result.at(-1).url
      && (index === data.length - 1 || data[index + 1].link)) {
      result.at(-1).url = source;
      continue;
    }
    if (source) link = source;
    if (!raw) continue;
    if (shipping.test(label) || skip.test(label) || /^\+\s*\d+$/.test(raw)) {
      pending = [];
      continue;
    }
    const tokens = [...raw.matchAll(priceToken)];
    // Explicit, line-separated manual prices are allowed, including bare integers.
    const nextIsNumber = /^\d{1,5}(?:[,.]\d{1,2})?$/.test(data[index + 1]?.raw || '');
    const manual = !tokens.length && (pricesOnly || /[,.]/.test(raw) || (nextIsNumber && !pending.length))
      && /^\d{1,5}(?:[,.]\d{1,2})?$/.test(raw);
    if (!manual && /^\d+$/.test(raw)) continue; // Favourites and numeric sizes in product cards.
    const feeLine = fees.test(label);
    if (!tokens.length && !manual) {
      if (!feeLine && !/^(?:image|imagem)\s/.test(label)) {
        pending.push(raw);
        if (pending.length > 2) pending.shift();
      }
      continue;
    }
    const next = data[index + 1];
    const hasFeeCaption = next && fees.test(next.normalized) && !/[0-9]/.test(next.raw);
    if ((feeLine || hasFeeCaption) && tokens.length < 2) {
      pending = [];
      continue;
    }
    const first = tokens[0];
    const before = first ? raw.slice(0, first.index).trim() : '';
    if (/-$/.test(before) && !before.slice(0, -1).trim()) continue;
    const price = money(first?.[0] ?? raw);
    if (!(price > 0)) continue;
    const name = before.replace(/[\s:·|–—-]+$/g, '');
    const title = name || pending.join(' · ');
    result.push({ title, price, url: link });
    pending = [];
    link = '';
  }
  return result;
}

function similarity(fields, text) {
  let score = 0;
  if (contains(text, fields.brand)) score += 4;
  if (contains(text, fields.size)) score += 2;
  for (const field of ['condition', 'color', 'material']) {
    if (contains(text, fields[field])) score++;
  }
  const terms = new Set(normalized(fields.name).split(' ').filter(term => term.length > 2));
  for (const term of terms) if (contains(text, term)) score += 2;
  return score;
}

export function market(fields = {}, comparables = []) {
  const seen = new Set();
  const items = [];
  for (const item of comparables ?? []) {
    if (!item) continue;
    const price = money(item.price);
    const title = clean(item.title);
    if (!price || flagged({ title })) continue;
    const url = listingUrl(item.url);
    const key = url.match(/\/items\/(\d+)/)?.[1];
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    items.push({ title, price, url });
  }
  items.sort((a, b) => similarity(fields, b.title) - similarity(fields, a.title));
  const stats = rows => {
    const prices = rows.map(item => Math.round(item.price * 100)).sort((a, b) => a - b);
    const count = prices.length;
    if (!count) return { median: null, low: null, high: null, count };
    const middle = Math.floor(count / 2);
    return {
      median: Math.round((prices[middle] + prices[Math.floor((count - 1) / 2)]) / 2) / 100,
      low: prices[0] / 100, high: prices[count - 1] / 100, count
    };
  };
  const all = stats(items);
  const similar = items.filter(item => similarity(fields, item.title) >= 4);
  const close = stats(similar);
  // Quartis observados, sem inferir vendas nem prometer prazos.
  const sample = similar.length >= 3 ? similar : items;
  const sorted = sample.map(row => Math.round(row.price*100)).sort((a,b) => a-b);
  const quartile = fraction => {
    const index = (sorted.length - 1) * fraction;
    const lower = Math.floor(index);
    const difference = sorted[Math.ceil(index)] - sorted[lower];
    return Math.round(sorted[lower] + difference * (index-lower)) / 100;
  };
  const strategies = sorted.length >= 3 && sorted[0] !== sorted.at(-1) ? {
    count: sorted.length, similar: sample === similar,
    quick: quartile(.25), normal: quartile(.5), high: quartile(.75)
  } : null;
  return { ...all, items, strategies, closeMedian: close.median, closeLow: close.low, closeHigh: close.high, closeCount: close.count };
}

// Only reuse comparisons from an explicit, closely matching earlier search.
export function previousSets(query,pieces,currentId) {
  const tokens=text=>new Set(normalized(text).split(' ').filter(t=>t.length>=2 && !['da','de','do','em','um'].includes(t)));
  const target=tokens(query);
  if(!target.size || flagged({name:query}))return [];
  const matches=[];
  for(const item of pieces){
    if(item.id===currentId || !item.comparables?.length || item.fields.eligibility==='private' ||
      flagged({...item.fields,...item.draft}))continue;
    const known=tokens([item.fields.name,item.fields.brand,item.fields.size,item.query].filter(Boolean).join(' '));
    const common=[...target].filter(t=>known.has(t)).length;
    if(!common||common<Math.min(2,target.size)||common/target.size<0.6)continue;
    matches.push({item,score:common/target.size+common/known.size});
  }
  return matches.sort((a,b)=>b.score-a.score).slice(0,3).map(match=>match.item);
}
