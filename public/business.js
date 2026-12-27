import { $, $$, icon, button, escape as esc, euro, field, select, dialog, toast, api } from './ui.js';
import { stages,stage,sold,cents,net,today,dates,report,logChanges,alerts } from './finance.js';
import { listingUrl } from './engine.js';
import { photoFile } from './photos.js';
const money=n=>n==null?'—':euro(n/100);
const date=d=>d?d.slice(0,10).split('-').reverse().join('/'):'—';
const monthName=(d,short=false)=>new Intl.DateTimeFormat('pt-PT',short?{month:'short',timeZone:'UTC'}:{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(d+'-01T12:00Z')).replace('.','');
const colours=['#94795c','#34564a','#c45630','#cba55a','#628d8c','#79769e','#465341'];
const title=i=>esc(i.fields.name||'Peça sem nome');
const qty=n=>n+(n===1?' peça':' peças');
const plural=(n,s)=>n+' '+s+(n===1?'':'s');
let period=today().slice(0,7);
let query='',filter='',order='recent',mode='rows',status='';
function rows(items,ctx){
  return '<div class="ledger"><div class="columns"><span>Artigo</span><span>Estado</span><span>Compra</span><span>Preço / venda</span><span>Lucro¹</span><span></span></div>'+items.map(i=>{
    const f=i.fields;
    const sub=[f.brand,f.size,f.location,listingUrl(f.listingUrl)?'Anúncio publicado':''].filter(Boolean).join(' · ')||ctx.statusOf(i);
    const value=net(f);
    return `<div class="record">
    <button class="item identity" data-piece="${i.id}">${i.cover?'<img alt="" src="'+ctx.photoUrl(i,i.cover)+'">':'<span class="noPhoto">'+icon('package')+'</span>'}
    <span><strong>${title(i)}</strong><small>${esc(sub)}</small></span></button>
    <div><span class="phase" style="--phase:${colours[stages.indexOf(stage(f))]}">${stage(f)}</span></div>
    <span class="paid">${money(cents(f.cost))}</span><strong class="ask">${money(cents(sold(f)?f.sale:f.price))}</strong>
    <span class="gain ${value<0?'minus':''}">${money(value)}</span>
    <button class="manage" data-manage="${i.id}">${icon('sliders-horizontal')}Gerir</button></div>`;
  }).join('')+'<p class="footnote">¹ Lucro estimado até à venda. Depois da venda, usa o valor final e as despesas registadas.</p></div>';
}
const nothing=()=>'<div class="empty panel">'+icon('package-open','large')+'<h3>Começa com a primeira peça</h3>'+button('manual','Nova peça','plus','dark')+'</div>';
function chart(items){
  const months=dates(period);
  const values=months.map(m=>report(items,m));
  const top=Math.max(100,...values.flatMap(r=>[r.revenue,r.profit||0]));
  const bottom=Math.min(0,...values.map(r=>r.profit||0));
  const ratio=100/(top-bottom);
  const bar=(value,cls)=>value===null?'':`<i class="${cls}" style="height:${Math.abs(value)*ratio}%;bottom:${(Math.min(0,value)-bottom)*ratio}%"></i>`;
  return `<section class="book chart"><div class="spread"><h3>Evolução mensal</h3><div class="keys"><span>Faturação</span><span>Lucro</span></div></div>
    <div class="plot" style="--axis:${-bottom*ratio}%">
    ${[top,(top+bottom)/2,bottom].map((n,i)=>'<div class="gridline" style="top:'+i*50+'%"><span>'+Number((n/100).toFixed(2)).toLocaleString('pt-PT')+' €</span></div>').join('')}
    <div class="baseline"></div>
    ${months.map((m,i)=>{
      const r=values[i],desc=monthName(m)+' · Faturação '+money(r.revenue)+' · Lucro '+money(r.profit);
      return `<button data-period="${m}" title="${desc}" aria-label="${desc}">${bar(r.revenue,'turn')}${bar(r.profit,'earn')}<span>${monthName(m,true)}</span></button>`;
    }).join('')}
    ${values.some(r=>r.sales.length)?'':'<span class="blank">Sem vendas nestes seis meses</span>'}</div></section>`;
}
function ring(items){
  let start=0;
  const lines=stages.slice(0,4).map((s,i)=>{
    const count=items.filter(a=>stage(a.fields)===s).length;
    const before=start;
    start+=100*count/(items.length||1);
    return {s,count,arc:colours[i]+' '+before+'% '+start+'%'};
  });
  return `<section class="book stock"><div class="spread"><h3>Stock atual</h3><a href="#inventario">Ver inventário</a></div>
    <div class="ringBox"><div class="ring" style="background:${items.length?'conic-gradient('+lines.map(l=>l.arc).join(',')+')':'#e9e9e1'}"><div><strong>${items.length}</strong><small>${items.length===1?'peça':'peças'}</small></div></div>
    <div>${lines.map(({s,count},i)=>`<button data-stage="${s}" style="--phase:${colours[i]}"><span class="phase">${s}</span><b>${count}</b></button>`).join('')}</div></div></section>`;
}
export function dashboard(items,ctx){
  const r=report(items,period);
  const notice=alerts(items,period);
  const alertBlock=(title,rows)=>rows.length?'<section class="book breakdown"><span>'+title+' <b>'+qty(rows.length)+'</b></span></section><div class="tiles" style="margin:12px 0 20px">'+rows.slice(0,4).map(ctx.card).join('')+'</div>':'';
  const end=today().slice(0,7);
  const months=[...new Set([...dates(end,24),...items.map(i=>i.fields.soldOn?.slice(0,7)).filter(m=>/^\d{4}-\d{2}$/.test(m)),period])].sort().reverse();
  const metric=(name,value,note,symbol)=>`<section class="book metric"><div>${icon(symbol)}${name}</div><strong>${money(value)}</strong><small>${note}</small></section>`;
  ctx.root.innerHTML=`<div class="office">
    <div class="spread officeTitle"><h1>Visão <em>geral</em></h1>
    <div class="month">${icon('calendar-days')}<select id="period" aria-label="Mês do relatório">${months.map(m=>'<option value="'+m+'" '+(m===period?'selected':'')+'>'+monthName(m).replace(/^./,c=>c.toUpperCase())+'</option>').join('')}</select></div></div>
    <div class="metrics">
    ${metric('Lucro líquido',r.profit,r.missingCosts?qty(r.missingCosts)+' sem custo de compra':r.revenue?'Margem de '+(r.profit/r.revenue*100).toLocaleString('pt-PT',{maximumFractionDigits:1})+'%':'Sem vendas no mês','trending-up')}
    ${metric('Faturação',r.revenue,plural(r.sales.length,'venda')+' no mês','banknote')}
    ${metric('Capital em stock',r.missingCapital===r.stock.length&&r.stock.length?null:r.capital,r.missingCapital?qty(r.missingCapital)+' sem custo':qty(r.stock.length)+' por vender','wallet')}
    ${metric('Valor do stock',r.missingPrice===r.stock.length&&r.stock.length?null:r.asking,r.missingPrice?qty(r.missingPrice)+' sem preço':'A preços de anúncio','tag')}
    </div><div class="visuals">${chart(items)}${ring(r.stock)}</div>
    <div class="book breakdown"><span>Custo das peças vendidas <b>${money(r.missingCosts?null:r.cost)}</b></span><span>Despesas de venda <b>${money(r.fees)}</b></span><span>Tempo médio até vender <b>${r.days===null?'—':plural(r.days,'dia')}</b></span></div>
    ${r.brands.length?'<details class="book brands"><summary>Lucro por marca</summary>'+r.brands.map(b=>'<div class="spread"><span>'+esc(b.brand)+' · '+plural(b.count,'venda')+'</span><b>'+money(b.profit)+'</b></div>').join('')+'</details>':''}
    ${alertBlock('Stock há 30 dias ou mais',notice.old)}${alertBlock('Anunciadas sem preço',notice.unpriced)}${alertBlock('Vendas do mês sem custo',notice.missing)}
    <div class="spread tableTitle"><h2>${r.sales.length?'Vendas do mês':'Peças recentes'}</h2><a href="#inventario">Ver todas</a></div>
    ${items.length?rows(r.sales.length?r.sales:items.slice(0,5),ctx):nothing()}
    </div>`;
  const redraw=m=>{period=m;dashboard(items,ctx);};
  $('#period').onchange=e=>redraw(e.target.value);
  for(const b of $$('[data-period]'))b.onclick=()=>redraw(b.dataset.period);
  for(const b of $$('[data-stage]'))b.onclick=()=>{filter=b.dataset.stage;status=query='';location.hash='#inventario';};
}
const normal=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
export function inventoryView(items,ctx){
  const options=(values,current)=>values.map(([id,text])=>'<option value="'+id+'" '+(id===current?'selected':'')+'>'+text+'</option>').join('');
  ctx.root.innerHTML=`<div class="office"><div class="spread officeTitle"><h1>Inventário</h1>
    <div class="actions">${button('import','Importar cópia','upload','ghost')}${button('exportSales','Exportar vendas','download','ghost')}${button('export','Exportar inventário','download')}</div></div>
    <div class="controls"><div class="search">${icon('search')}<input id="find" placeholder="Peça, fornecedor, localização…" aria-label="Procurar peças" value="${esc(query)}"></div>
    <select id="filter" aria-label="Estado do artigo">${options([['','Todos os estados'],...stages.map(s=>[s,s])],filter)}</select>
    <select id="listingFilter" aria-label="Estado do anúncio">${options([['','Todos os anúncios'],...['Em preparação','Rascunho','Revista','Só inventário'].map(s=>[s,s])],status)}</select>
    <select id="sort" aria-label="Ordenar por">${options([['recent','Recentes'],['price','Maior preço'],['profit','Maior lucro'],['age','Compra mais antiga']],order)}</select>
    <div class="switcher"><button aria-label="Lista" data-mode="rows">${icon('list')}</button><button aria-label="Grelha" data-mode="tiles">${icon('layout-grid')}</button></div></div>
    <div id="results"></div></div>`;
  const draw=()=>{
    const match=items.filter(i=>{
      const f=i.fields;
      return (!filter||stage(f)===filter)&&(!status||ctx.statusOf(i)===status)&&normal([f.name,f.model,f.category,f.brand,f.color,f.size,f.location,f.supplier,f.sku].join(' ')).includes(normal(query.trim()));
    });
    const rank=f=>order==='price'?cents(sold(f)?f.sale:f.price):net(f);
    if(order==='age')match.sort((a,b)=>(a.fields.boughtOn||'9999').localeCompare(b.fields.boughtOn||'9999'));
    else if(order!=='recent')match.sort((a,b)=>(rank(b.fields)??-Infinity)-(rank(a.fields)??-Infinity));
    for(const b of $$('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    $('#results').innerHTML='<div class="spread tally">'+qty(match.length)+(filter||query||status?button('clearFacets','Limpar filtros','','link'):'')+'</div>'+
      (match.length?(mode==='rows'?rows(match,ctx):'<div class="tiles">'+match.map(i=>'<div>'+ctx.card(i)+'<div class="spread tileLine"><small>'+stage(i.fields)+'</small><button data-manage="'+i.id+'">Gerir</button></div></div>').join('')+'</div>'):
      items.length?'<div class="empty panel"><h3>Sem resultados</h3></div>':nothing());
    const clear=$('[data-act=clearFacets]');
    if(clear)clear.onclick=()=>{query=status=filter='';inventoryView(items,ctx);};
  };
  $('#find').oninput=e=>{query=e.target.value;draw();};
  $('#filter').onchange=e=>{filter=e.target.value;draw();};
  $('#listingFilter').onchange=e=>{status=e.target.value;draw();};
  $('#sort').onchange=e=>{order=e.target.value;draw();};
  for(const b of $$('[data-mode]'))b.onclick=()=>{mode=b.dataset.mode;draw();};
  draw();
}
export function manage(item,ctx){
  const f=item.fields;
  const price=(key,label,attrs='')=>field(key,label+' (€)',f[key],'0,00','number','step="0.01" min="'+(['sale','price'].includes(key)?'0.01':'0')+'" max="9999999" '+attrs);
  const receipts=item.receipts||[];
  const d=dialog('Gerir peça',`<form id="manageForm"><p class="manageName">${title(item)}</p>
    <div class="fields">
    ${select('stage','Estado da venda',stage(f),stages.map(s=>[s,s]))}${field('boughtOn','Data de compra',f.boughtOn,'','date','max="'+today()+'"')}
    ${price('cost','Custo de compra')}${price('fees','Despesas adicionais')}
    ${price('price','Preço anunciado')}${price('minimum','Preço mínimo')}
    <div class="fields full" id="saleFields">${price('sale','Valor final','required')}${field('soldOn','Data de venda',f.soldOn||today(),'','date','required max="'+today()+'"')}</div>
    </div><div id="resultNet" class="note"></div>
    <div class="fields">${field('supplier','Fornecedor',f.supplier,'Nome ou loja')}${field('location','Localização',f.location,'Ex. Caixa 2')}${field('sku','Código interno',f.sku,'Referência de stock')}
    <label>Comprovativo privado<input type="file" id="proof" accept="image/*"></label></div>
    ${receipts.length?'<div class="proofs">'+receipts.map((id,i)=>'<span><a target="_blank" rel="noreferrer" href="'+ctx.photoUrl(item,id)+'">Comprovativo '+(i+1)+'</a> <button type="button" class="link" data-drop="'+id+'">Retirar</button></span>').join('')+'</div>':''}
    <details class="history"><summary>Histórico de preços e estados</summary>
    ${(item.history||[]).slice().reverse().map(h=>'<div class="spread"><small>'+esc(date(h.when))+' · '+esc(h.stage)+'</small><span>'+money(h.price)+(h.sale!=null?' · Venda '+money(h.sale):'')+'</span></div>').join('')||'<p class="small">O histórico começa ao guardar a ficha.</p>'}</details>
    <p role="alert" id="problem"></p>
    <div class="actions">${button('close','Cancelar')}<button class="dark" type="submit">${icon('check')}Guardar alterações</button></div>
  </form>`);
  const form=$('#manageForm'), saleBox=$('#saleFields');
  const data=()=>Object.fromEntries(new FormData(form));
  const refresh=()=>{
    saleBox.hidden=!sold(data());
    for(const input of $$('input',saleBox))input.disabled=saleBox.hidden;
    const values=data(),p=net(values),base=cents(sold(values)?values.sale:values.price);
    $('#resultNet').textContent=(sold(values)?'Lucro líquido':'Lucro estimado')+' · '+money(p)+(p!==null&&base?'  ('+(p/base*100).toLocaleString('pt-PT',{maximumFractionDigits:1})+'%)':'')+
      (base!=null&&base<cents(values.minimum)?' · Abaixo do mínimo':'');
  };
  form.oninput=refresh;refresh();
  for(const b of $$('[data-drop]',form))b.onclick=async()=>{
    const id=b.dataset.drop;
    b.disabled=true;
    try{
      const values=data();
      if(!sold(values)){values.soldOn='';values.sale='';}
      const updated={...item,fields:{...item.fields,...values},receipts:receipts.filter(photo=>photo!==id)};
      const saved=await api('/api/items/'+item.id,'PUT',updated);
      Object.assign(item,saved);delete item.error;
      d.close();manage(item,ctx);toast('Comprovativo retirado.');
    }catch(error){$('#problem').textContent=error.message;b.disabled=false;}
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    const values=data(),problem=$('#problem');
    if(sold(values)&&values.boughtOn&&values.soldOn<values.boughtOn){problem.textContent='A venda não pode ser anterior à compra.';return;}
    if(!sold(values)){values.soldOn='';values.sale='';}
    const file=$('#proof').files[0];
    const submit=$('button[type=submit]',form);
    submit.disabled=true;
    try{
      const updated={...item,fields:{...f,...values}};
      if(file){
        const id=crypto.randomUUID();
        await api(ctx.photoUrl(item,id),'PUT',await photoFile(file));
        updated.receipts=[...receipts,id];
      }
      if(!updated.history?.length){
        const initial={fields:f};
        logChanges(initial,item.updated);updated.history=initial.history;
      }
      if(f.price!==values.price)updated.reviewed=false;
      logChanges(updated);
      delete updated.error;
      const saved=await api('/api/items/'+item.id,'PUT',updated);
      Object.assign(item,saved);delete item.error;
      d.close();await ctx.route();toast('Inventário atualizado.');
    }catch(error){problem.textContent=error.message;}finally{submit.disabled=false;}
  };
}
