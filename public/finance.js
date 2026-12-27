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
// ISO dates represent calendar days, independent of Lisbon's daylight saving time.
function validDate(date){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
  const time=Date.parse(date);
  return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===date;
}
function ageDays(start,end){
  if(!validDate(start)||!validDate(end)||start>end)return null;
  return (Date.parse(end)-Date.parse(start))/86400000;
}
const sum=(rows,key)=>rows.reduce((v,i)=>v+(cents(i.fields[key])||0),0);
const missing=(rows,key)=>rows.filter(i=>cents(i.fields[key])===null).length;
function salesIn(items,month){
  return items.filter(({fields:f})=>sold(f)&&f.soldOn?.slice(0,7)===month&&validDate(f.soldOn)&&cents(f.sale)!==null);
}
function totals(sales){
  const revenue=sum(sales,'sale'),fees=sum(sales,'fees'),cost=sum(sales,'cost');
  const missingCosts=missing(sales,'cost');
  return {revenue,cost,fees,missingCosts,profit:missingCosts?null:revenue-cost-fees};
}
export function report(items,month){
  const stock=items.filter(i=>!sold(i.fields));
  const sales=salesIn(items,month);
  const durations=sales.map(({fields:f})=>ageDays(f.boughtOn,f.soldOn)).filter(n=>n!==null);
  const brands=new Map();
  for(const {fields:f} of sales){
    const brand=f.brand?.trim()||'Sem marca',key=brand.toLocaleLowerCase('pt-PT');
    const row=brands.get(key)||{brand,count:0,profit:0};
    row.count++;
    row.profit=net(f)===null||row.profit===null?null:row.profit+net(f);
    brands.set(key,row);
  }
  return {stock,sales,...totals(sales),days:durations.length?Math.round(durations.reduce((a,b)=>a+b,0)/durations.length):null,
    brands:[...brands.values()].sort((a,b)=>(b.profit??-Infinity)-(a.profit??-Infinity)),
    capital:sum(stock,'cost'),asking:sum(stock,'price'),
    missingCapital:missing(stock,'cost'),missingPrice:missing(stock,'price')};
}
function notices(stock,sales,asOf){
  const old=stock.filter(({fields:f})=>ageDays(f.boughtOn,asOf)>=30);
  const unpriced=stock.filter(({fields:f})=>stage(f)==='Anunciado'&&cents(f.price)===null);
  const missing=sales.filter(({fields:f})=>cents(f.cost)===null);
  return {old,unpriced,missing};
}
export function alerts(items,month,asOf=today()){
  return notices(items.filter(i=>!sold(i.fields)),salesIn(items,month),asOf);
}
export function overview(items,month,asOf=today()){
  const current=report(items,month);
  const history=dates(month).map(key=>{
    const sales=key===month?current.sales:salesIn(items,key);
    return {month:key,count:sales.length,...totals(sales)};
  });
  const previous=history.at(-2);
  const change={
    revenue:current.revenue-previous.revenue,
    cost:current.missingCosts||previous.missingCosts?null:current.cost-previous.cost,
    fees:current.fees-previous.fees,
    profit:current.profit===null||previous.profit===null?null:current.profit-previous.profit
  };
  let bestMargin=null,oldest=null;
  for(const item of current.sales){
    const profit=net(item.fields),sale=cents(item.fields.sale);
    if(profit===null||!sale)continue;
    const margin=profit/sale;
    if(!bestMargin||margin>bestMargin.margin)bestMargin={item,margin};
  }
  for(const item of current.stock){
    const days=ageDays(item.fields.boughtOn,asOf);
    if(days!==null&&(!oldest||days>oldest.days))oldest={item,days};
  }
  return {current,history,change,bestMargin,oldest,alerts:notices(current.stock,current.sales,asOf)};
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
