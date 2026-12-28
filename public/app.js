import {recognizeBatch} from './scan.js';
import {applyResult} from './identify.js';
import {inventoryView,manage} from './business.js';
import {dashboard} from './dashboard.js';
import {logChanges,net,sold,salesCsv} from './finance.js';
import {studio,included} from './studio.js';
import { $, $$, icon, button, iconButton, escape as esc, euro, field, select, dialog, toast, api, copy, download } from './ui.js';
import { draft, flagged, listingUrl, moveVisiblePhoto, reviewList, reviewPending } from './engine.js';
import { writeListing } from './copy.js';
import { retouchPhoto } from './retouch.js';
import { readText, photoFile } from './photos.js';
import { pricesView, wireMarket, conditionSelect, estimate } from './prices.js';

const root=$('#app');
const local=['127.0.0.1','localhost'].includes(location.hostname);
const examples=[
  {img:'jacket', name:'Casaco de pele',size:'M',color:'Castanho',condition:'Bom',material:'Pele',details:'Dois bolsos com pala. Marcas de uso nos punhos.',price:'45',cost:'18'},
  {img:'shoes',name:'Sapatilhas de camurça',size:'41',color:'Creme e verde',condition:'Muito bom',material:'Camurça',details:'Sola de borracha. Ligeiro desgaste na biqueira.',price:'32',cost:'12'},
  {img:'jeans',name:'Calças de ganga',size:'W32 L32',color:'Azul',condition:'Muito bom',material:'Algodão',details:'Corte direito. Cintura de 41 cm medida com as calças deitadas.',price:'24',cost:'8'}
];
const comparisons=[
  {title:'Casaco castanho · M · Muito bom',price:13,url:'https://www.vinted.pt/items/10515016737-casaco'},
  {title:'Casaco de pele · M · Bom, fecho danificado',price:80,url:'https://www.vinted.pt/items/10512169883-casaco-pele-cabedal'}
];
const config={web:false,ai:{ready:false}};
let pieces=[];
let current=null;
let selected=null;
let priceOnly={fields:{},comparables:[]};
let uploading=false;
let holdUploads=Promise.resolve();
let releaseUploads=()=>{};
const scans=new WeakMap();
const qualityByItem=new WeakMap();
function photoWarnings(item){
  const quality=qualityByItem.get(item);
  if(!quality)return '';
  const first=new Map(), soft=[],duplicates=[];
  item.photos.forEach((id,index)=>{
    const details=quality.get(id);
    if(!details)return;
    if(details.soft)soft.push(index+1);
    if(first.has(details.hash))duplicates.push(`${index+1} igual à ${first.get(details.hash)}`);
    else first.set(details.hash,index+1);
  });
  return [duplicates.length?'Fotos repetidas: '+duplicates.join('; ')+'.':'',
    soft.length?'Confirma a nitidez: '+(soft.length===1?'foto ':'fotos ')+soft.join(', ')+'.':''].filter(Boolean).join(' ');
}
const labels={name:'Produto',brand:'Marca',model:'Referência',category:'Categoria',size:'Tamanho',material:'Material',color:'Cor'};
function scanPanel(item){
  const area=$('#scanPanel');
  if(!area||current!==item)return;
  const job=scans.get(item);
  if(!item.photos.length){area.replaceChildren();return;}
  const title=job?.running?job.label:job?.title||'Reconhecimento automático';
  const detail=job?.running?'A análise é feita neste dispositivo. Podes continuar a editar.':job?.detail||'Adiciona uma foto nítida da etiqueta ou da embalagem.';
  const warnings=photoWarnings(item);
  area.innerHTML='<div class="scanBox"><div class="scanRow">'+icon(job?.done?'circle-check':'scan-line')+'<strong>'+esc(title)+'</strong>'+
    (job?.running?button('stopScan','Parar','','ghost'):button('rescan','Analisar fotos','scan-text','ghost'))+
    '</div><p>'+esc(detail)+'</p>'+(warnings?'<p class="warn">'+esc(warnings)+'</p>':'')+
    (job?.running?'<progress aria-label="Progresso da análise" max="1" value="'+job.value+'"></progress>':'')+
    (job?.done&&item.draft&&!blocked(item)?button('draftJump','Ver rascunho','file-text','link'):'')+'</div>';
}
async function scan(item,photos){
  const before=scans.get(item);
  if(before?.running)before.running=false;
  const job={running:true,label:'A preparar as fotos',value:0,touched:new Set()};
  scans.set(item,job);scanPanel(item);
  const active=()=>scans.get(item)===job&&job.running&&pieces.includes(item)&&photos.every(p=>item.photos.includes(p.id));
  const progress=(label,value)=>{job.label=label;job.value=value;scanPanel(item);};
  try{
    const files=[],ids=[];
    for(const entry of photos){
      if(!active())return;
      if(entry.blob)files.push(entry.blob);
      else {
        const response=await fetch(photoUrl(item,entry.id));
        if(!response.ok)continue;
        files.push(await response.blob());
      }
      ids.push(entry.id);
    }
    if(!files.length)throw Error('Fotos indisponíveis');
    const catalog=pieces.filter(i=>i!==item&&!blocked(i)).map(i=>i.fields);
    const quality=qualityByItem.get(item)||new Map();
    qualityByItem.set(item,quality);
    const result=await recognizeBatch(files,catalog,progress,active,(index,details)=>{
      if(active())quality.set(ids[index],details);
    });
    if(!active()||!result)return;
    const {changed,conflict}=applyResult(item,result,job.touched);
    if(item.autoText&&item.draft&&(item.draft.title!==item.autoText.title||item.draft.description!==item.autoText.description))delete item.autoText;
    job.done=changed.length>0;
    job.title=conflict?'Dados diferentes da ficha':job.done?result.source+' · '+changed.length+(changed.length===1?' campo preenchido':' campos preenchidos'):
      Object.keys(result.fields).length?'Ficha preservada':'Sem identificação segura';
    job.detail=conflict?'A marca ou a referência é diferente. Confirma se as fotos são da mesma peça.':job.done?
      changed.map(k=>labels[k]).join(' · ')+'. '+(item.draft?'Revê os dados e o texto antes de publicar.':'Completa o nome da peça e revê os dados.'):
      Object.keys(result.fields).length?'Os campos reconhecidos já estavam preenchidos.':
      result.failures?'A leitura ficou incompleta. Tenta novamente com a etiqueta em destaque.':'Adiciona uma foto da etiqueta ou preenche a ficha manualmente.';
    if(job.done){
      if(current===item&&$('#details')){
        for(const key of changed){
          const el=$('#details [name="'+key+'"]');
          if(el)el.value=item.fields[key];
        }
        $('#heading').textContent=item.fields.name||'Nova peça';
        if(item.draft)$('[data-act=generate]').innerHTML=icon('refresh-cw')+'Atualizar rascunho';
        summary();renderDraft();
      }
      await save(item);
      if(item.draft&&!blocked(item)&&item.autoText)await refineDraft(item);
      if(current===item&&$('#showcase'))present(item);
      else if(current===item&&$('#draft')){renderDraft();summary();}
    }
  }catch{job.title='Análise indisponível';job.detail='As fotos continuam guardadas. Tenta de novo ou preenche os dados à mão.';}
  finally{
    if(scans.get(item)===job){job.running=false;scanPanel(item);}
  }
}
function stopScan(item){
  const job=scans.get(item);
  if(job)job.running=false;
  scans.delete(item);scanPanel(item);
}

