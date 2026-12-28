import { $, $$, button, escape as esc, euro, icon, iconButton } from './ui.js';
import { rows, filterInventory } from './business.js';
import { dates, overview, stage, stages, today } from './finance.js';

const fullMonth=new Intl.DateTimeFormat('pt-PT',{month:'long',year:'numeric',timeZone:'UTC'});
const shortMonth=new Intl.DateTimeFormat('pt-PT',{month:'short',timeZone:'UTC'});
const percentage=new Intl.NumberFormat('pt-PT',{style:'percent',maximumFractionDigits:1});
const axisNumber=new Intl.NumberFormat('pt-PT',{notation:'compact',maximumSignificantDigits:3});
const monthName=(key,short=false)=>(short?shortMonth:fullMonth).format(new Date(`${key}-01T12:00Z`)).replace('.','');
const money=value=>value===null?'Por apurar':euro(value/100);
const count=(n,noun)=>`${n} ${noun}${n===1?'':'s'}`;
let period=today().slice(0,7);

function monthPicker(items){
  const months=new Set([...dates(today().slice(0,7),24),period]);
  for(const {fields} of items){
    const key=fields.soldOn?.slice(0,7);
    if(/^\d{4}-(0[1-9]|1[0-2])$/.test(key))months.add(key);
  }
  const ordered=[...months].sort().reverse(),index=ordered.indexOf(period);
  return `<div class="db-period" role="group" aria-label="Período do relatório">
    ${iconButton('olderMonth','Mês anterior','chevron-left')}
    <div class="db-month">${icon('calendar-days')}
    <select id="period" name="period" aria-label="Mês do relatório" autocomplete="off">
      ${ordered.map(m=>`<option value="${m}" ${m===period?'selected':''}>${monthName(m).replace(/^./,c=>c.toUpperCase())}</option>`).join('')}
    </select></div>
    <button type="button" class="iconBtn" data-act="newerMonth" aria-label="Mês seguinte" title="Mês seguinte" ${index===0?'disabled':''}>${icon('chevron-right')}</button>
  </div>`;
}

function statement({current:r,history,change}){
  const previous=history.at(-2).month;
  const line=(name,value,delta)=>`<tr>
    <th scope="row">${name}</th><td>${money(value)}</td>
    <td>${delta===null?'—':(delta>0?'+':'')+money(delta)}</td></tr>`;
  const delta=change.profit;
  const comparison=delta===null?'':delta===0?'Igual a '+monthName(previous):
    `${delta>0?'+':''}${money(delta)} face a ${monthName(previous,true)}.`;
  return `<section class="db-statement">
    <div class="db-heading"><h2>Lucro líquido</h2><span>${count(r.sales.length,'venda')}</span></div>
    <div class="db-profit-line" aria-live="polite" aria-atomic="true">
      <strong class="${r.profit<0?'db-loss':''}">${money(r.profit)}</strong>
      ${comparison?`<span class="${delta<0?'db-loss':''}">${comparison}</span>`:''}
    </div>
    <table aria-label="Resultados de ${monthName(period)} e diferença face a ${monthName(previous)}">
      <thead><tr><th scope="col">Movimentos</th><th scope="col">Total</th>
      <th scope="col" title="Diferença face a ${monthName(previous)}">Variação</th></tr></thead>
      <tbody>${line('Faturação',r.revenue,change.revenue)}
      ${line('Custo de compra',r.missingCosts?null:r.cost,change.cost)}
      ${line('Despesas',r.fees,change.fees)}</tbody>
    </table>
    ${r.missingCosts?`<p>${count(r.missingCosts,'venda')} sem custo de compra.</p>`:''}
    ${history.at(-2).missingCosts?'<p>Faltam custos no mês anterior. Não é possível comparar o lucro.</p>':''}
    ${r.sales.length?`<div class="db-ratios">
      ${r.profit!==null&&r.revenue?`<span>Margem <b>${percentage.format(r.profit/r.revenue)}</b></span>`:''}
      <span>Tempo médio até vender <b>${r.days===null?'—':count(r.days,'dia')}</b></span></div>`:
    '<p>Sem vendas neste mês.</p>'}
  </section>`;
}

function chartKey(point){
  return `<time datetime="${point.month}">${monthName(point.month,true)}.</time>
    <span>Faturação <b>${money(point.revenue)}</b></span>
    <span>Lucro <b>${money(point.profit)}</b></span>`;
}

