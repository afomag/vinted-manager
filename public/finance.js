export const stages=['Comprado','Em stock','Anunciado','Reservado','Vendido','Enviado','Concluído'];
export const stage=f=>stages.includes(f.stage)?f.stage:'Em stock';
export const sold=f=>stages.indexOf(stage(f))>=4;
export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Lisbon'}).format(new Date());
export function cents(value){
  const text=String(value??'').trim().replace(',','.');
  if(!/^\d{1,9}(\.\d{1,2})?$/.test(text))return null;
  return Math.round(Number(text)*100);
}
export function net(f){
  const cost=cents(f.cost),price=cents(sold(f)?f.sale:f.price);
  return price===null||cost===null?null:price-cost-(cents(f.fees)||0);
}
export function dates(end,count=6){
  const [year,month]=end.split('-').map(Number);
  return Array.from({length:count},(_,i)=>new Date(Date.UTC(year,month-count+i,1)).toISOString().slice(0,7));
}
export function report(items,month){
  const stock=items.filter(i=>!sold(i.fields));
  const sales=items.filter(({fields:f})=>sold(f)&&f.soldOn?.slice(0,7)===month&&cents(f.sale)!==null);
  const sum=(rows,key)=>rows.reduce((v,i)=>v+(cents(i.fields[key])||0),0);
  const missing=(rows,key)=>rows.filter(i=>cents(i.fields[key])===null).length;
  const revenue=sum(sales,'sale'),fees=sum(sales,'fees'),cost=sum(sales,'cost');
  const profit=missing(sales,'cost')?null:revenue-cost-fees;
  const durations=sales.filter(i=>i.fields.boughtOn&&i.fields.boughtOn<=i.fields.soldOn).map(({fields:f})=>
    (Date.parse(f.soldOn)-Date.parse(f.boughtOn))/86400000).filter(Number.isFinite);
  const brands=new Map();
  for(const {fields:f} of sales){
    const brand=f.brand?.trim()||'Sem marca',key=brand.toLocaleLowerCase('pt-PT');
    const row=brands.get(key)||{brand,count:0,profit:0};
    row.count++;
    row.profit=net(f)===null||row.profit===null?null:row.profit+net(f);
    brands.set(key,row);
  }
  return {stock,sales,revenue,cost,fees,profit,days:durations.length?Math.round(durations.reduce((a,b)=>a+b,0)/durations.length):null,
    brands:[...brands.values()].sort((a,b)=>(b.profit??-Infinity)-(a.profit??-Infinity)),
    missingCosts:missing(sales,'cost'),capital:sum(stock,'cost'),asking:sum(stock,'price'),
    missingCapital:missing(stock,'cost'),missingPrice:missing(stock,'price')};
}
export function alerts(items,month){
  const stock=items.filter(i=>!sold(i.fields));
  const old=stock.filter(({fields:f})=>{
    if(!f.boughtOn)return false;
    const days=(Date.parse(today())-Date.parse(f.boughtOn))/86400000;
    return Number.isFinite(days)&&days>=30;
  });
  const unpriced=stock.filter(({fields:f})=>stage(f)==='Anunciado'&&cents(f.price)===null);
  const missing=items.filter(({fields:f})=>sold(f)&&f.soldOn?.slice(0,7)===month&&cents(f.sale)!==null&&cents(f.cost)===null);
  return {old,unpriced,missing};
}
function csvCell(value){
  const text=String(value??'');
  return /[",\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text;
}
export function salesCsv(items){
  const rows=[['data','peca','marca','custo','venda','despesas','lucro']];
  for(const {fields:f} of items){
    if(!sold(f)||cents(f.sale)===null)continue;
    const profit=net(f);
    rows.push([f.soldOn||'',f.name||'',f.brand||'',f.cost??'',f.sale??'',f.fees??'',profit===null?'':(profit/100).toFixed(2)]);
  }
  return rows.map(row=>row.map(csvCell).join(',')).join('\n')+'\n';
}
export function logChanges(item,when=new Date().toISOString()){
  const f=item.fields;
  const snapshot={price:cents(f.price),stage:stage(f),sale:sold(f)?cents(f.sale):null};
  const last=item.history?.at(-1);
  if(last&&Object.keys(snapshot).every(k=>last[k]===snapshot[k]))return;
  item.history=[...(item.history||[]),{...snapshot,when}].slice(-250);
}
