import { publicPrices } from './search.js';
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const MAX_ITEM_BYTES = 128 * 1024;
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff'
};

function json(data, status = 200) {
  return Response.json(data, { status, headers: privateHeaders });
}

function error(message, status) {
  return json({ error: message }, status);
}

function conflict() {
  return error('A peça foi alterada noutro dispositivo. Atualiza os dados e volta a tentar.', 409);
}

async function readBytes(request, limit) {
  if (Number(request.headers.get('Content-Length')) > limit) return null;
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function photoPrefix(owner, id) {
  return 'items/' + encodeURIComponent(owner) + '/' + id + '/';
}

async function missingPhoto(bucket, prefix, ids) {
  const missing = new Set(ids);
  if (!missing.size) return false;
  let cursor;
  do {
    const page = await bucket.list({ prefix, cursor });
    for (const object of page.objects) missing.delete(object.key.slice(prefix.length));
    if (!missing.size) return false;
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return true;
}

async function pruneRemoved(bucket, prefix, previous, keep) {
  if (!previous) return;
  const retained = new Set(keep);
  const drop = [...(previous.photos || []), ...(previous.receipts || [])]
    .filter(id => UUID.test(id) && !retained.has(id))
    .map(id => prefix + id);
  if (drop.length) await bucket.delete(drop);
}

async function putItem(request, env, owner, id, type, createOnly) {
  if (type !== 'application/json') return error('Envia a peça em JSON.', 415);
  const bytes = await readBytes(request, MAX_ITEM_BYTES);
  if (!bytes) return error('Os dados da peça excedem 128 KiB.', 413);
  let item;
  try {
    item = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return error('JSON inválido.', 400);
  }
  if (item?.id !== id || !Array.isArray(item.photos) ||
      !item.photos.every(photo => typeof photo === 'string' && UUID.test(photo)) ||
      new Set(item.photos).size !== item.photos.length ||
      !Number.isSafeInteger(item.revision) || item.revision < 0 ||
      item.revision >= Number.MAX_SAFE_INTEGER) {
    return error('Identificador, fotografias ou revisão inválidos.', 400);
  }
  if (createOnly && item.revision !== 0) return conflict();
  item.cover ??= item.photos[0] ?? null;
  if (item.cover !== null && !item.photos.includes(item.cover)) {
    return error('A capa tem de pertencer à peça.', 400);
  }
  const receipts = item.receipts == null ? [] : item.receipts;
  if (!Array.isArray(receipts) ||
      !receipts.every(photo => typeof photo === 'string' && UUID.test(photo)) ||
      new Set(receipts).size !== receipts.length ||
      receipts.some(photo => item.photos.includes(photo))) {
    return error('Comprovativos inválidos.', 400);
  }
  item.receipts = receipts;
  if (await missingPhoto(env.BUCKET, photoPrefix(owner, id), [...item.photos, ...receipts])) {
    return error('Faltam fotografias. Conclui o envio antes de guardar a peça.', 422);
  }

  const previous = item.revision;
  let stored = null;
  if (previous !== 0) {
    const row = await env.DB.prepare('SELECT data FROM items WHERE owner = ? AND id = ? AND data IS NOT NULL')
      .bind(owner, id).first();
    if (row?.data) stored = JSON.parse(row.data);
  }
  item.revision++;
  item.updated = new Date().toISOString();
  const data = JSON.stringify(item);
  const statement = previous === 0
    ? env.DB.prepare('INSERT INTO items (owner, id, revision, updated, data) VALUES (?, ?, 1, ?, ?) ON CONFLICT (owner, id) DO NOTHING')
      .bind(owner, id, item.updated, data)
    : env.DB.prepare('UPDATE items SET data = ?, revision = ?, updated = ? WHERE owner = ? AND id = ? AND revision = ? AND data IS NOT NULL')
      .bind(data, item.revision, item.updated, owner, id, previous);
  const saved = await statement.run();
  if (saved.meta.changes !== 1) return conflict();
  await pruneRemoved(env.BUCKET, photoPrefix(owner, id), stored, [...item.photos, ...receipts]);
  return json(item);
}

async function deleteItem(env, owner, id, revision) {
  if (!Number.isSafeInteger(revision) || revision <= 0) return error('Revisão inválida.', 400);
  // A null payload prevents stale saves from restoring a deleted item while R2 is being cleared.
  const removed = await env.DB.prepare(
    'UPDATE items SET data = NULL, updated = ? WHERE owner = ? AND id = ? AND revision = ? AND data IS NOT NULL'
  ).bind(new Date().toISOString(), owner, id, revision).run();
  if (removed.meta.changes !== 1) {
    const item = await env.DB.prepare('SELECT revision, data IS NULL AS deleted FROM items WHERE owner = ? AND id = ?')
      .bind(owner, id).first();
    if (!item) return error('Peça não encontrada.', 404);
    if (!item.deleted || item.revision !== revision) return conflict();
    // A previous attempt may have completed the D1 update but failed to delete all photos.
  }
  const prefix = photoPrefix(owner, id);
  let more;
  do {
    const page = await env.BUCKET.list({ prefix });
    if (page.objects.length) await env.BUCKET.delete(page.objects.map(object => object.key));
    more = page.truncated;
  } while (more);
  return json({ deleted: true });
}

function imageType(bytes) {
  if (bytes.length < 12) return null;
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n)) return 'image/png';
  const header = String.fromCharCode(...bytes.subarray(0, 12));
  if (header.startsWith('RIFF') && header.endsWith('WEBP')) return 'image/webp';
  return null;
}