function chart(history){
  const hasSales=history.some(p=>p.count);
  const top=Math.max(...history.map(p=>p.revenue));
  const bottom=Math.min(0,...history.map(p=>p.profit??0));
  const scale=100/(top-bottom||1);
  const bar=(value,series)=>value===null?'':`<i class="db-${series}" aria-hidden="true"
    style="height:${Math.abs(value)*scale}%;bottom:${(Math.min(0,value)-bottom)*scale}%"></i>`;
  const ticks=bottom<0?[top,0,bottom]:[top,Math.round(top/2),0];
  const scaleLabels=ticks.filter((n,i)=>i===1||Math.abs(n-ticks[1])*scale>14);
  return `<section class="db-chart"><h2>Últimos seis meses</h2>
    ${hasSales?'':`<p>Sem vendas de ${monthName(history[0].month)} a ${monthName(period)}.</p>`}
    <div class="db-plot${hasSales?'':' db-no-sales'}" style="--zero:${-bottom*scale}%">
    ${hasSales?scaleLabels.map(n=>`<span aria-hidden="true" class="db-axis" style="bottom:${(n-bottom)*scale}%">${axisNumber.format(n/100)} €</span>`).join(''):''}
    ${history.map(p=>{
      const label=`${monthName(p.month)}: ${count(p.count,'venda')}, faturação ${money(p.revenue)}, lucro ${money(p.profit)}`;
      return `<button type="button" data-period="${p.month}" aria-pressed="${p.month===period}" aria-label="${label}">
        ${bar(p.revenue,'revenue')}${bar(p.profit,'profit')}<span>${monthName(p.month,true)}</span>
      </button>`;
    }).join('')}</div>
    ${hasSales?`<div class="db-key" aria-hidden="true">${chartKey(history.at(-1))}</div>`:''}
  </section>`;
}

function feature(label,item,value,ctx){
  return `<button type="button" class="db-feature" data-manage="${esc(item.id)}">
    ${item.cover?`<img alt="" loading="lazy" width="40" height="48" src="${esc(ctx.photoUrl(item,item.cover))}">`:icon('shirt')}
    <span><small>${label}</small><strong>${esc(item.fields.name||'Peça sem nome')}</strong></span>
    <b>${value}</b>${icon('chevron-right')}</button>`;
}

function byBrand(brands){
  return `<details class="db-brands"><summary>Lucro por marca ${icon('chevron-down')}</summary>
    ${brands.map(({brand,count:n,profit})=>`<div><span>${esc(brand)}</span>
      <small>${count(n,'venda')}</small><b${profit<0?' class="db-loss"':''}>${money(profit)}</b></div>`).join('')}</details>`;
}

function stock({current:r,oldest},ctx){
  const total=r.stock.length;
  const amount=(name,value,missing,field)=>`<div><dt>${name}</dt>
    <dd>${missing===total?'—':money(value)}</dd>
    ${missing?`<small>${count(missing,'peça')} sem ${field}</small>`:''}</div>`;
  const stageButton=s=>{
    const n=r.stock.filter(i=>stage(i.fields)===s).length;
    return `<button type="button" data-stage="${s}" ${n?'':'disabled'}>${s}<b>${n}</b>${icon('chevron-right')}</button>`;
  };
  return `<section class="db-stock">
    <div class="db-heading"><h2>Stock atual</h2><span>${count(total,'peça')}</span>
      <button type="button" class="db-more" data-all-stock ${total?'':'disabled'}>Ver stock${icon('chevron-right')}</button></div>
    ${total?`<div class="db-stock-body">
      <dl>${amount('Capital investido',r.capital,r.missingCapital,'custo')}
          ${amount('Valor anunciado',r.asking,r.missingPrice,'preço')}</dl>
      <div class="db-stages">${stages.slice(0,4).map(stageButton).join('')}</div>
      ${oldest?feature('Há mais tempo em stock',oldest.item,count(oldest.days,'dia'),ctx):
        '<p>Regista a data de compra em “Gerir” para saberes há quanto tempo tens cada peça.</p>'}
    </div>`:'<p>As novas peças aparecem aqui até serem vendidas.</p>'}
  </section>`;
}

