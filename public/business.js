import { $, $$, icon, button, escape as esc, euro, field, select, dialog, toast, api } from './ui.js';
import { stages, stage, sold, cents, net, today } from './finance.js';
import { listingUrl } from './engine.js';
import { photoFile } from './photos.js';
import { batchChange, choices, managedItem, matchingItems, priceBands, priceOf, selectable } from './inventory.js';

const money=n=>n==null?'—':euro(n/100);
const date=d=>d?d.slice(0,10).split('-').reverse().join('/'):'—';
const title=i=>esc(i.fields.name?.trim()||'Peça sem nome');
const qty=n=>n+(n===1?' peça':' peças');
let filters={},mode='tiles',privacy=false,facetsOpen=false;

export function filterInventory({stage,ids,label}={}){
  filters=ids?{ids:new Set(ids),label:label||'Seleção do painel'}:{stage};
  if(location.hash==='#inventario')window.dispatchEvent(new Event('hashchange'));
  else location.hash='#inventario';
}

function cover(item,ctx,index){
  return item.cover
    ? `<img alt="" width="400" height="500" ${index<2?'':'loading="lazy"'} src="${esc(ctx.photoUrl(item,item.cover))}">`
    : `<span class="noPhoto">${icon('shirt')}Sem foto</span>`;
}

function phase(f){
  const name=stage(f);
  return `<span class="invPhase" data-phase="${name}">${name}</span>`;
}

function selectBox(item,selection){
  if(!selection||!selectable(item))return '';
  return `<label class="invCheck"><input type="checkbox" data-pick="${esc(item.id)}" aria-label="Selecionar ${title(item)}" ${selection.has(item.id)?'checked':''}></label>`;
}

function manageButton(item){
  return `<button class="manage" data-manage="${esc(item.id)}" aria-label="Gerir ${title(item)}">${icon('sliders-horizontal')}Gerir</button>`;
}

function details(item,fallback,price=''){
  const f=item.fields;
  const meta=[f.brand,f.size,privacy?'':f.location].filter(Boolean);
  if(listingUrl(f.listingUrl))meta.push('Anúncio publicado');
  const text=meta.join(' · ')||fallback;
  const heading=`<strong>${title(item)}</strong>`;
  return (price?`<span class="pieceLine">${heading}<b>${price}</b></span>`:heading)+
    (text?`<small>${esc(text)}</small>`:'');
}

export function rows(items,ctx,selection=null){
  return `<div class="ledger ${privacy?'isPrivate':''}">
    <div class="columns"><span>Artigo</span><span>Estado</span>${privacy?'':'<span>Compra</span>'}
    <span>Preço / venda</span>${privacy?'':'<span>Lucro¹</span>'}<span></span></div>
    ${items.map((item,index)=>{
      const f=item.fields,gain=net(f);
      return `<div class="record">
        <div class="invIdentity">${selectBox(item,selection)}
          <button class="identity" data-piece="${esc(item.id)}">${cover(item,ctx,index)}<span>${details(item,item.error?'Por guardar':ctx.statusOf(item))}</span></button>
        </div>
        ${phase(f)}
        ${privacy?'':`<span class="paid"><span>Compra </span>${money(cents(f.cost))}</span>`}
        <strong class="ask">${money(priceOf(f))}</strong>
        ${privacy?'':`<span class="gain ${gain<0?'minus':''}"><span>Lucro </span>${money(gain)}</span>`}
        ${manageButton(item)}
      </div>`;
    }).join('')}
    ${privacy?'':'<p class="footnote">¹ Lucro estimado até à venda. Depois da venda, usa o valor final e as despesas registadas.</p>'}
  </div>`;
}

