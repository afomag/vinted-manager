import { $, $$, icon, button, iconButton, escape, euro, field, select, toast, api } from './ui.js';
import { market, searchUrl, parseListings, flagged, previousSets } from './engine.js';
import { readText } from './photos.js';
export const conditions=['Novo com etiqueta','Novo sem etiqueta','Muito bom','Bom','Satisfatório'];
export const conditionSelect=value=>select('condition','Estado',value,[['','Escolher estado'],['Selada','Selada'],...conditions.map(c=>[c,c])]);
export function estimate(fields,comparables) {
  const info=market(fields,comparables);
  if(info.count) return {...info,source:'Anúncios'};
  const index=conditions.indexOf(fields.condition);
  if(index<0||!(Number(fields.retail)>0)) return info;
  const midpoint=index<2?.7:index===2?.5:.3;
  const amount=ratio=>Math.round(Number(fields.retail)*ratio*100)/100;
  return {...info,low:amount(midpoint-.1),high:amount(midpoint+.1),median:amount(midpoint),source:'PVP'};
}
export function pricesView(item,config) {
  const f=item.fields;
  return '<div class="market-grid">'+
    '<div class="panel"><h2><label for="query">Procurar na Vinted</label></h2>'+
    '<div id="marketQuery"><input name="query" autocomplete="off" id="query" placeholder="Ex. Casaco de ganga Levi’s M…" value="'+escape(item.query ?? [f.name,f.brand,f.size].filter(Boolean).join(' '))+'">'+
    '<a id="visit" class="btn" target="_blank" rel="noopener noreferrer" href="https://www.vinted.pt/catalog">Ver anúncios'+icon('arrow-up-right')+'</a></div>'+
    '<div id="previous"></div>'+
    (config.web?'<div class="block">'+button('web','Procurar anúncios públicos','search')+'<p class="small">Pesquisa no índice da Brave. Confirma os preços e a disponibilidade nos anúncios.</p></div>':'')+
    '<div class="block"><h2><label for="paste">Anúncios para comparar</label></h2><p class="small">Cola os resultados da Vinted ou escreve um preço por linha.</p>'+
    '<textarea name="comparables" id="paste" autocomplete="off" rows="5" placeholder="Casaco de ganga M · 28,00 €&#10;Casaco azul M · 32,00 €"></textarea>'+
    '<div class="actions" style="margin-top:12px">'+button('parse','Adicionar preços','plus','dark')+button('scan','Ler captura','scan-text')+'</div>'+
    '<div id="scanStatus" role="status" class="small"></div></div></div>'+
    '<div><div id="suggestion" aria-live="polite"></div><div id="strategies"></div><div id="entries" class="entries"></div>'+
    '<div class="block" id="retailEstimate"><h2>Estimar pelo preço de loja</h2><div class="fields">'+
    field('retail','Preço de loja (€)',f.retail,'Ex. 80','number','min="0" step="0.01"')+conditionSelect(f.condition)+'</div></div></div></div>';
}
export function wireMarket(item,changed,use,config,pieces) {
  const f=item.fields;
  const list=$('#entries');
  const setVisit=()=>{
    const query=$('#query').value;
    $('#visit').href=searchUrl({name:query});
    const sets=previousSets(query,pieces,item.id);
    const previous=$('#previous');
    previous.innerHTML=sets.length?'<div class="block"><h3>Comparações guardadas</h3><p class="small">Confirma se estes dados anteriores também servem para esta peça.</p></div>':'';
    for (const source of sets){
      const row=document.createElement('div');
      row.className='entry';
      const text=document.createElement('span');
      text.textContent=(source.fields.name||source.query)+' · '+source.comparables.length+' preços';
      const reuse=document.createElement('button');
      reuse.textContent='Reutilizar';
      reuse.onclick=()=>{
        add(source.comparables);
        reuse.disabled=true;
        reuse.textContent='Adicionado';
      };
      row.append(text,reuse);
      previous.append(row);
    }
  };
  setVisit();
  $('#query').oninput=e=>{item.query=e.target.value;setVisit();changed();render();};
  function render() {
    const result=estimate(f.name?f:{...f,name:item.query},item.comparables);
    const {count,median,high,low,items,closeCount,closeMedian,closeLow,closeHigh}=result;
    const summary=count?'Mediana de '+count+(count===1?' anúncio':' anúncios'):'Estimativa pelo PVP';
    const note=count?'Preços pedidos, sem portes nem proteção. Revê os anúncios e remove os que não forem comparáveis.':
      'Ponto médio do intervalo indicado pela <a href="https://www.vinted.pt/help/360/376-definir-o-preco-do-artigo" target="_blank" rel="noopener noreferrer">Vinted</a> para este estado.';
    const closeNote=count&&closeCount&&closeCount!==count?'<p class="small">Mediana próxima · '+closeCount+(closeCount===1?' anúncio':' anúncios')+' · '+euro(closeMedian)+' ('+euro(closeLow)+' – '+euro(closeHigh)+')</p>':'';
    $('#retailEstimate').hidden=count>0;
    $('#suggestion').innerHTML=median!==null?
      '<h2>'+summary+'</h2><strong>'+euro(median)+'</strong><p>'+euro(low)+' – '+euro(high)+'</p><p class="small">'+note+'</p>'+closeNote+'<div class="row">'+
      button('use',item.id?'Usar preço':'Criar peça com este preço','check','dark')+
      (closeCount&&closeMedian!==median?button('useClose','Usar mediana próxima','check'):'')+'</div>':
      '<h2>Preço de referência</h2><p>Adiciona preços para ver a mediana. Com três anúncios de valores diferentes, já podes comparar estratégias.</p>';
    list.innerHTML=items.map((entry,i)=>'<div class="entry"><span>'+(entry.url?'<a target="_blank" rel="noopener noreferrer" href="'+escape(entry.url)+'">':'')+
      escape(entry.title||'Anúncio '+(i+1))+(entry.url?'</a>':'')+'</span><b>'+euro(entry.price)+'</b>'+iconButton('remove-'+i,'Retirar preço '+(i+1),'x')+'</div>').join('');
    for (const [i,b] of $$('button',list).entries()) b.onclick=()=>{
      item.comparables=items.filter((_,idx)=>idx!==i);changed();render();
      const buttons=$$('button',list);
      (buttons[i]||buttons.at(-1)||$('#paste')).focus();
    };
    const apply=value=>{
      if(flagged({name:item.query})) return toast('Revê a autenticidade da peça primeiro.');
      use(value);
    };
    const standard=$('[data-act=use]'), close=$('[data-act=useClose]');
    if(standard)standard.onclick=()=>apply(median);
    if(close)close.onclick=()=>apply(closeMedian);
    const s=result.strategies, choices=$('#strategies');
    choices.replaceChildren();
    if(s){
      const options=[['Venda rápida',s.quick],['Equilibrado',s.normal],['Maior margem',s.high]];
      choices.innerHTML=`<h3>Escolher estratégia</h3>
        <p class="small">Quartis de ${s.count} anúncios${s.similar?' próximos':''}. São preços pedidos, sem garantia de venda ou lucro.</p>
        <div class="priceChoices">${options.map(([label,price])=>`<button type="button"><span>${label}</span><b>${euro(price)}</b></button>`).join('')}</div>`;
      $$('button',choices).forEach((button,i)=>button.onclick=()=>apply(options[i][1]));
    }
  }
  for(const input of $$('.market-grid [name=retail],.market-grid [name=condition]')) input.oninput=()=>{f[input.name]=input.value;if(input.name==='condition'&&item.draft){item.reviewed=false;item.stale=true;}changed();render();};
  const add=values=>{
    const incoming=market(f,values).items.filter(v=>v.price>=1&&v.price<=30000);
    if(!incoming.length) return toast('Sem preços válidos. Confirma os valores na captura ou escreve um preço por linha.');
    item.comparables=market(f,[...item.comparables,...incoming]).items.slice(0,80);
    $('#paste').value='';
    changed();render();
  };
  $('[data-act=parse]').onclick=()=>add(parseListings($('#paste').value));
  $('[data-act=scan]').onclick=()=>$('#capture').click();
  $('#capture').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    const progress=$('#scanStatus'),area=$('#paste');
    try{
      const data=await readText(file,p=>progress.textContent='A ler a captura… '+Math.round(p*100)+'%');
      area.value=data.text;
      progress.textContent='Confirma os preços e clica em Adicionar preços.';
      area.focus();
    }catch{progress.textContent='Não consegui ler a captura. Tenta uma imagem mais nítida ou cola os preços.';}
  };
  if(config.web) $('[data-act=web]').onclick=async e=>{
    const b=e.currentTarget,q=$('#query').value.trim();
    if(q.length<3||flagged({name:q})) return toast('Indica a peça que queres comparar.');
    b.disabled=true;
    try{ const results=await api('/api/market','POST',{q});add(results); }
    catch(error){toast(error.message);}
    finally{b.disabled=false;}
  };
  render();
}