function emptyDashboard(){
  return `<div class="acervo-dashboard"><section class="db-empty">
    <div><h1>O teu inventário está vazio</h1>
      <p>Começa com uma fotografia no Estúdio ou importa uma cópia do teu inventário.</p>
      <div class="db-buttons"><a class="btn dark" href="#inicio">${icon('camera')}Abrir Estúdio</a>${button('import','Importar cópia','upload','ghost')}</div>
    </div>
    <dl><div><dt>${icon('wallet')} Custo de compra</dt><dd>O que pagaste pela peça. Se foi oferecida, indica ${money(0)}.</dd></div>
    <div><dt>${icon('receipt-text')} Despesas adicionais</dt><dd>Inclui a embalagem e outros gastos da venda.</dd></div></dl>
  </section></div>`;
}

export function dashboard(items,ctx){
  const {root}=ctx;
  if(!items.length){
    root.innerHTML=emptyDashboard();
    return;
  }
  const data=overview(items,period);
  const {current:r,history,bestMargin,alerts}=data;
  const tasks=[
    ['missing',`Vendas sem custo de compra em ${monthName(period)}`,'receipt-text'],
    ['unpriced','Anúncios sem preço','tag'],
    ['old','Em stock há pelo menos 30 dias','clock-3']
  ].filter(([key])=>alerts[key].length);
  const recent=r.sales.length?r.sales:items;
  const title=r.sales.length?'Vendas do mês':'Peças recentes';
  root.innerHTML=`<div class="acervo-dashboard">
    <div class="db-heading db-title"><h1>Painel</h1>${monthPicker(items)}</div>
    <div class="db-book">
      ${statement(data)}${chart(history)}
      ${r.sales.length?`<div class="db-details">${byBrand(r.brands)}
        ${bestMargin?feature('Maior margem apurada',bestMargin.item,percentage.format(bestMargin.margin),ctx):''}</div>`:''}
    </div>
    <div class="db-work">
      ${stock(data,ctx)}
      <section class="db-tasks"><h2>A rever</h2>
        ${tasks.length?tasks.map(([key,label,symbol])=>`<button type="button" data-alert="${key}">
          ${icon(symbol)}<span>${label}</span><b>${alerts[key].length}</b>${icon('chevron-right')}</button>`).join(''):
          '<p>Sem alertas de preço, custo ou antiguidade.</p>'}
      </section>
    </div>
    <div class="db-heading db-table-title"><h2>${title}</h2>
      <button type="button" class="db-more" data-all-recent>${r.sales.length?'Ver todas as vendas':'Ver inventário'}${icon('chevron-right')}</button></div>
    ${rows(recent.slice(0,5),ctx)}
  </div>`;

  const redraw=(month,focus)=>{
    period=month;
    dashboard(items,ctx);
    const control=$(focus,root);
    (control&&!control.disabled?control:$('#period',root)).focus({preventScroll:true});
  };
  $('#period',root).onchange=e=>redraw(e.target.value,'#period');
  const [older]=dates(period,2);
  const next=new Date(`${period}-01T12:00Z`);
  next.setUTCMonth(next.getUTCMonth()+1);
  $('[data-act=olderMonth]',root).onclick=()=>redraw(older,'[data-act=olderMonth]');
  $('[data-act=newerMonth]',root).onclick=()=>redraw(next.toISOString().slice(0,7),'[data-act=newerMonth]');
  const key=$('.db-key',root);
  for(const [i,b] of $$('[data-period]',root).entries()){
    b.onclick=()=>redraw(b.dataset.period,'[data-period][aria-pressed="true"]');
    if(key){
      b.onmouseenter=b.onfocus=()=>{key.innerHTML=chartKey(history[i]);};
      b.onmouseleave=b.onblur=()=>{key.innerHTML=chartKey(history.at(-1));};
    }
  }
  for(const b of $$('[data-stage]',root))b.onclick=()=>filterInventory({stage:b.dataset.stage});
  for(const [key,label] of tasks){
    $(`[data-alert="${key}"]`,root).onclick=()=>filterInventory({ids:alerts[key].map(i=>i.id),label});
  }
  $('[data-all-stock]',root).onclick=()=>filterInventory({ids:r.stock.map(i=>i.id),label:'Stock atual'});
  $('[data-all-recent]',root).onclick=()=>filterInventory(r.sales.length?
    {ids:r.sales.map(i=>i.id),label:`Vendas de ${monthName(period)}`}:{});
}