function grid(items,ctx,selection){
  return `<div class="invGrid">${items.map((item,index)=>{
    const f=item.fields,gain=net(f);
    return `<article class="invPiece">
      ${selectBox(item,selection)}
      <button class="invOpen" data-piece="${esc(item.id)}">
        <span class="invPrint">${cover(item,ctx,index)}</span>
        ${details(item,'',money(priceOf(f)))}
        ${item.error?'<small class="minus">Por guardar</small>':!sold(f)&&!listingUrl(f.listingUrl)?`<small>${esc(ctx.statusOf(item))}</small>`:''}
      </button>
      ${privacy?'':`<div class="invValues"><span>Custo ${money(cents(f.cost))}</span><span class="gain ${gain<0?'minus':''}">${sold(f)?'Lucro':'Lucro est.'} ${money(gain)}</span></div>`}
      <div class="invPieceActions">${phase(f)}${manageButton(item)}</div>
    </article>`;
  }).join('')}</div>`;
}

function dropdown(id,key,label,options){
  return `<select id="${id}" name="${key}" aria-label="${label}" autocomplete="off">
    ${options.map(([value,text])=>`<option value="${esc(value)}" ${value===filters[key]?'selected':''}>${esc(text)}</option>`).join('')}
  </select>`;
}

export function inventoryView(items,ctx){
  const selection=new Map();
  const pairs=values=>values.map(v=>[v,v]);
  const facets=[
    ['brand','Marca',pairs(choices(items,'brand'))],
    ['size','Tamanho',pairs(choices(items,'size'))],
    ['price','Preço',priceBands],
    ['stage','Estado da venda',pairs(stages)],
    ['condition','Condição',pairs(choices(items,'condition'))],
    ['status','Estado do anúncio',pairs(['Em preparação','Rascunho','Revista','Só inventário'])]
  ];
  const sorts=[['recent','Recentes'],['price','Maior preço'],['age','Compra mais antiga']];
  if(!privacy)sorts.push(['profit','Maior lucro']);
  ctx.root.innerHTML=`<div class="inventory">
    <div class="spread invTitle"><h1>Inventário</h1>
      <details class="invFiles"><summary>${icon('folder-open')}Importar e exportar${icon('chevron-down')}</summary>
        <div>${button('import','Importar cópia','upload','ghost')}${button('exportSales','Exportar vendas','download','ghost')}${button('export','Exportar inventário','download','ghost')}</div>
      </details>
    </div>
    <div class="invToolbar">
      <div class="search">${icon('search')}<input type="search" name="query" id="find" autocomplete="off" placeholder="${privacy?'Peça, marca ou código…':'Peça, marca, fornecedor ou localização…'}" aria-label="Procurar peças" value="${esc(filters.query)}"></div>
      <button id="invToggle" aria-controls="invFacets" aria-expanded="${facetsOpen}">${icon('sliders-horizontal')}Filtros</button>
      ${dropdown('sort','order','Ordenar por',sorts)}
      <button id="invPrivacy" aria-label="Modo de privacidade" aria-pressed="${privacy}" title="Ocultar custo, lucro e localização">${icon(privacy?'lock-keyhole':'eye')}<span>Privacidade</span></button>
      <div class="invSwitcher" role="group" aria-label="Vista do inventário">
        <button aria-label="Grelha" title="Grelha" data-mode="tiles">${icon('layout-grid')}</button>
        <button aria-label="Lista" title="Lista" data-mode="rows">${icon('list')}</button>
      </div>
    </div>
    <div id="invFacets" ${facetsOpen?'':'hidden'}>${facets.map(([key,label,options])=>dropdown(key==='stage'?'filter':key==='status'?'listingFilter':key,key,label,[['',label],...options])).join('')}</div>
    <div class="invFilters"></div>
    <div class="spread invTally">
      <span role="status" id="invCount"></span>
      <label class="invAll"><input id="invAll" type="checkbox">Selecionar em stock</label>
    </div>
    <div class="invBatch" hidden>
      <strong id="invPicked" role="status"></strong>
      <button id="invCancel" class="ghost">Desmarcar</button>
      <button id="invEdit" class="dark">${icon('pen-line')}Editar em lote</button>
    </div>
    <div id="results"></div>
  </div>`;
  const root=$('.inventory',ctx.root),results=$('#results',root);
  const files=$('.invFiles',root),summary=$('summary',files);
  const closeFiles=()=>{files.open=false;summary.focus();};
  for(const b of $$('button',files))b.onclick=closeFiles;
  files.onkeydown=e=>{if(e.key==='Escape')closeFiles();};
  files.addEventListener('focusout',e=>{if(e.relatedTarget&&!files.contains(e.relatedTarget))files.open=false;});
  root.addEventListener('click',e=>{if(!files.contains(e.target))files.open=false;});

  const all=$('#invAll',root),batch=$('.invBatch',root);
  let eligible=new Map();
  function updateSelection(){
    all.checked=selection.size>0&&selection.size===eligible.size;
    all.indeterminate=selection.size>0&&!all.checked;
    batch.hidden=!selection.size;
    $('#invPicked',root).textContent=qty(selection.size);
  }
  function draw(){
    const match=matchingItems(items,filters,ctx.statusOf,privacy);
    eligible=new Map(match.filter(selectable).map(item=>[item.id,item]));
    for(const id of selection.keys())if(!eligible.has(id))selection.delete(id);
    const active=facets.filter(([key])=>filters[key]).map(([key,label,options])=>{
      const text=options.find(([value])=>value===filters[key])?.[1]||filters[key];
      return [key,`${label}: ${text}`];
    });
    if(filters.ids)active.unshift(['ids',filters.label]);
    const chips=$('.invFilters',root);
    chips.innerHTML=active.map(([key,text])=>`<button data-remove="${key}" aria-label="Remover filtro ${esc(text)}">${esc(text)}${icon('x')}</button>`).join('')+
      (active.length||filters.query?button('clearFacets','Limpar filtros','','link'):'');
    for(const b of $$('button',chips))b.onclick=()=>{
      if(b.dataset.remove)delete filters[b.dataset.remove];
      else filters={order:filters.order};
      inventoryView(items,ctx);
      $('#find',ctx.root).focus();
    };
    for(const b of $$('[data-mode]',root))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    $('#invCount',root).textContent=qty(match.length);
    all.parentElement.hidden=!eligible.size;
    updateSelection();
    results.innerHTML=match.length?(mode==='rows'?rows(match,ctx,selection):grid(match,ctx,selection)):
      items.length?'<div class="empty"><h2>Sem resultados</h2><p>Altera a pesquisa ou limpa os filtros para voltar a ver todas as peças.</p></div>':
        `<div class="empty">${icon('package-open','large')}<h2>Começa com a primeira peça</h2>${button('manual','Nova peça','plus','dark')}</div>`;
  }
  const toggle=$('#invToggle',root);
  toggle.onclick=()=>{
    facetsOpen=!facetsOpen;
    toggle.setAttribute('aria-expanded',String(facetsOpen));
    $('#invFacets',root).hidden=!facetsOpen;
  };
  $('#invPrivacy',root).onclick=()=>{
    privacy=!privacy;
    if(privacy){
      delete filters.query;
      if(filters.order==='profit')delete filters.order;
    }
    inventoryView(items,ctx);
    $('#invPrivacy',ctx.root).focus();
  };
  function change(e){
    const {name,value}=e.target;
    filters[name]=value;
    if(name!=='order')selection.clear();
    draw();
  }
  $('#find',root).oninput=change;
  for(const el of $$('select',root))el.onchange=change;
  for(const b of $$('[data-mode]',root))b.onclick=()=>{mode=b.dataset.mode;draw();};
  results.onchange=e=>{
    const id=e.target.dataset.pick;
    if(!id)return;
    if(e.target.checked)selection.set(id,eligible.get(id).revision);
    else selection.delete(id);
    updateSelection();
  };
  all.onchange=()=>{
    selection.clear();
    if(all.checked)for(const item of eligible.values())selection.set(item.id,item.revision);
    for(const box of $$('[data-pick]',results))box.checked=all.checked;
    updateSelection();
  };
  $('#invCancel',root).onclick=()=>{selection.clear();draw();all.focus();};
  $('#invEdit',root).onclick=()=>editBatch([...selection.keys()].map(id=>eligible.get(id)),selection,draw);
  draw();
}

