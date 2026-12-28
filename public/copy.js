import { api } from './ui.js';
import { draft, flagged } from './engine.js';

const listingKeys = ['name', 'brand', 'model', 'category', 'size', 'color', 'material', 'condition', 'details'];

export function listingFields(fields = {}) {
  return Object.fromEntries(listingKeys.map(key => [key, String(fields[key] ?? '').trim()]));
}

export async function writeListing(fields, ai) {
  const fallback = draft(fields);
  if (!ai?.ready || flagged(fields) || !fallback.title) return { ...fallback, source: 'modelo' };
  try {
    const result = await api('/api/ai/draft', 'POST', listingFields(fields));
    const title = String(result.title || '').trim();
    const description = String(result.description || '').trim();
    if (!title || !description || flagged({ title, description })) return { ...fallback, source: 'modelo' };
    return { title: title.slice(0, 100), description: description.slice(0, 2000), source: result.source || 'ia local' };
  } catch {
    return { ...fallback, source: 'modelo' };
  }
}