let savedError='';
const pending=new Map();
const timers=new Map();
const fresh=()=>({id:crypto.randomUUID(),revision:0,photos:[],cover:null,fields:{},comparables:[],updated:new Date().toISOString()});
const blocked=item=>item.fields.eligibility==='private'||flagged({...item.fields,...item.draft});
const statusOf=item=>blocked(item)?'Só inventário':item.reviewed?'Revista':item.draft?'Rascunho':'Em preparação';
const photoUrl=(item,id)=>item.example?'/img/'+item.fields.img+'.webp':'/api/photos/'+item.id+'/'+id;
const named=item=>item.fields.name?.trim()||'Peça sem nome';
function showSave(item){
  if(current!==item || !$('#saveState'))return;
  const message=item.example?'Exemplo · alterações temporárias':item.error?item.error:pending.has(item)||timers.has(item)?'A guardar…':item.revision?(local?'Guardado neste PC':'Guardado no Acervo'):'Nova peça';
  $('#saveState').innerHTML=icon(item.error?'cloud-off':item.revision?'cloud-check':'file-text')+esc(message);
  if(item.error) $('#saveState').append(retryButton(item));
}
function retryButton(item){
  const b=document.createElement('button');
  b.textContent='Tentar de novo';
  b.className='link';
  b.onclick=()=>save(item);
  return b;
}
function save(item){
  clearTimeout(timers.get(item));
  timers.delete(item);
  if(item.example||!item.id) return Promise.resolve();
  if(!pieces.includes(item)) pieces.unshift(item);
  delete item.error;
  const job=(pending.get(item)||Promise.resolve()).then(async()=>{
    await holdUploads;
    logChanges(item);
    const {revision,updated}=await api('/api/items/'+item.id,'PUT',item);
    item.revision=revision;
    item.updated=updated;
    delete item.error;
  }).catch(e=>{
    item.error=e.message;
    toast('Erro ao guardar. '+e.message);
  }).finally(()=>{
    if(pending.get(item)===job)pending.delete(item);
    showSave(item);
  });
  pending.set(item,job);
  showSave(item);
  return job;
}
function change(item) {
  if(item.example||!item.id)return;
  clearTimeout(timers.get(item));
  timers.set(item,setTimeout(()=>save(item),450));
  showSave(item);
}
async function flush() {
  for(const item of Array.from(timers.keys())) save(item);
  await Promise.all([...pending.values()]);
}
window.addEventListener('beforeunload',event=>{
  if(timers.size||pending.size||uploading||pieces.some(i=>i.error)){
    event.preventDefault();
    event.returnValue='';
  }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
function workbench(){
  return `<div class="spread pageTitle"><h1>Estúdio</h1>
    <a class="row textAction" href="#precos">${icon('tag')}Comparar preços</a></div>
    <section class="workbench" id="drop" aria-labelledby="startPiece">
      <div class="cameraFrame" aria-hidden="true">${icon('image-plus')}</div>
      <div><h2 id="startPiece">Fotografias da nova peça</h2>
        <p><span class="dropHint">Arrasta as fotos para aqui. </span>Começa pela peça inteira e junta a etiqueta.</p>
      </div>
      <div class="actions">${button('upload','Adicionar fotos','upload','dark')}${button('camera','Fotografar','camera')}</div>
    </section>`;
}
function exampleSection(){
  return '<section class="section"><div class="spread"><h2>Explorar exemplos</h2><span class="small">Experimenta sem alterar o inventário</span></div><div class="examples">'+
    examples.map(f=>'<button class="example" data-example="'+f.img+'"><img src="/img/'+f.img+'.webp" alt=""><span><strong>'+esc(f.name)+'</strong><small>'+esc(f.size)+' · '+esc(f.condition)+'</small></span>'+icon('chevron-right')+'</button>').join('')+'</div></section>';
}
function card(item,index){
  const f=item.fields;
  const price=sold(f)?f.sale:f.price;
  return '<button class="item" data-piece="'+item.id+'">'+
    (item.cover?`<img width="400" height="500" ${index>=4?'loading="lazy"':''} src="${esc(photoUrl(item,item.cover))}" alt="">`:'<span class="placeholder">'+icon('shirt')+'Sem fotografia</span>')+
    '<span class="pieceLine"><strong>'+esc(named(item))+'</strong>'+(price?'<b>'+euro(price)+'</b>':'')+'</span><small>'+
    esc(item.error?'Por guardar':sold(f)?'Vendida':listingUrl(f.listingUrl)?'Anúncio publicado':blocked(item)?'Só inventário':!item.draft?'Completar ficha':
      item.stale?'Atualizar texto':item.reviewed?'Revista':!price?'Definir preço':'Rever anúncio')+'</small></button>';
}
function wireDrop(){
  const area=$('#drop');
  if(!area)return;
  area.ondragover=e=>{e.preventDefault();area.classList.add('drop');};
  area.ondragleave=()=>area.classList.remove('drop');
  area.ondrop=e=>{e.preventDefault();area.classList.remove('drop');addPhotos([...e.dataTransfer.files]);};
}
function enterPiece(hash,item){
  const listNames={'#painel':'Painel','#inicio':'Estúdio','#inventario':'Inventário'};
  const page=location.hash||'#painel';
  if(location.hash!==hash){
    let from=history.state?.fromList;
    if(Object.hasOwn(listNames,page)){
      from=page;
      history.replaceState({listPosition:{id:item.id,y:scrollY}},'',location.href);
    }
    history.pushState({fromList:from},'',hash);
  }
  const from=history.state?.fromList;
  const href=Object.hasOwn(listNames,from)?from:'#inventario';
  return {href,label:listNames[href]};
}
function present(item,restore){
  if(!item?.draft||blocked(item))return openEditor(item);
  ensureChecks(item);
  current=item;
  navActive('inicio');
  const hash='#anuncio/'+item.id;
  const origin=enterPiece(hash,item);
  studio(item,{root,src:id=>photoUrl(item,id),change,save,edit:()=>openEditor(item),blocked,showSave,
    origin,restore,compare:(tab,picked)=>compareItem(item,{tab,picked}),retouch:photo=>retouchItem(item,photo),
    rewrite:()=>refineDraft(item,true),ai:config.ai});
}
function home(){
  const pending=pieces.filter(i=>!sold(i.fields)&&!blocked(i)&&!listingUrl(i.fields.listingUrl)&&(!i.reviewed||i.stale));
  const recent=pending.length?pending:pieces;
  root.innerHTML=workbench()+(pieces.length?`<section class="section">
    <div class="spread"><h2>${pending.length?'Continuar a preparar':'Peças recentes'}</h2>
    <a class="row textAction" href="#inventario">Ver inventário${icon('chevron-right')}</a></div>
    <div class="tiles">${recent.slice(0,8).map(card).join('')}</div></section>`:exampleSection());
  wireDrop();
}
const business={root,photoUrl,statusOf,route};
function inventory(){inventoryView(pieces,business);}
function ensureChecks(item){
  if(item?.draft&&!item.example&&!blocked(item)&&!item.checks?.length){
    item.checks=reviewList(item.checks);
    if(item.id)change(item);
  }
}
function openEditor(item){
  current=item;
  selected=item.cover||item.photos[0];
  ensureChecks(item);
  const hash=item.example?'#exemplo/'+item.example:'#peca/'+item.id;
  const origin=enterPiece(hash,item);
  navActive('inicio');
  const f=item.fields;
  root.innerHTML='<div class="spread topline"><a href="'+(item.example?'#inicio':origin.href)+'" class="row small">'+icon('chevron-left')+(item.example?'Exemplos':origin.label)+'</a><span id="saveState" class="small"></span></div>'+
    '<h1 class="editorTitle" id="heading">'+esc(f.name||'Nova peça')+'</h1>'+
    '<div id="scanPanel" aria-live="polite"></div>'+
    '<div class="editor"><section id="gallery"></section><div>'+
    '<section><div class="spread topline"><h2>Dados da peça</h2>'+button('prices','Comparar preços','chart-no-axes-column','ghost')+'</div>'+
    '<form class="fields" id="details"><div class="full">'+field('name','Peça e modelo',f.name,'Ex. Casaco bomber','text','maxlength="110" required')+'</div>'+
    field('brand','Marca',f.brand,'Marca')+field('category','Categoria',f.category,'Roupa, áudio, acessórios…')+
    field('model','Referência',f.model,'Se aplicável')+field('color','Cor',f.color,'Ex. Azul')+
    field('size','Tamanho',f.size,'Se aplicável')+field('material','Material',f.material,'Se aplicável')+conditionSelect(f.condition)+
    select('eligibility','Destino',f.eligibility||'listing',[['listing','Preparar anúncio'],['private','Só inventário']])+
    '<label class="full">Detalhes e defeitos<textarea rows="3" maxlength="1600" name="details" placeholder="Ex. 54 cm de axila a axila. Desgaste ligeiro nos punhos.">'+esc(f.details)+'</textarea></label>'+
    '<div class="full small">Reserva as réplicas e as peças de autenticidade incerta ao inventário privado.</div></form></section>'+
    '<div class="block"><div class="spread"><h2>Preço e margem</h2><span class="small" id="margin"></span></div><div class="fields" id="financial">'+
    field('cost','Custo de compra (€)',f.cost,'0,00','number','min="0" step="0.01"')+field('price','Preço anunciado (€)',f.price,'0,00','number','min="1" max="30000" step="0.01"')+
    '</div><div id="method" class="small"></div></div><div id="restriction"></div>'+
    '<div class="toolbar" id="generateBar">'+button('generate',item.draft?'Atualizar rascunho':'Gerar rascunho','file-text','dark')+'</div>'+
    '<p class="small" id="aiState">'+(config.ai?.ready?'A IA local pode escrever o título e a descrição.':'Sem IA local pronta, o Acervo usa um texto factual a partir da ficha.')+'</p>'+
    '<section id="draft"></section>'+
    (!item.example?'<div class="toolbar">'+button('removePiece','Eliminar peça','trash-2','ghost')+'</div>':'')+
    '</div></div>';
  const update=e=>{
    scans.get(item)?.touched.add(e.target.name);
    f[e.target.name]=e.target.value;
    if(e.target.name==='name')$('#heading').textContent=f.name||'Nova peça';
    if(e.target.name==='price'&&item.checks?.[2])item.checks[2].done=false;
    if(['name','brand','size'].includes(e.target.name)) delete item.query;
    if(!['price','cost'].includes(e.target.name)&&item.draft){
      if(item.autoText&&!item.stale&&!item.reviewed&&!blocked(item)&&f.name?.trim()){
        item.draft=draft(f);item.autoText={...item.draft};
      }else item.stale=true;
    }
    item.reviewed=false;
    change(item);summary();renderDraft();
  };
  $('#details').oninput=update;
  $('#financial').oninput=update;
  $('#details').onsubmit=e=>{e.preventDefault();generate();};
  renderGallery();scanPanel(item);summary();renderDraft();showSave(item);
  window.scrollTo(0,0);
}
function summary(){
  const f=current.fields;
  const value=net(f);
  $('#margin').textContent=value===null?'':(sold(f)?'Lucro da venda · ':'Lucro estimado · ')+euro(value/100);
  const info=estimate(f,current.comparables);
  $('#method').textContent=info.median!==null&&!blocked(current)?
    (info.count?'Mediana de '+info.count+' anúncios':'Estimativa pelo preço original')+' · '+euro(info.median):'';
  const restricted=blocked(current);
  $('#generateBar').hidden=restricted;
  $('[data-act=prices]').disabled=restricted;
  $('#restriction').innerHTML=restricted?'<div class="warn">Esta peça fica apenas no inventário. A Vinted proíbe contrafações, mesmo com aviso ao comprador. <a target="_blank" rel="noopener noreferrer" href="https://www.vinted.pt/help/4/307">Ver regras</a></div>':'';
}
function renderGallery(){
  const item=current;
  const gallery=$('#gallery');
  const active=gallery.contains(document.activeElement)?document.activeElement.dataset:null;
  const scroll=$('.thumbs',gallery)?.scrollLeft||0;
  const src=id=>photoUrl(item,id);
  const isCover=selected===item.cover;
  gallery.innerHTML=selected?
    '<div class="feature"><img src="'+src(selected)+'" alt="Foto selecionada">'+(isCover?'<span class="stamp">'+icon('star')+' Capa</span>':'')+iconButton('zoom','Ver fotografia','maximize-2')+'</div>'+
    '<div class="thumbs">'+item.photos.map((id,i)=>'<button type="button" aria-pressed="'+(id===selected)+'" class="'+(id===selected?'selected':'')+'" data-photo="'+id+'" aria-label="Foto '+(i+1)+'"><img alt="" src="'+src(id)+'"></button>').join('')+
    (!item.example?iconButton('upload','Adicionar fotos','plus'):'')+'</div>'+
    (item.example?'<p class="note">Exemplo com imagem ilustrativa e dados de demonstração. As alterações são temporárias.</p>':
      '<div class="actions">'+(!isCover?button('cover','Usar como capa','star'):'')+iconButton('moveLeft','Mover foto para a esquerda','chevron-left')+iconButton('moveRight','Mover foto para a direita','chevron-right')+button('ocr','Ler etiqueta','scan-text')+button('retouch','Melhorar foto','sun')+iconButton('camera','Fotografar','camera')+iconButton('downloadPhoto','Descarregar foto','download')+iconButton('removePhoto','Retirar foto','trash-2')+'</div>'+
      '<p class="small" style="margin-top:10px">Seleciona a foto da etiqueta para ler a marca, o tamanho e o material.</p>'):
    '<div class="feature" id="drop"><div class="empty">'+icon('images','large')+'<h2>Fotografias</h2><p>Começa pela peça inteira e junta uma foto da etiqueta. O Acervo prepara a ficha e o anúncio automaticamente.</p><div class="actions">'+button('upload','Adicionar fotos','image-plus','dark')+button('camera','Fotografar','camera')+'</div></div></div>';
  if(item.example==='jacket')gallery.insertAdjacentHTML('beforeend','<p class="note">Os dois preços são de anúncios consultados em 27/12/2026. A disponibilidade e o preço podem mudar.</p>');
  if(selected){
    $('.thumbs',gallery).scrollLeft=scroll;
    if(active){
      const target=active.photo?$('.selected',gallery):$(`[data-act="${active.act}"]`,gallery);
      (target||$('.selected',gallery))?.focus({preventScroll:true});
      $('.selected',gallery)?.scrollIntoView({block:'nearest',inline:'nearest'});
    }
  }
  wireDrop();
}
function renderDraft(){
  const item=current;
  const d=item.draft;
  const el=$('#draft');
  if(!d||blocked(item)){el.replaceChildren();return;}
  el.innerHTML='<div class="panel"><div class="spread"><h3>Rascunho para a Vinted</h3><span id="reviewState" class="stamp">'+(item.reviewed?'Revista':'Por rever')+'</span></div>'+
    (item.stale?'<p class="note">Alteraste a ficha. Atualiza o rascunho para incluir os novos dados.</p>':'')+
    '<div class="pair"><label for="draftTitle">Título</label>'+button('copyTitle','Copiar','copy','ghost')+'</div><input id="draftTitle" value="'+esc(d.title)+'">'+
    '<div class="pair"><label for="draftBody">Descrição</label>'+button('copyBody','Copiar','copy','ghost')+'</div><textarea rows="7" id="draftBody">'+esc(d.description)+'</textarea>'+
    '<div id="draftNote"></div><div class="actions block">'+button('review',item.reviewed?'Reabrir revisão':'Marcar como revista','check','dark')+
    button('copyAll','Copiar tudo','copy')+(!item.example?button('show','Abrir anúncio e ZIP','download','accent'):'')+'</div></div>';
  const onEdit=()=>{
    delete item.autoText;
    d.title=$('#draftTitle').value;
    d.description=$('#draftBody').value;
    item.reviewed=false;
    $('#reviewState').textContent='Por rever';
    $('[data-act=review]').innerHTML=icon('check')+'Marcar como revista';
    change(item);
    const stop=blocked(item);
    summary();
    $('#draftNote').innerHTML=stop?'<p class="warn">Apenas para inventário privado. Confirma a autenticidade da peça.</p>':'';
    for (const b of $$('button',el)) b.disabled=stop;
  };
  $('#draftTitle').oninput=onEdit;
  $('#draftBody').oninput=onEdit;
}
async function refreshAi(){
  try{config.ai=await api('/api/ai/status');}
  catch{config.ai={ready:false};}
  const note=$('#aiState');
  if(note)note.textContent=config.ai?.ready?'A IA local pode escrever o título e a descrição.':'Sem IA local pronta, o Acervo usa um texto factual a partir da ficha.';
}
async function refineDraft(item,force=false){
  if(!item?.fields?.name?.trim()||blocked(item))return;
  if(!force&&item.draft&&item.autoText&&(item.draft.title!==item.autoText.title||item.draft.description!==item.autoText.description))return;
  await refreshAi();
  if(config.ai?.ready)toast('A IA local está a escrever o anúncio…');
  const written=await writeListing(item.fields,config.ai);
  if(item.draft){
    item.draft.title=written.title;
    item.draft.description=written.description;
  }else item.draft={title:written.title,description:written.description};
  item.autoText={title:item.draft.title,description:item.draft.description};
  item.reviewed=false;
  item.stale=false;
  item.checks=reviewList(item.checks);
  await save(item);
}
async function retouchItem(item,photo){
  if(!item||item.example||!photo)return;
  toast('A melhorar a fotografia neste dispositivo…');
  const response=await fetch(photoUrl(item,photo));
  if(!response.ok)throw new Error('Foto indisponível.');
  const blob=await retouchPhoto(await response.blob());
  const id=crypto.randomUUID();
  await api(photoUrl(item,id),'PUT',blob);
  item.photos.push(id);
  item.labels={...(item.labels||{}),[id]:'Edição de luz'};
  item.reviewed=false;
  await save(item);
  toast('Edição guardada. A fotografia original continua no inventário.');
  return id;
}
async function generate(force=false){
  const item=current;
  if(blocked(item))return;
  if(!item.fields.name?.trim()){
    toast('Indica o tipo de peça ou modelo.');
    $('[name=name]').focus();return;
  }
  for(const input of $$('input[type=number]')) if(!input.reportValidity())return;
  if(item.draft&&!force){
    dialog('Atualizar o texto?','<p>O novo texto substitui as alterações que fizeste no título e na descrição.</p><div class="actions">'+button('close','Cancelar')+button('replace','Atualizar rascunho','','dark')+'</div>');return;
  }
  delete item.autoText;
  await refineDraft(item,true);
  if(!item.draft)item.draft=draft(item.fields);
  item.checks=reviewList(item.checks);
  item.reviewed=false;
  item.stale=false;
  await save(item);
  if(current!==item||!$('#draft'))return;
  renderDraft();
  $('[data-act=generate]').innerHTML=icon('refresh-cw')+'Atualizar rascunho';
  $('#draft').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
function compareItem(item,view){
  history.replaceState({...history.state,returnTo:{...view,id:item.id,y:scrollY}},'',location.href);
  history.pushState({fromItem:true},'','#precos/'+item.id);
  navActive('precos');
  prices(item);
}
function returnToItem(item){
  if(history.state?.fromItem)history.back();
  else openEditor(item);
}
function prices(item){
  root.innerHTML=(item.id?'<div class="topline">'+button('backEditor','Voltar à peça','chevron-left','ghost')+'</div>':'')+
    '<h1>Comparar preços</h1>'+pricesView(item,config);
  wireMarket(item,()=>{if(item.id)change(item);},value=>{
    const chosen=item.id?item:{...fresh(),fields:{...item.fields,name:item.query||''},comparables:[...item.comparables]};
    if(Number(chosen.fields.price)!==value&&chosen.checks?.[2])chosen.checks[2].done=false;
    chosen.fields.price=value.toFixed(2);
    chosen.reviewed=false;
    if(!item.id)priceOnly={fields:{},comparables:[]};
    save(chosen);
    if(item.id)returnToItem(chosen);else openEditor(chosen);
  },config,pieces);
  window.scrollTo(0,0);
}
function demo(id){
  const fields=examples.find(f=>f.img===id);
  if(!fields)return home();
  const item={...fresh(),example:id,fields:{...fields},photos:['sample'],cover:'sample',draft:draft(fields)};
  if(id==='jacket')item.comparables=comparisons.map(c=>({...c}));
  openEditor(item);
}
function navActive(page){
  for(const link of $$('nav a')){
    if(link.hash==='#'+page)link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  const active=$('nav [aria-current]');
  if(active)document.title=active.textContent.trim()+' · Acervo';
}
async function route(){
  await flush();
  const [page,id]=location.hash.slice(1).split('/');
  const restore=history.state?.returnTo;
  const listPosition=history.state?.listPosition;
  navActive(!page?'painel':['painel','inventario','precos'].includes(page)?page:'inicio');
  const previous=current;
  current=null;
  pieces.sort((a,b)=>b.updated.localeCompare(a.updated));
  if(!page||page==='painel')dashboard(pieces,business);
  else if(page==='inventario')inventory();
  else if(page==='precos'){
    if(id)current=pieces.find(item=>item.id===id)||(previous?.id===id?previous:null);
    if(current&&blocked(current))return openEditor(current);
    prices(current||priceOnly);
  }
  else if(page==='exemplo'&&previous?.example===id)openEditor(previous);
  else if(page==='exemplo')demo(id);
  else if(page==='anuncio'&&pieces.some(item=>item.id===id))present(pieces.find(item=>item.id===id),restore);
  else if(page==='peca') openEditor(pieces.find(item=>item.id===id)||(previous?.id===id?previous:fresh()));
  else home();
  if(savedError)root.insertAdjacentHTML('afterbegin','<div class="warn">'+esc(savedError)+' '+button('reload','Voltar a ligar')+'</div>');
  if(restore&&restore.id===current?.id){
    if(restore.picked&&$('#gallery')&&current.photos.includes(restore.picked)){
      selected=restore.picked;renderGallery();
    }
    $('[data-act=study],[data-act=prices]')?.focus({preventScroll:true});
    window.scrollTo(0,restore.y);
  }else if(listPosition){
    const trigger=$$('[data-piece]',root).find(b=>b.dataset.piece===listPosition.id);
    window.scrollTo(0,listPosition.y);
    trigger?.focus({preventScroll:true});
  }else window.scrollTo(0,0);
}
async function addPhotos(files){
  if(!files.length||uploading)return;
  if(!current||current.example)openEditor(fresh());
  const item=current;
  uploading=true;
  holdUploads=new Promise(resolve=>{releaseUploads=resolve;});
  const errors=[];
  const oldCover=item.cover;
  const uploaded=[];
  let added=0;
  try{
    for(const [index,file] of files.entries()){
      toast('A guardar foto '+(index+1)+' de '+files.length+'…');
      try{
        const blob=await photoFile(file);
        const id=crypto.randomUUID();
        await api(photoUrl(item,id),'PUT',blob);
        item.photos.push(id);
        uploaded.push({id,blob});
        item.reviewed=false;
        item.cover??=id;
        added++;
        if(current===item&&$('#gallery')){
          if(!oldCover)selected=item.cover;
          renderGallery();
        }
      }catch(error){errors.push(error.message);}
    }
  }finally{
    releaseUploads();
    holdUploads=Promise.resolve();
    uploading=false;
  }
  if(added){
    await save(item);
    if(item.error) return;
    const previous=scans.get(item);
    const batch=previous?.running?item.photos.filter(id=>id!==item.alternative).map(id=>uploaded.find(p=>p.id===id)||{id}):uploaded;
    void scan(item,batch);
  }
  toast(errors.length?errors.length+' por guardar. '+errors[0]:(added===1?'Foto guardada.':added+' fotos guardadas.'));
}
async function labelScan(){
  const item=current;
  const photo=selected;
  const d=dialog('Ler etiqueta','<p id="reading">A abrir a imagem…</p>');
  const reading=$('#reading');
  try{
    const response=await fetch(photoUrl(item,photo));
    if(!response.ok)throw new Error('Foto indisponível.');
    const data=await readText(await response.blob(),p=>reading.textContent='A ler a etiqueta… '+Math.round(p*100)+'%');
    if(!d.open||!reading.isConnected||item!==current)return;
    const cols=[['brand','Marca'],['size','Tamanho'],['material','Material']];
    dialog('Rever etiqueta','<p>Confirma os valores antes de atualizar a ficha.</p><div class="fields">'+
      cols.map(([k,label])=>field(k,label,data[k]||item.fields[k],'Por confirmar')).join('')+'</div>'+
      '<details class="block"><summary>Texto lido</summary><p style="white-space:pre-wrap">'+esc(data.text||'Nenhum texto detetado.')+'</p></details>'+
      '<div class="actions">'+button('close','Cancelar')+button('applyLabel','Aplicar à peça','check','dark')+'</div>');
    $('[data-act=applyLabel]').onclick=()=>{
      for(const input of $$('input',d))item.fields[input.name]=input.value.trim();
      delete item.query;
      if(item.draft)item.stale=true;
      item.reviewed=false;
      d.close();save(item);openEditor(item);
    };
  }catch{reading.textContent='A leitura falhou. Experimenta uma foto mais nítida da etiqueta.';}
}
function help(){
  dialog('Como usar o Acervo','<p>No Inventário, usa Gerir para registar a compra, o local, as despesas e a venda. As vendas contam desde o estado Vendido, pela data e pelo preço finais. Enviado e Concluído mantêm a mesma venda.</p><p>O painel desconta o custo de compra e as despesas registadas por peça. O stock é atual, inclui reservas e soma apenas os valores conhecidos. O tempo médio usa as datas de compra e venda disponíveis.</p><p>Em Preços podes comparar anúncios antes de fotografar. Abre a pesquisa na Vinted e traz uma captura ou o texto dos resultados. A mediana usa apenas os preços que adicionares.</p>'+
    '<p>Carrega a foto da peça inteira primeiro e junta uma etiqueta nítida. O Acervo procura referências e lê o texto mais visível. Se não encontrar o nome, tenta reconhecer a primeira imagem. Confirma sempre a sugestão, o estado e o preço. Em Editar ficha, usa Analisar fotos para repetir.</p>'+
    '<p>O título e a descrição podem ser escritos pela IA local neste computador. A melhoria de fotografias corrige luz, enquadramento e, quando o fundo é uniforme, um fundo claro. A fotografia original permanece no inventário. Confirma sempre o texto e as fotos antes de publicar.</p>'+
    '<p>'+(local?'Nesta cópia local, o inventário fica neste computador.':'O teu inventário e as fotos ficam no alojamento privado do Acervo, acessível com a tua conta.')+' A leitura de texto e a melhoria de fotografias correm no navegador. Podes exportar uma cópia no Inventário.</p>'+
    '<p class="small">As imagens de exemplo são ilustrações geradas. A Vinted exige fotos próprias do artigo real. <a href="https://www.vinted.pt/help/1120-sprzedaz-komercyjna" rel="noopener noreferrer" target="_blank">Regras de venda comercial</a>.</p>'+
    '<div class="actions">'+button('close','Fechar','','dark')+'</div>');
}
async function action(key){
  const item=current;
  const d=$('#dialog');
  switch(key){
    case 'show':if(!blocked(item))present(item);break;
    case 'close':d.close();break;
    case 'manual':openEditor(fresh());break;
    case 'upload':$('#files').click();break;
    case 'camera':$('#camera').click();break;

    case 'cover':if(!included(item).includes(selected))return toast('A foto é privada.');item.reviewed=false;item.cover=selected;save(item);renderGallery();renderDraft();break;
    case 'moveLeft':case 'moveRight':{
      const next=moveVisiblePhoto(item.photos,selected,key==='moveLeft'?-1:1,item.alternative);
      if(next.join()===item.photos.join())return;
      item.photos=next;item.reviewed=false;save(item);renderGallery();scanPanel(item);renderDraft();break;
    }
    case 'zoom':dialog('Fotografia','<img alt="Foto selecionada" src="'+photoUrl(item,selected)+'">');break;
    case 'draftJump':$('#draft').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});break;
    case 'stopScan':stopScan(item);break;
    case 'rescan':void scan(item,item.photos.filter(id=>id!==item.alternative).map(id=>({id})));break;
    case 'removePhoto':
      dialog('Retirar fotografia?','<p>Esta fotografia será removida da ficha e do ZIP.</p><div class="actions">'+button('close','Cancelar')+button('confirmPhoto','Retirar fotografia','trash-2','accent')+'</div>');
      break;
    case 'confirmPhoto':
      d.close();
      stopScan(item);
      item.photos=item.photos.filter(id=>id!==selected);
      if(selected===item.cover)item.cover=included(item)[0]||null;
      if(selected===item.original)delete item.original;
      if(selected===item.alternative)delete item.alternative;
      item.reviewed=false;
      selected=item.cover||item.photos[0];
      save(item);renderGallery();scanPanel(item);renderDraft();break;
    case 'downloadPhoto':{
      const response=await fetch(photoUrl(item,selected));
      if(!response.ok)throw new Error('Foto indisponível.');
      const blob=await response.blob();
      download(blob,named(item)+'.'+blob.type.split('/')[1]);break;
    }
    case 'ocr':await labelScan();break;
    case 'retouch':{
      const id=await retouchItem(item,selected);
      if(id){selected=id;renderGallery();scanPanel(item);}
      break;
    }
    case 'prices':if(!blocked(item))compareItem(item,{picked:selected});break;
    case 'backEditor':returnToItem(item);break;
    case 'generate':await generate();break;
    case 'replace':d.close();await generate(true);break;
    case 'review':
      if(blocked(item))return;
      if(item.reviewed){item.reviewed=false;save(item);renderDraft();break;}
      if(reviewPending(item)){present(item,{tab:'review'});return;}
      if(!included(item).length||!(Number(item.fields.price)>0))return toast('Adiciona uma foto e define o preço da peça.');
      if(item.stale)return toast('Atualiza o rascunho depois de alterares a ficha.');
      if(!item.draft.title.trim()||!item.draft.description.trim())return toast('Completa o título e a descrição.');
      item.reviewed=!item.reviewed;save(item);renderDraft();break;
    case 'copyTitle':case 'copyBody':case 'copyAll':
      if(blocked(item))return;
      await copy(key==='copyTitle'?item.draft.title:key==='copyBody'?item.draft.description:
        [item.draft.title,item.draft.description,item.fields.price&&euro(item.fields.price)].filter(Boolean).join('\n\n'));
      break;
    case 'removePiece':
      dialog('Eliminar peça?','<p>Esta ação elimina a ficha, as fotos e o rascunho de «'+esc(named(item))+'».</p><div class="actions">'+button('close','Cancelar')+button('deleteConfirmed','Eliminar peça','trash-2','accent')+'</div>');break;
    case 'deleteConfirmed':
      if(uploading)return toast('Aguarda que as fotos terminem de carregar.');
      stopScan(item);d.close();await flush();
      if(item.revision)await api('/api/items/'+item.id+'?revision='+item.revision,'DELETE');
      pieces=pieces.filter(i=>i!==item);
      location.hash='#inventario';break;
    case 'export':await exportAll();break;
    case 'exportSales':
      await flush();
      download(new Blob([salesCsv(pieces)],{type:'text/csv;charset=utf-8'}),'acervo-vendas-'+new Date().toISOString().slice(0,10)+'.csv');
      toast('Vendas exportadas.');
      break;
    case 'import':$('#import').click();break;
    case 'reload':location.reload();break;
  }
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');
  if(!b)return;
  try{
    if(b.hasAttribute('data-new')){await flush();openEditor(fresh());}
    if(b.dataset.manage){
      await flush();
      const item=pieces.find(i=>i.id===b.dataset.manage);
      if(scans.get(item)?.running)stopScan(item);
      if(!item||item.error||uploading)return toast('Aguarda que a ficha fique guardada.');
      manage(item,business);
    }
    if(b.dataset.example)demo(b.dataset.example);
    if(b.dataset.piece)present(pieces.find(i=>i.id===b.dataset.piece));
    if(b.dataset.photo){selected=b.dataset.photo;renderGallery();}
    if(b.dataset.act)await action(b.dataset.act);
  }catch(err){toast(err.message);}
});
for(const input of [$('#files'),$('#camera')])input.onchange=()=>{
  const files=[...input.files];input.value='';addPhotos(files);
};
$('#info').onclick=help;
$('#dialog').addEventListener('close',()=>{if(!$('#dialog').open)$('#dialog').replaceChildren();});
window.addEventListener('hashchange',route);
history.scrollRestoration='manual';
$('#privacy').innerHTML=icon('lock-keyhole')+(local?'Inventário local':'Espaço privado');
async function load(){
  try{
    const [data,features]=await Promise.all([api('/api/items'),api('/api/config')]);
    pieces=data;
    Object.assign(config,features);
    if(!config.ai)await refreshAi();
  }catch(error){savedError=error.message;}
  await route();
}
load();
async function exportAll(){
  await flush();
  if(!pieces.length)return toast('Ainda não há peças para exportar.');
  const records=[];
  for(const item of pieces) {
    const photos=[];
    for (const id of [...item.photos,...(item.receipts||[])]) {
      const response=await fetch(photoUrl(item,id));
      if(!response.ok)throw new Error('Uma foto não ficou disponível. Tenta novamente.');
      const blob=await response.blob();
      const url=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.onerror=()=>reject(reader.error);
        reader.readAsDataURL(blob);
      });
      photos.push({id,url,receipt:item.receipts?.includes(id)||false});
    }
    records.push({...item,photos});
  }
  download(new Blob([JSON.stringify({acervo:1,records})],{type:'application/json'}),'acervo-'+new Date().toISOString().slice(0,10)+'.json');
  toast('Cópia com fotos e rascunhos preparada.');
}
$('#import').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  try{
    const pack=JSON.parse(await file.text());
    if(pack.acervo!==1||!Array.isArray(pack.records))throw new Error('Cópia inválida.');
    let n=0;
    for(const entry of pack.records){
      if(pieces.some(item=>item.id===entry.id))continue;
      if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(entry.id)||!Array.isArray(entry.photos))throw new Error('Identificador inválido.');
      const item={...fresh(),id:entry.id,fields:{},comparables:[],reviewed:!!entry.reviewed,stale:!!entry.stale};
      for(const field of ['name','model','category','brand','size','color','material','condition','eligibility','details','cost','price','retail','stage','boughtOn','soldOn','sale','fees','minimum','supplier','location','sku','listingUrl'])
        item.fields[field]=String(entry.fields?.[field]||'');
      item.fields.listingUrl=listingUrl(item.fields.listingUrl);
      if(entry.draft)item.draft={title:String(entry.draft.title||''),description:String(entry.draft.description||'')};
      if(Array.isArray(entry.comparables))item.comparables=entry.comparables.slice(0,80).filter(r=>r&&typeof r==='object');
      item.receipts=[];
      item.history=Array.isArray(entry.history)?entry.history.slice(-250).filter(h=>h&&typeof h.when==='string'&&typeof h.stage==='string'):[];
      item.checks=Array.isArray(entry.checks)?entry.checks.map(c=>({text:String(c.text),hint:String(c.hint||''),done:!!c.done})):[];
      item.note=String(entry.note||'');
      item.sources=Array.isArray(entry.sources)?entry.sources.filter(r=>r?.url):[];
      item.privatePhotos=[];item.protectedPhotos=[];item.labels={};
      for(const photo of entry.photos) {
        if(!/^data:image\/(jpeg|png|webp);base64,/.test(photo.url))throw new Error('Fotografia inválida.');
        const blob=await photoFile(await (await fetch(photo.url)).blob());
        const id=crypto.randomUUID();
        await api(photoUrl(item,id),'PUT',blob);
        item.photos.push(id);
        if(photo.receipt){item.photos.pop();item.receipts.push(id);continue;}
        if(photo.id===entry.cover)item.cover=id;
        if(entry.privatePhotos?.includes(photo.id))item.privatePhotos.push(id);
        if(entry.protectedPhotos?.includes(photo.id))item.protectedPhotos.push(id);
        if(photo.id===entry.alternative)item.alternative=id;
        if(photo.id===entry.original)item.original=id;
        if(entry.labels?.[photo.id])item.labels[id]=String(entry.labels[photo.id]);
      }
      item.cover??=item.photos[0]??null;
      await save(item);
      if(item.error)throw new Error(item.error);
      n++;
    }
    inventory();
    toast(n+' peças importadas. As peças já existentes foram preservadas.');
  }catch(err){toast('Não foi possível concluir a importação. '+err.message);}
};