async function photoRequest(request, env, owner, id, photo, type) {
  const key = photoPrefix(owner, id) + photo;
  const isDeleted = async () => env.DB.prepare('SELECT 1 FROM items WHERE owner = ? AND id = ? AND data IS NULL')
    .bind(owner, id).first();
  if (await isDeleted()) return error('Peça eliminada.', 404);
  if (request.method === 'GET') {
    const stored = await env.BUCKET.get(key);
    if (!stored) return error('Fotografia não encontrada.', 404);
    return new Response(stored.body, {
      headers: { ...privateHeaders, 'Content-Type': stored.httpMetadata.contentType }
    });
  }

  const bytes = await readBytes(request, MAX_PHOTO_BYTES);
  if (!bytes) return error('A fotografia excede 8 MiB.', 413);
  if (!type || imageType(bytes) !== type) return error('Envia uma imagem JPEG, PNG ou WebP válida.', 415);
  // A photo ID identifies immutable bytes, including when a client retries an upload.
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hash = btoa(String.fromCharCode(...digest));
  const stored = await env.BUCKET.put(key, bytes, {
    onlyIf: { etagDoesNotMatch: '*' },
    httpMetadata: { contentType: type },
    customMetadata: { hash }
  });
  if (!stored && (await env.BUCKET.head(key))?.customMetadata?.hash !== hash) {
    return error('Já existe outra fotografia com este identificador.', 409);
  }
  if (await isDeleted()) {
    await env.BUCKET.delete(key);
    return error('Peça eliminada durante o envio.', 409);
  }
  return json({ id: photo });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
    const owner = request.headers.get('oai-authenticated-user-id')?.trim();
    // A private delivery can be created once. Its service key never grants
    // access to a signed-in user's records or existing pictures.
    const delivery = env.ACERVO_DROP_ID;
    const valid = UUID.test(delivery) && Boolean(env.ACERVO_DROP_OWNER);
    const recipient = valid && owner && request.headers.get('oai-authenticated-user-email')
      ?.toLowerCase() === env.ACERVO_DROP_OWNER.trim().toLowerCase();
    const inbox = 'delivery:' + delivery;
    const incoming = !owner && valid && request.method === 'PUT' &&
      env.ACERVO_DROP_SECRET && request.headers.get('X-Acervo-Delivery') === env.ACERVO_DROP_SECRET &&
      path.split('/')[3] === delivery && /^\/api\/(items|photos)\//.test(path);
    if (!owner && !incoming) return error('Inicia sessão para aceder ao inventário.', 401);
    const method = request.method;
    if (method !== 'GET' && request.headers.get('Origin') !== url.origin) {
      return error('Origem não autorizada.', 403);
    }
    const type = request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
    try {
      if (path === '/api/config' && method === 'GET') return json({web: Boolean(env.BRAVE_SEARCH_API_KEY)});
      if (path === '/api/market' && method === 'POST' && type === 'application/json') {
        const {q} = await request.json();
        return json(await publicPrices(q, env.BRAVE_SEARCH_API_KEY));
      }
      if (path === '/api/items' && method === 'GET') {
        const { results } = await env.DB.prepare(
          'SELECT data FROM items WHERE (owner = ? OR (owner = ? AND id = ?)) AND data IS NOT NULL ORDER BY updated DESC, id'
        ).bind(owner, recipient ? inbox : owner, delivery || '').all();
        return json(results.map(row => JSON.parse(row.data)));
      }
      const [, , resource, id, photo, tail] = path.split('/');
      if (!id || !UUID.test(id) || tail !== undefined) return error('Endereço inválido.', 404);
      const scope = incoming || (recipient && id === delivery) ? inbox : owner;
      if (incoming && await env.DB.prepare('SELECT 1 FROM items WHERE owner = ? AND id = ?').bind(scope, id).first()) return conflict();
      if (resource === 'items' && !photo) {
        if (method === 'PUT') return await putItem(request, env, scope, id, type, Boolean(incoming));
        if (method === 'DELETE') return await deleteItem(env, scope, id, Number(url.searchParams.get('revision')));
      }
      if (resource === 'photos' && photo && UUID.test(photo) && ['GET', 'PUT'].includes(method)) {
        return await photoRequest(request, env, scope, id, photo, type);
      }
      return error('Operação indisponível.', 405);
    } catch {
      return error('Não foi possível aceder ao inventário. Tenta novamente.', 503);
    }
  }
};
