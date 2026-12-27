import { cents, logChanges, net, sold, stage } from './finance.js';

export const priceOf=f=>cents(sold(f)?f.sale:f.price);
const normal=value=>String(value??'').trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');

export function choices(items,key){
  const unique=new Map();
  for(const {fields} of items){
    const value=fields[key]?.trim();
    if(value&&!unique.has(normal(value)))unique.set(normal(value),value);
  }
  return [...unique.values()].sort((a,b)=>a.localeCompare(b,'pt-PT',{numeric:true}));
}

export const priceBands=[
  ['low','Até 20 €',n=>n!==null&&n<=2000],
  ['mid','Mais de 20 € até 50 €',n=>n>2000&&n<=5000],
  ['high','Mais de 50 €',n=>n>5000],
  ['missing','Sem preço',n=>n===null]
];

export function matchingItems(items,filters,statusOf,privacy=false){
  const {ids,stage:phase,status,price,order}=filters;
  const query=normal(filters.query);
  const band=priceBands.find(([id])=>id===price)?.[2];
  const facets=['brand','size','condition'].filter(k=>filters[k]);
  const match=items.filter(item=>{
    const f=item.fields;
    if(ids&&!ids.has(item.id)||phase&&stage(f)!==phase||status&&statusOf(item)!==status)return false;
    if(band&&!band(priceOf(f)))return false;
    if(facets.some(k=>normal(f[k])!==normal(filters[k])))return false;
    if(!query)return true;
    const words=[f.name,f.model,f.category,f.brand,f.color,f.size,f.sku];
    if(!privacy)words.push(f.location,f.supplier);
    return normal(words.join(' ')).includes(query);
  });
  if(order==='age')match.sort((a,b)=>(a.fields.boughtOn||'9999').localeCompare(b.fields.boughtOn||'9999'));
  if(order==='price'||order==='profit'&&!privacy){
    const rank=order==='price'?priceOf:net;
    match.sort((a,b)=>(rank(b.fields)??-Infinity)-(rank(a.fields)??-Infinity));
  }
  return match;
}

export const selectable=item=>!item.error&&!sold(item.fields)&&Number.isSafeInteger(item.revision)&&item.revision>0;

// A revisão é a da seleção, não a de uma eventual gravação entretanto concluída.
export function batchChange(item,revision,key,value){
  if(!selectable(item)||item.revision!==revision)throw Error('A ficha mudou. Revê a peça antes de repetir.');
  if(!['location','supplier'].includes(key)||!value.trim())throw Error('Indica uma localização ou um fornecedor.');
  if(item.fields[key]===value.trim())return null;
  return {...item,fields:{...item.fields,[key]:value.trim()}};
}

export function managedItem(item,values,removed,when){
  const fields={...item.fields,...values};
  if(!sold(fields)){fields.soldOn='';fields.sale='';}
  const updated={...item,fields,receipts:(item.receipts||[]).filter(id=>!removed.has(id))};
  if(!updated.history?.length){
    const initial={fields:item.fields};
    logChanges(initial,item.updated||when);
    updated.history=initial.history;
  }
  if(cents(item.fields.price)!==cents(fields.price))updated.reviewed=false;
  logChanges(updated,when);
  delete updated.error;
  return updated;
}