// Durante um PUT, impedir que Cancelar sugira que a gravação foi anulada.
function busy(d,active){
  d.oncancel=active?e=>e.preventDefault():null;
  for(const el of $$('button,fieldset',d))el.disabled=active;
  d.setAttribute('aria-busy',String(active));
}

function editBatch(items,selection,draw){
  const d=dialog('Editar em lote',`<form id="invBatchForm">
    <p>Vais substituir o campo escolhido em ${qty(items.length)}. As vendas ficam de fora.</p>
    <fieldset>${select('key','Campo','location',[['location','Localização'],['supplier','Fornecedor']])}
    ${field('value','Novo valor','','Ex. Caixa 2…','text','required maxlength="160" pattern=".*\\S.*"')}</fieldset>
    <div class="actions">${button('close','Cancelar')}<button type="submit" class="dark">Confirmar alteração</button></div>
  </form>`);
  const form=$('#invBatchForm',d);
  form.onsubmit=async e=>{
    e.preventDefault();
    const {key,value}=Object.fromEntries(new FormData(form));
    const failures=[];
    let changed=0;
    busy(d,true);
    const submit=$('[type=submit]',form);
    for(const [index,item] of items.entries()){
      submit.textContent=`A guardar ${index+1} de ${items.length}…`;
      try{
        const updated=batchChange(item,selection.get(item.id),key,value);
        if(updated){
          const saved=await api('/api/items/'+item.id,'PUT',updated);
          item.fields[key]=saved.fields[key];
          item.revision=saved.revision;
          item.updated=saved.updated;
          changed++;
        }
        selection.delete(item.id);
      }catch(error){failures.push(`<li>${title(item)}: ${esc(error.message)}</li>`);}
    }
    busy(d,false);
    draw();
    const message=changed?`${qty(changed)} ${changed===1?'atualizada':'atualizadas'}.`:'Nenhuma peça alterada.';
    if(failures.length){
      dialog('Alteração incompleta',`<p role="alert">${message} ${qty(failures.length)} por guardar.</p>
        <ul class="invFailures">${failures.join('')}</ul><div class="actions">${button('close','Fechar','','dark')}</div>`);
      $('.actions button',d).focus();
    }else{
      d.close();
      const all=$('#invAll');
      (all&&!all.parentElement.hidden?all:$('#find'))?.focus();
      toast(message);
    }
  };
}

