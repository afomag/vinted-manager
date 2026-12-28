import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';

const HOST = 'http://127.0.0.1:11434';
const preferred = [
  /deepseek/i, /qwen2\.5/i, /qwen/i, /llama3/i, /gemma/i, /mistral/i, /phi/i
];

export function listingPrompt(fields = {}) {
  const facts = {
    peca: String(fields.name || '').trim(),
    marca: String(fields.brand || '').trim(),
    referencia: String(fields.model || '').trim(),
    categoria: String(fields.category || '').trim(),
    tamanho: String(fields.size || '').trim(),
    cor: String(fields.color || '').trim(),
    material: String(fields.material || '').trim(),
    estado: String(fields.condition || '').trim(),
    detalhes: String(fields.details || '').trim()
  };
  return [
    'És um assistente de um vendedor na Vinted. Escreve em português de Portugal.',
    'Usa apenas os factos abaixo. Se um campo estiver vazio, omite-o. Não inventes marca, tamanho, estado, medidas, material, referência, defeitos, autenticidade, preço nem disponibilidade.',
    'Não escondas defeitos. Não uses emojis. Não menciones custos, lucro, localização, loja física nem envio.',
    'O título deve ser claro e pesquisável, até 80 caracteres.',
    'A descrição deve ser atrativa, curta e honesta, em 2 a 4 frases. Inclui os defeitos indicados.',
    'Responde só com JSON válido neste formato: {"title":"...","description":"..."}',
    JSON.stringify(facts)
  ].join('\n');
}

const materials = ['couro', 'pele', 'algodão', 'algodao', 'lã', 'poliéster', 'poliester', 'seda', 'linho', 'camurça', 'camurca', 'ganga', 'bombazine', 'nylon', 'viscose'];

export function grounded(listing, fields = {}) {
  const text = `${listing?.title || ''} ${listing?.description || ''}`.toLocaleLowerCase('pt-PT');
  const allowed = Object.values(fields).map(value => String(value || '')).join(' ').toLocaleLowerCase('pt-PT');
  if (!listing?.title || !listing?.description) return false;
  if (fields.name && !text.includes(String(fields.name).toLocaleLowerCase('pt-PT').split(' ')[0])) return false;
  if (fields.brand && !text.includes(String(fields.brand).toLocaleLowerCase('pt-PT'))) return false;
  if (!fields.model && /\b\d{5,}\b/.test(text)) return false;
  if (/loja f[ií]sica|dispon[ií]vel em|envio gr[aá]tis| portes /.test(text) && !/loja|envio|portes/.test(allowed)) return false;
  for (const material of materials) {
    if (text.includes(material) && !allowed.includes(material)) return false;
  }
  if (fields.details) {
    const token = String(fields.details).toLocaleLowerCase('pt-PT').split(/\s+/).find(word => word.length > 4);
    if (token && !text.includes(token)) return false;
  }
  return true;
}

export function parseListing(text) {
  const raw = String(text || '').trim();
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const data = JSON.parse(match[0]);
    const title = String(data.title || '').replace(/\s+/g, ' ').trim();
    const description = String(data.description || '').trim();
    if (!title || !description) return null;
    return { title: title.slice(0, 100), description: description.slice(0, 2000) };
  } catch {
    return null;
  }
}

function findBin() {
  const candidates = [
    process.env.OLLAMA_BIN,
    homedir() + '/.local/ollama/bin/ollama',
    homedir() + '/ollama/bin/ollama',
    '/usr/local/bin/ollama',
    '/usr/bin/ollama'
  ].filter(Boolean);
  return candidates.find(path => existsSync(path)) || '';
}

function pickModel(models) {
  const names = models.map(item => item.name || item.model).filter(Boolean);
  const forced = process.env.ACERVO_AI_MODEL;
  if (forced && names.includes(forced)) return forced;
  for (const pattern of preferred) {
    const match = names.find(name => pattern.test(name));
    if (match) return match;
  }
  return names[0] || '';
}

export function createLocalAi() {
  let starting = null;

  async function tags() {
    const response = await fetch(HOST + '/api/tags', { signal: AbortSignal.timeout(900) });
    if (!response.ok) throw new Error('Ollama indisponível.');
    return response.json();
  }

  async function ensure() {
    try { return await tags(); } catch {}
    const bin = findBin();
    if (!bin) return null;
    if (!starting) {
      starting = new Promise(resolve => {
        const child = spawn(bin, ['serve'], {
          detached: true,
          stdio: 'ignore',
          env: { ...process.env, OLLAMA_HOST: '127.0.0.1:11434' }
        });
        child.unref();
        const begin = Date.now();
        const tick = async () => {
          try { resolve(await tags()); }
          catch {
            if (Date.now() - begin > 12000) resolve(null);
            else setTimeout(tick, 300);
          }
        };
        tick();
      }).finally(() => { starting = null; });
    }
    return starting;
  }

  async function status() {
    const data = await ensure();
    const models = data?.models || [];
    const model = pickModel(models);
    return {
      ready: Boolean(model),
      engine: model ? 'ollama' : findBin() ? 'ollama' : '',
      model,
      models: models.map(item => item.name).filter(Boolean)
    };
  }

  async function draft(fields) {
    const info = await status();
    if (!info.ready) {
      const error = new Error(info.engine
        ? 'A IA local ainda não tem um modelo descarregado.'
        : 'A IA local ainda não está instalada neste computador.');
      error.status = 503;
      throw error;
    }
    const ask = async temperature => {
      const response = await fetch(HOST + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: info.model,
          stream: false,
          format: 'json',
          options: { temperature, num_predict: 420 },
          messages: [
            { role: 'system', content: 'Responde apenas com JSON. Não acrescentes factos em falta.' },
            { role: 'user', content: listingPrompt(fields) }
          ]
        }),
        signal: AbortSignal.timeout(90000)
      });
      if (!response.ok) {
        const error = new Error('A IA local não conseguiu escrever o anúncio.');
        error.status = 503;
        throw error;
      }
      const payload = await response.json();
      return parseListing(payload?.message?.content || payload?.response || '');
    };
    let listing = await ask(0.3);
    if (!listing || !grounded(listing, fields)) listing = await ask(0.1);
    if (!listing || !grounded(listing, fields)) {
      const error = new Error('A IA local acrescentou dados que não estão na ficha.');
      error.status = 502;
      throw error;
    }
    return { ...listing, source: info.model };
  }

  return { status, draft };
}
