import {studio,included} from './studio.js';
import { $, $$, icon, button, iconButton, escape as esc, euro, field, select, dialog, toast, api, copy, download } from './ui.js';
import { draft, flagged } from './engine.js';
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
const config={web:false};
let pieces=[];
let current=null;
let selected=null;
let priceOnly={fields:{},comparables:[]};
let uploading=false;
let filter='Todas';
let search='';
let savedError='';
const pending=new Map();
const timers=new Map();
const fresh=()=>({id:crypto.randomUUID(),revision:0,photos:[],cover:null,fields:{},comparables:[],updated:new Date().toISOString()});
const blocked=item=>item.fields.eligibility==='private'||flagged({...item.fields,...item.draft});
const statusOf=item=>blocked(item)?'Só inventário':item.reviewed?'Revista':item.draft?'Rascunho':'Em preparação';
const photoUrl=(item,id)=>item.example?'/img/'+item.fields.img+'.webp':'/api/photos/'+item.id+'/'+id;
const named=item=>item.fields.name?.trim()||'Peça sem nome';
const targets={
  home:'#inicio',
  inventory:'#inventario',
  prices:'#precos'
};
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
function hero(){
  return '<section class="hero" id="drop">'+
    '<div class="copy"><h1>Nova <em>peça</em></h1><p>Adiciona as fotos de uma peça para preparar o anúncio e comparar preços na Vinted.</p>'+
    '<div class="actions">'+button('upload','Adicionar fotos','image-plus','dark')+button('startPrice','Ver preços primeiro','','ghost')+'</div></div>'+
    '<div class="stack" aria-hidden="true"><img src="/img/jeans.webp" alt=""><img src="/img/shoes.webp" alt=""><img src="/img/jacket.webp" alt=""></div></section>';
}
function exampleSection(){
  return '<section class="section"><div class="spread"><h2>Explorar exemplos</h2><span class="small">Experimenta sem alterar o inventário</span></div><div class="examples">'+
    examples.map(f=>'<button class="example" data-example="'+f.img+'"><img src="/img/'+f.img+'.webp" alt=""><span><strong>'+esc(f.name)+'</strong><small>'+esc(f.size)+' · '+esc(f.condition)+'</small></span>'+icon('chevron-right')+'</button>').join('')+'</div></section>';
}
function card(item){
  const f=item.fields;
  return '<button class="item" data-piece="'+item.id+'">'+
    (item.cover?'<img loading="lazy" src="'+photoUrl(item,item.cover)+'" alt="">':'<div class="placeholder">'+icon('shirt')+'</div>')+
    '<span class="stamp">'+esc(item.error?'Por guardar':statusOf(item))+'</span><strong>'+esc(named(item))+'</strong><small>'+
    esc([f.brand,f.size,f.price&&euro(f.price)].filter(Boolean).join(' · ')||'Completar dados')+'</small></button>';
}
function wireDrop(){
  const area=$('#drop');
  if(!area)return;
  area.ondragover=e=>{e.preventDefault();area.classList.add('drop');};
  area.ondragleave=()=>area.classList.remove('drop');
  area.ondrop=e=>{e.preventDefault();area.classList.remove('drop');addPhotos([...e.dataTransfer.files]);};
}
function present(item){
  if(!item?.draft||blocked(item))return openEditor(item);
  current=item;
  navActive('inicio');
  const hash='#anuncio/'+item.id;
  if(location.hash!==hash)history[location.hash==='#inicio'||!location.hash?'replaceState':'pushState'](null,'',hash);
  studio(item,{root,src:id=>photoUrl(item,id),change,save,edit:()=>openEditor(item),blocked,showSave,compare:async()=>{await flush();prices(item);}});
}
function home(){
  if(pieces[0]?.draft&&!blocked(pieces[0]))return present(pieces[0]);
  root.innerHTML=hero()+(pieces.length?'<section class="section"><div class="spread"><h2>Peças recentes</h2><a class="link" href="#inventario">Ver inventário</a></div><div class="tiles">'+pieces.slice(0,4).map(card).join('')+'</div></section>':exampleSection());
  wireDrop();
}
function inventory(){
  const states=['Todas','Em preparação','Rascunho','Revista','Só inventário'];
  root.innerHTML='<div class="spread topline"><h1>Inventário</h1><div class="search">'+icon('search')+'<input id="find" placeholder="Procurar peças" aria-label="Procurar peças" value="'+esc(search)+'"></div></div>'+
    '<div class="filters">'+states.map(s=>'<button data-state="'+s+'">'+s+'</button>').join('')+'</div><div id="results"></div>'+
    '<div class="toolbar">'+button('export','Exportar inventário','download','ghost')+button('import','Importar cópia','upload','ghost')+'</div>';
  function draw(){
    const match=pieces.filter(i=>(filter==='Todas'||statusOf(i)===filter)&&[named(i),i.fields.brand,i.fields.size,i.fields.color].join(' ').toLowerCase().includes(search.toLowerCase().trim()));
    $('#results').innerHTML=match.length?'<div class="tiles">'+match.map(card).join('')+'</div>':
      '<div class="panel empty">'+icon('package-open','large')+'<h2>'+(pieces.length?'Sem resultados':'Ainda sem peças')+'</h2>'+
      (pieces.length?button('reset','Limpar filtros'):button('manual','Nova peça','plus','dark'))+'</div>';
    for(const b of $$('[data-state]')) {
      b.classList.toggle('active',b.dataset.state===filter);
      b.setAttribute('aria-pressed',String(b.dataset.state===filter));
      b.onclick=()=>{filter=b.dataset.state;draw();};
    }
  }
  $('#find').oninput=e=>{search=e.target.value;draw();};
  draw();
}
function openEditor(item){
  current=item;
  selected=item.cover||item.photos[0];
  const hash=item.example?'#exemplo/'+item.example:'#peca/'+item.id;
  if(location.hash!==hash)history[location.hash==='#inicio'||!location.hash?'replaceState':'pushState'](null,'',hash);
  navActive('inicio');
  const f=item.fields;
  root.innerHTML='<div class="spread topline"><a href="'+(item.example?'#inicio':'#inventario')+'" class="row small">'+icon('chevron-left')+(item.example?'Exemplos':'Inventário')+'</a><span id="saveState" class="small"></span></div>'+
    '<h1 class="editorTitle" id="heading">'+esc(f.name||'Nova peça')+'</h1>'+
    '<div class="editor"><section id="gallery"></section><div>'+
    '<section><div class="spread topline"><h3>Dados da peça</h3>'+button('prices','Comparar preços','chart-no-axes-column','ghost')+'</div>'+
    '<form class="fields" id="details"><div class="full">'+field('name','Peça e modelo',f.name,'Ex. Casaco bomber','text','maxlength="110" required')+'</div>'+
    field('brand','Marca',f.brand,'Marca')+field('category','Categoria',f.category,'Roupa, áudio, acessórios…')+
    (f.model?field('model','Referência',f.model):field('size','Tamanho',f.size,'Se aplicável'))+
    field('color','Cor',f.color,'Ex. Azul')+(f.model?'':field('material','Material',f.material,'Se aplicável'))+conditionSelect(f.condition)+
    select('eligibility','Destino',f.eligibility||'listing',[['listing','Preparar anúncio'],['private','Só inventário']])+
    '<label class="full">Detalhes e defeitos<textarea rows="3" maxlength="1600" name="details" placeholder="Ex. 54 cm de axila a axila. Desgaste ligeiro nos punhos.">'+esc(f.details)+'</textarea></label>'+
    '<div class="full small">Reserva as réplicas e as peças de autenticidade incerta ao inventário privado.</div></form></section>'+
    '<div class="block"><div class="spread"><h3>Preço e margem</h3><span class="small" id="margin"></span></div><div class="fields" id="financial">'+
    field('cost','Custo total (€)',f.cost,'0,00','number','min="0" step="0.01"')+field('price','Preço de venda (€)',f.price,'0,00','number','min="1" max="30000" step="0.01"')+
    '</div><div id="method" class="small"></div></div><div id="restriction"></div>'+
    '<div class="toolbar" id="generateBar">'+button('generate',item.draft?'Atualizar rascunho':'Gerar rascunho','file-text','dark')+'</div>'+
    '<section id="draft"></section>'+
    (!item.example?'<div class="toolbar">'+button('removePiece','Eliminar peça','trash-2','ghost')+'</div>':'')+
    '</div></div>';
  const update=e=>{
    f[e.target.name]=e.target.value;
    if(e.target.name==='name')$('#heading').textContent=f.name||'Nova peça';
    if(['name','brand','size'].includes(e.target.name)) delete item.query;
    if(!['price','cost'].includes(e.target.name)&&item.draft) item.stale=true;
    item.reviewed=false;
    change(item);summary();renderDraft();
  };
  $('#details').oninput=update;
  $('#financial').oninput=update;
  $('#details').onsubmit=e=>{e.preventDefault();generate();};
  renderGallery();summary();renderDraft();showSave(item);
  window.scrollTo(0,0);
}
function summary(){
  const f=current.fields;
  $('#margin').textContent=f.price&&f.cost?'Margem bruta de '+euro(f.price-f.cost):'';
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
  const src=id=>photoUrl(item,id);
  const isCover=selected===item.cover;
  gallery.innerHTML=selected?
    '<div class="feature"><img src="'+src(selected)+'" alt="Foto selecionada">'+(isCover?'<span class="stamp">'+icon('star')+' Capa</span>':'')+iconButton('zoom','Ver fotografia','maximize-2')+'</div>'+
    '<div class="thumbs">'+item.photos.map((id,i)=>'<button type="button" class="'+(id===selected?'selected':'')+'" data-photo="'+id+'" aria-label="Foto '+(i+1)+'"><img alt="" src="'+src(id)+'"></button>').join('')+
    (!item.example?iconButton('upload','Adicionar fotos','plus'):'')+'</div>'+
    (item.example?'<p class="note">Exemplo com imagem ilustrativa e dados de demonstração. As alterações são temporárias.</p>':
      '<div class="actions">'+(!isCover?button('cover','Usar como capa','star'):'')+button('ocr','Ler etiqueta','scan-text')+iconButton('camera','Fotografar','camera')+iconButton('downloadPhoto','Descarregar foto','download')+iconButton('removePhoto','Retirar foto','trash-2')+'</div>'+
      '<p class="small" style="margin-top:10px">Seleciona a foto da etiqueta para ler a marca, o tamanho e o material.</p>'):
    '<div class="feature" id="drop"><div class="empty">'+icon('images','large')+'<h2>Fotografias</h2><p>Carrega todas as fotos desta peça de uma vez.</p><div class="actions">'+button('upload','Adicionar fotos','image-plus','dark')+button('camera','Fotografar','camera')+'</div></div></div>';
  if(item.example==='jacket')gallery.insertAdjacentHTML('beforeend','<p class="note">Os dois preços são de anúncios consultados em 27/12/2026. A disponibilidade e o preço podem mudar.</p>');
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
  item.draft=draft(item.fields);
  item.reviewed=false;
  item.stale=false;
  await save(item);
  if(current!==item||!$('#draft'))return;
  renderDraft();
  $('[data-act=generate]').innerHTML=icon('refresh-cw')+'Atualizar rascunho';
  $('#draft').scrollIntoView({behavior:'smooth'});
}
function prices(item){
  root.innerHTML=(item.id?'<div class="topline">'+button('backEditor','Voltar à peça','chevron-left','ghost')+'</div>':'')+
    '<h1>Comparar <em>preços</em></h1>'+pricesView(item,config);
  wireMarket(item,()=>{if(item.id)change(item);},value=>{
    const chosen=item.id?item:{...fresh(),fields:{...item.fields,name:item.query||''},comparables:[...item.comparables]};
    chosen.fields.price=value.toFixed(2);
    chosen.reviewed=false;
    if(!item.id)priceOnly={fields:{},comparables:[]};
    save(chosen);openEditor(chosen);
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
}
async function route(){
  await flush();
  const [page,id]=location.hash.slice(1).split('/');
  navActive(['inventario','precos'].includes(page)?page:'inicio');
  const previous=current;
  current=null;
  pieces.sort((a,b)=>b.updated.localeCompare(a.updated));
  if(page==='inventario')inventory();
  else if(page==='precos')prices(priceOnly);
  else if(page==='exemplo')demo(id);
  else if(page==='anuncio'&&pieces.some(item=>item.id===id))present(pieces.find(item=>item.id===id));
  else if(page==='peca') openEditor(pieces.find(item=>item.id===id)||(previous?.id===id?previous:fresh()));
  else home();
  if(savedError)root.insertAdjacentHTML('afterbegin','<div class="warn">'+esc(savedError)+' '+button('reload','Voltar a ligar')+'</div>');
  window.scrollTo(0,0);
}
async function addPhotos(files){
  if(!files.length||uploading)return;
  if(!current||current.example)openEditor(fresh());
  const item=current;
  uploading=true;
  const errors=[];
  const oldCover=item.cover;
  let added=0;
  try{
    for(const [index,file] of files.entries()){
      toast('A guardar foto '+(index+1)+' de '+files.length+'…');
      try{
        const blob=await photoFile(file);
        const id=crypto.randomUUID();
        await api(photoUrl(item,id),'PUT',blob);
        item.photos.push(id);
        item.reviewed=false;
        item.cover??=id;
        added++;
        if(current===item&&$('#gallery')){
          if(!oldCover)selected=item.cover;
          renderGallery();
        }
      }catch(error){errors.push(error.message);}
    }
    if(added){
      await save(item);
      if(item.error) return;
    }
    toast(errors.length?errors.length+' por guardar. '+errors[0]:(added===1?'Foto guardada.':added+' fotos guardadas.'));
  }finally{uploading=false;}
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
  dialog('Como usar o Acervo','<p>Em Preços podes comparar anúncios antes de fotografar. Abre a pesquisa na Vinted e traz uma captura ou o texto dos resultados. A mediana usa apenas os preços que adicionares.</p>'+
    '<p>Em Estúdio, adiciona as fotos de uma peça. Escolhe uma capa, seleciona a etiqueta e toca em Ler etiqueta. Revê os dados e gera o rascunho. Copia o título e a descrição para a Vinted.</p>'+
    '<p>'+(local?'Nesta cópia local, o inventário fica neste computador.':'O teu inventário e as fotos ficam no alojamento privado do Acervo, acessível com a tua conta.')+' A leitura de texto corre no navegador. Podes exportar uma cópia no Inventário.</p>'+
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
    case 'startPrice':location.hash=targets.prices;break;
    case 'upload':$('#files').click();break;
    case 'camera':$('#camera').click();break;
    case 'reset':search='';filter='Todas';inventory();break;
    case 'cover':if(!included(item).includes(selected))return toast('A foto é privada.');item.reviewed=false;item.cover=selected;save(item);renderGallery();break;
    case 'zoom':dialog('Fotografia','<img alt="Foto selecionada" src="'+photoUrl(item,selected)+'">');break;
    case 'removePhoto':
      item.photos=item.photos.filter(id=>id!==selected);
      if(selected===item.cover)item.cover=included(item)[0]||null;
      if(selected===item.original)delete item.original;
      if(selected===item.alternative)delete item.alternative;
      item.reviewed=false;
      selected=item.cover;
      save(item);renderGallery();break;
    case 'downloadPhoto':{
      const response=await fetch(photoUrl(item,selected));
      if(!response.ok)throw new Error('Foto indisponível.');
      const blob=await response.blob();
      download(blob,named(item)+'.'+blob.type.split('/')[1]);break;
    }
    case 'ocr':await labelScan();break;
    case 'prices':if(!blocked(item)){await flush();prices(item);}break;
    case 'backEditor':openEditor(item);break;
    case 'generate':await generate();break;
    case 'replace':d.close();await generate(true);break;
    case 'review':
      if(blocked(item))return;
      if(item.checks?.some(c=>!c.done))return toast('Abre o anúncio e conclui a revisão.');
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
      d.close();await flush();
      if(item.revision)await api('/api/items/'+item.id+'?revision='+item.revision,'DELETE');
      pieces=pieces.filter(i=>i!==item);
      location.hash=targets.inventory;break;
    case 'export':await exportAll();break;
    case 'import':$('#import').click();break;
    case 'reload':location.reload();break;
  }
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');
  if(!b)return;
  try{
    if(b.hasAttribute('data-new')){await flush();openEditor(fresh());}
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
$('#privacy').innerHTML=icon('lock-keyhole')+(local?'Inventário local':'Espaço privado');
async function load(){
  try{
    const [data,features]=await Promise.all([api('/api/items'),api('/api/config')]);
    pieces=data;
    Object.assign(config,features);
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
    for (const id of item.photos) {
      const response=await fetch(photoUrl(item,id));
      if(!response.ok)throw new Error('Uma foto não ficou disponível. Tenta novamente.');
      const blob=await response.blob();
      const url=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.onerror=()=>reject(reader.error);
        reader.readAsDataURL(blob);
      });
      photos.push({id,url});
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
      for(const field of ['name','model','category','brand','size','color','material','condition','eligibility','details','cost','price','retail'])
        item.fields[field]=String(entry.fields?.[field]||'');
      if(entry.draft)item.draft={title:String(entry.draft.title||''),description:String(entry.draft.description||'')};
      if(Array.isArray(entry.comparables))item.comparables=entry.comparables.slice(0,80).filter(r=>r&&typeof r==='object');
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