export function manage(item,ctx){
  const f=item.fields;
  const price=(key,label,attrs='')=>field(key,label+' (€)',String(f[key]??'').replace(',','.'),'0,00','number',
    'inputmode="decimal" step="0.01" min="'+(['sale','price'].includes(key)?'0.01':'0')+'" max="9999999" '+attrs);
  const receipts=item.receipts||[],removed=new Set();
  const d=dialog('Gerir peça',`<form id="manageForm"><p class="manageName">${title(item)}</p>
    <fieldset><div class="fields">
    ${select('stage','Estado da venda',stage(f),stages.map(s=>[s,s]))}${field('boughtOn','Data de compra',f.boughtOn,'','date','max="'+today()+'"')}
    ${price('cost','Custo de compra')}${price('fees','Despesas adicionais')}
    ${price('price','Preço anunciado')}${price('minimum','Preço mínimo')}
    <div class="fields full" id="saleFields">${price('sale','Valor final','required')}${field('soldOn','Data de venda',f.soldOn||today(),'','date','required max="'+today()+'"')}</div>
    </div><div id="resultNet" class="note" role="status"></div>
    <div class="fields">${field('supplier','Fornecedor',f.supplier,'Nome ou loja…')}${field('location','Localização',f.location,'Ex. Caixa 2…')}${field('sku','Código interno',f.sku,'Referência de stock…','text','spellcheck="false"')}
    <label>Comprovativo privado<input type="file" id="proof" accept="image/*"></label></div>
    ${receipts.map((id,i)=>`<div class="invProof">
      <a target="_blank" rel="noreferrer" href="${esc(ctx.photoUrl(item,id))}">Comprovativo ${i+1}</a>
      <button type="button" class="link" data-drop="${esc(id)}" aria-label="Retirar comprovativo ${i+1}">Retirar</button>
    </div>`).join('')}
    <p id="invPending" role="status"></p></fieldset>
    <details class="history"><summary>Histórico de preços e estados</summary>
    ${(item.history||[]).slice().reverse().map(h=>'<div class="spread"><small>'+esc(date(h.when))+' · '+esc(h.stage)+'</small><span>'+money(h.price)+(h.sale!=null?' · Venda '+money(h.sale):'')+'</span></div>').join('')||'<p class="small">O histórico começa ao guardar a ficha.</p>'}</details>
    <p role="alert" id="problem" tabindex="-1"></p>
    <div class="actions">${button('close','Cancelar')}<button class="dark" type="submit">${icon('check')}Guardar alterações</button></div>
  </form>`);
  const form=$('#manageForm',d),saleBox=$('#saleFields',d),problem=$('#problem',d);
  const data=()=>Object.fromEntries(new FormData(form));
  const refresh=()=>{
    saleBox.hidden=!sold(data());
    for(const input of $$('input',saleBox))input.disabled=saleBox.hidden;
    const values=data(),p=net(values),base=priceOf(values);
    $('#resultNet',d).textContent=(sold(values)?'Lucro líquido':'Lucro estimado')+' · '+money(p)+(p!==null&&base?'  ('+(p/base*100).toLocaleString('pt-PT',{maximumFractionDigits:1})+'%)':'')+
      (base!=null&&base<cents(values.minimum)?' · Abaixo do mínimo':'');
    problem.textContent='';
  };
  form.oninput=refresh;refresh();
  for(const [index,b] of $$('[data-drop]',form).entries())b.onclick=()=>{
    const id=b.dataset.drop;
    if(removed.has(id))removed.delete(id);
    else removed.add(id);
    const pending=removed.has(id);
    b.parentElement.classList.toggle('isRemoved',pending);
    b.textContent=pending?'Desfazer':'Retirar';
    b.setAttribute('aria-label',`${pending?'Desfazer remoção do':'Retirar'} comprovativo ${index+1}`);
    $('#invPending',form).textContent=removed.size?`A retirar ao guardar: ${removed.size}. Cancelar mantém os comprovativos.`:'';
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    const values=data();
    if(sold(values)&&values.boughtOn&&values.soldOn<values.boughtOn){
      problem.textContent='A venda não pode ser anterior à compra.';
      form.elements.soldOn.focus();return;
    }
    const file=$('#proof',form).files[0];
    const submit=$('button[type=submit]',form);
    busy(d,true);
    submit.textContent='A guardar…';
    try{
      const updated=managedItem(item,values,removed,new Date().toISOString());
      if(file){
        const id=crypto.randomUUID();
        await api(ctx.photoUrl(item,id),'PUT',await photoFile(file));
        updated.receipts.push(id);
      }
      const saved=await api('/api/items/'+item.id,'PUT',updated);
      Object.assign(item,saved);delete item.error;
    }catch(error){
      problem.textContent=error.message;
      problem.focus();return;
    }finally{
      busy(d,false);
      submit.innerHTML=icon('check')+'Guardar alterações';
    }
    d.close();
    await ctx.route();
    const trigger=$$('[data-manage]',ctx.root).find(b=>b.dataset.manage===item.id);
    (trigger||$('#find',ctx.root))?.focus();
    toast('Inventário atualizado.');
  };
}
