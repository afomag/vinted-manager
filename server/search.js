import { parseListings, market, flagged } from '../public/engine.js';
export async function publicPrices(q, key) {
  if (!key || typeof q !== 'string' || q.length<3 || q.length>130 || flagged({name:q})) return [];
  const url = new URL('https://api.search.brave.com/res/v1/web/search');
  url.searchParams.set('q','site:www.vinted.pt/items/ '+q.replace(/[^\p{L}\p{N}\s’'-]/gu,' '));
  url.searchParams.set('country','PT');
  url.searchParams.set('count','20');
  const res=await fetch(url,{headers:{Accept:'application/json','X-Subscription-Token':key},signal:AbortSignal.timeout(10000)});
  if(!res.ok) throw new Error('Pesquisa indisponível.');
  const result=await res.json();
  const found=[];
  for(const entry of result.web?.results||[]) {
    if(!/^https:\/\/www\.vinted\.pt\/items\/\d+/.test(entry.url)) continue;
    const text=entry.description.replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&euro;/g,'€');
    const offer=parseListings(text)[0];
    if(offer) found.push({title:entry.title.replace(/<[^>]+>/g,'').split('|')[0].trim(),price:offer.price,url:entry.url});
  }
  return market({name:q},found).items;
}
