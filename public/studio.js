import { $, $$, icon, button, iconButton, escape as esc, euro, dialog, toast, copy, download } from './ui.js';
import { listingUrl, market, moveVisiblePhoto, reviewList, reviewPending } from './engine.js';
import { makeZip } from './export.js';

export function included(item) {
  const available=item.photos.filter(id=>!item.privatePhotos?.includes(id) &&
    !item.protectedPhotos?.includes(id) && id!==item.alternative);
  return available.includes(item.cover)?[item.cover,...available.filter(id=>id!==item.cover)]:available;
}

function source(url) {
  try {
    const link=new URL(url);
    if(link.protocol==='https:' && !link.username && !link.password)return esc(link.href);
  } catch {}
  return '';
}

export function studio(item, controls) {
  const {root,src,change,save,edit,blocked,showSave,compare}=controls;
  const f=item.fields, d=item.draft;
  if(!item.checks?.length)item.checks=reviewList(item.checks);
  const visible=()=>item.photos.filter(id=>id!==item.alternative);
  let photos=visible();
  let picked=photos.includes(item.cover)?item.cover:photos[0];
  const restore=controls.restore;
  if(item.photos.includes(restore?.picked))picked=restore.picked;
  let tab=restore?.tab||'text';
  const live=()=>root.querySelector('#showcase')===frame;
  const label=id=>item.labels?.[id]||'Fotografia '+(photos.indexOf(id)+1);
  root.innerHTML=`<article id="showcase">
    <div class="trail spread"><div class="row"><a href="${controls.origin.href}">${esc(controls.origin.label)}</a>${icon('chevron-right')}<span>Preparar anúncio</span></div><span id="saveState"></span></div>
    <div class="desk">
      <section id="album" aria-label="Fotografias"></section>
      <section class="listing">
        <h1>${esc(f.name||'Peça sem nome')}</h1>
        <div class="spread"><span class="small">${esc([f.brand||f.category,f.color,f.size].filter(Boolean).join(' · '))}</span>
        <span class="state" id="state" role="status"></span></div>
        <div class="offer"><strong>${f.price?euro(f.price):'Sem preço'}</strong>
        <span>${esc(f.condition||'Estado por definir')}</span>
        ${button('editDetails','Editar ficha','pen-line','ghost')}</div>
        <div id="views" class="viewTabs" role="group" aria-label="Preparar anúncio"></div>
        <div id="contents"></div>
        <details class="publishedLink" ${listingUrl(f.listingUrl)?'open':''}>
          <summary>Link do anúncio publicado${icon('chevron-down')}</summary>
          <input id="listingUrl" aria-label="Link do anúncio na Vinted" name="listingUrl" type="url" inputmode="url" autocomplete="off" placeholder="https://www.vinted.pt/items/…" value="${esc(listingUrl(f.listingUrl))}">
          <p class="small"><a id="published" target="_blank" rel="noopener noreferrer" ${listingUrl(f.listingUrl)?'href="'+esc(listingUrl(f.listingUrl))+'"':'hidden'}>Abrir anúncio publicado</a></p>
        </details>
      </section>
    </div>
  </article>`;
  const frame=$('#showcase');
  const album=$('#album');
  function photo(){
    const focused=album.contains(document.activeElement)?document.activeElement.dataset:null;
    if(!picked){album.innerHTML='<div class="empty panel">'+icon('images','large')+button('editDetails','Adicionar fotografias','plus')+'</div>';return;}
    const alt=picked===item.alternative;
    const keep=included(item).includes(picked);
    const cover=keep&&picked===item.cover;
    const index=photos.indexOf(picked);
    const scroll=$('.strip',album)?.scrollLeft||0;
    album.innerHTML=`<div class="print">
      <img class="mainShot" src="${src(picked)}" alt="${esc(label(picked))}">
      <div class="photoTag">${icon(cover?'star':keep?'check':'lock-keyhole')}${cover?'Capa':keep?'Selecionada':alt?'Edição privada':'Privada'}</div>
      ${iconButton('full','Ampliar foto','maximize-2')}
      <div class="photoCaption"><span>${esc(label(picked))}</span><span>${alt?'IA':(index+1)+' / '+photos.length}</span></div>
    </div>
    <div class="strip" ${photos.length<2&&!alt?'hidden':''}>${photos.map(id=>`<button data-pick="${id}" aria-label="Ver ${esc(label(id))}" aria-pressed="${id===picked}"><img alt="" src="${src(id)}">${included(item).includes(id)?'':'<span>'+icon('lock-keyhole')+'</span>'}</button>`).join('')}</div>
    <div class="tools">${photos.length>1&&!alt?iconButton('moveLeft','Mover foto para a esquerda','chevron-left')+iconButton('moveRight','Mover foto para a direita','chevron-right'):''}${!alt&&!cover&&!item.protectedPhotos?.includes(picked)?button('toggle',keep?'Retirar do ZIP':'Incluir no ZIP',keep?'check':'plus','ghost'):''}
      ${!alt&&!cover&&keep?button('choose','Tornar capa','star','ghost'):''}
      ${!alt?button('retouch','Melhorar foto','sun','ghost'):''}
      ${item.alternative&&item.photos.includes(item.alternative)?button('variant',alt?'Ver original':'Ver edição','images','ghost'):''}
      ${iconButton('single','Descarregar foto','download')}</div>
      ${alt?'<p class="note">Estudo de luz gerado por IA. Alguns detalhes mudaram. Só para comparação privada.</p>':''}`;
    if(photos.length>1&&!alt){
      $('[data-act=moveLeft]',album).disabled=index===0;
      $('[data-act=moveRight]',album).disabled=index===photos.length-1;
    }
    $('.strip',album).scrollLeft=scroll;
    for(const b of $$('[data-pick]',album))b.onclick=()=>{picked=b.dataset.pick;photo();};
    const selected=$('[data-pick][aria-pressed=true]',album);
    if(focused){
      const control=focused.act&&$(`[data-act="${focused.act}"]`,album);
      (control&&!control.disabled?control:selected)?.focus({preventScroll:true});
    }
    if(selected && (focused || restore)){
      const strip=$('.strip',album);
      const bounds=selected.getBoundingClientRect(), track=strip.getBoundingClientRect();
      if(bounds.left<track.left||bounds.right>track.right)strip.scrollLeft+=bounds.left-track.left-5;
    }
  }
  function status(){
    const focus=document.activeElement.dataset.view;
    const remaining=(item.checks||[]).filter(c=>!c.done).length;
    $('#state').innerHTML=icon(item.reviewed?'circle-check':'file-text')+(item.reviewed?'Revisto':'Rascunho');
    $('#views').innerHTML=[['text','Anúncio'],['market','Preços'],['review','Revisão']].map(([key,title])=>
      '<button data-view="'+key+'" aria-pressed="'+(key===tab)+'">'+title+(key==='review'&&remaining?'<b>'+remaining+'</b>':'')+'</button>').join('');
    for(const b of $$('[data-view]'))b.onclick=()=>{tab=b.dataset.view;draw();};
    if(focus)$(`[data-view="${tab}"]`).focus({preventScroll:true});
  }
  function draw(){
    status();
    const area=$('#contents');
    const info=market(f,item.comparables);
    if(tab==='market'){
      area.innerHTML=`<div class="spread marketHead"><div><small>Mediana dos anúncios</small><h2>${info.count?euro(info.median):'Sem dados'}</h2></div>
        ${button('study','Comparar preços','chart-no-axes-column')}</div>
        ${info.closeCount&&info.closeCount!==info.count?'<p class="small">Mediana próxima · '+info.closeCount+(info.closeCount===1?' anúncio':' anúncios')+' · '+euro(info.closeMedian)+' ('+euro(info.closeLow)+' – '+euro(info.closeHigh)+')</p>':''}
        ${info.items.map(c=>`<div class="ref"><span>${c.url?'<a target="_blank" rel="noreferrer" href="'+esc(c.url)+'">'+esc(c.title||'Ver anúncio')+'</a>':esc(c.title||'Preço manual')}</span><strong>${euro(c.price)}</strong></div>`).join('')}
        <p class="small">Preços apresentados, sem portes nem proteção. O valor final negociado pode ser diferente.</p>
        ${(item.sources||[]).map(r=>source(r.url)?'<a class="source" href="'+source(r.url)+'" target="_blank" rel="noreferrer">'+esc(r.label)+'</a>':'').join('')}`;
      return;
    }
    if(tab==='review'){
      const completed=item.checks.filter(c=>c.done).length;
      area.innerHTML=`<div class="spread"><h2>Antes de publicar</h2><span class="small" role="status">${completed} de ${item.checks.length}</span></div>${item.note?'<p class="note">'+esc(item.note)+'</p>':''}
        ${(item.checks||[]).map((c,i)=>`<label class="verify"><input type="checkbox" data-check="${i}" ${c.done?'checked':''}>${esc(c.text)}</label>`).join('')}
        <p class="small">${included(item).length} fotos no ZIP. As fotos privadas ficam no teu inventário.</p>
        ${item.stale?'<p class="warn">A ficha mudou. Atualiza o rascunho em Editar ficha.</p>':''}
        <div class="actions">${button('approve',item.reviewed?'Reabrir revisão':'Marcar como revisto','check',item.reviewed?'ghost':'dark')}
        ${item.reviewed&&!blocked(item)?button('kit','Descarregar ZIP','download','dark')+'<a class="btn" target="_blank" rel="noreferrer" href="https://www.vinted.pt/items/new">Abrir Vinted</a>':''}</div>`;
      for(const check of $$('[data-check]'))check.onchange=()=>{
        item.checks[+check.dataset.check].done=check.checked;item.reviewed=false;change(item);draw();
        $(`[data-check="${check.dataset.check}"]`).focus({preventScroll:true});
      };
      return;
    }
    area.innerHTML=`<div class="draftLine"><label for="listingTitle">Título</label>${button('titleCopy','Copiar','copy','ghost')}</div>
      <input id="listingTitle" value="${esc(d.title)}">
      <div class="draftLine"><label for="listingBody">Descrição</label>${button('bodyCopy','Copiar','copy','ghost')}</div>
      <textarea id="listingBody" rows="6">${esc(d.description)}</textarea>
      <p class="small">${controls.ai?.ready?'Texto preparado com IA local. Revê-o antes de publicar.':'Texto factual a partir da ficha. A IA local entra quando o modelo estiver pronto.'}</p>
      <div class="actions">${button('rewrite','Reescrever com IA','refresh-cw','ghost')}</div>
      <div id="caution"></div>
      <div class="exportBar">${button('kit','Descarregar ZIP','download','dark')}${button('allCopy','Copiar tudo','copy')}</div>
      <div class="included">${icon('images')}${included(item).length} fotos e texto · ${item.photos.length-included(item).length} privadas fora do ZIP</div>`;
    function notice(){
      const notes=$('#caution');
      const pending=(item.checks||[]).find(c=>!c.done);
      notes.innerHTML=blocked(item)?'<div class="warn">Só inventário. Revê a autenticidade da peça.</div>':
        item.stale?'<div class="warn">A ficha mudou. Revê o texto em Editar ficha.</div>':
        pending?'<button class="attention" data-act="verify">'+icon('circle-alert')+'<span>'+esc(pending.hint||pending.text)+'</span>'+icon('chevron-right')+'</button>':'';
      for(const b of $$('button:not(.attention)',area)) b.disabled=blocked(item);
    }
    notice();
    for(const el of $$('input,textarea',area)){
      el.oninput=()=>{
        delete item.autoText;
        d.title=$('#listingTitle').value;d.description=$('#listingBody').value;
        item.reviewed=false;change(item);status();notice();
      };
    }
  }
  const getBlob=async id=>{
    const response=await fetch(src(id));
    if(!response.ok)throw Error('Falhou a leitura de uma fotografia. Tenta novamente.');
    const blob=await response.blob();
    if(!['image/png','image/jpeg','image/webp'].includes(blob.type))throw Error('Formato de fotografia inválido.');
    return blob;
  };
  const fullText=()=>[d.title,d.description,f.price&&euro(f.price)].filter(Boolean).join('\n\n');
  async function zip(b){
    const ids=included(item);
    if(!ids.length||ids.length>20) return toast('Seleciona entre 1 e 20 fotos.');
    if(!d.title.trim()||!d.description.trim())return toast('Completa o título e a descrição.');
    const original=b.innerHTML;
    b.disabled=true;
    try{
      const files=[{name:item.reviewed?'anuncio.txt':'rascunho.txt',blob:new Blob([fullText()],{type:'text/plain;charset=utf-8'})}];
      for(const [i,id] of ids.entries()){
        b.textContent='A preparar '+(i+1)+' de '+ids.length;
        const blob=await getBlob(id);
        files.push({name:String(i+1).padStart(2,'0')+(i===0?'-capa':'')+'.'+blob.type.split('/')[1],blob});
      }
      if(!live()||!b.isConnected||blocked(item)||ids.join()!==included(item).join()||await files[0].blob.text()!==fullText())return toast('A seleção mudou. Volta a exportar.');
      download(await makeZip(files),(item.reviewed?'Anúncio':'Rascunho')+' - '+f.name+'.zip');
      toast('ZIP com '+ids.length+' fotos e texto preparado.');
    }finally{b.innerHTML=original;b.disabled=blocked(item);}
  }
  frame.onclick=async event=>{
    const b=event.target.closest('button[data-act]');
    if(!b)return;
    event.stopPropagation();
    const key=b.dataset.act;
    try {
      if(blocked(item)&&['allCopy','titleCopy','bodyCopy','kit','approve','study'].includes(key))return;
      switch(key){
        case 'editDetails': edit();break;
        case 'study': compare(tab,picked);break;
        case 'verify': tab='review';draw();$('[data-view=review]').focus();break;
        case 'approve':
          if(!item.reviewed&&(reviewPending(item)||item.stale||!d.title.trim()||!d.description.trim()||!included(item).length||!(Number(f.price)>0)))return toast('Confirma a revisão, o preço, as fotografias e o texto.');
          item.reviewed=!item.reviewed;save(item);draw();$('[data-act=approve]').focus({preventScroll:true});break;
        case 'titleCopy': await copy(d.title);break;
        case 'bodyCopy': await copy(d.description);break;
        case 'allCopy': await copy(fullText());break;
        case 'kit': await zip(b);break;
        case 'full': dialog(label(picked),'<img src="'+src(picked)+'" alt="Foto ampliada">');break;
        case 'variant': picked=picked===item.alternative?(item.original||item.cover):item.alternative;photo();break;
        case 'single': {
          const blob=await getBlob(picked);
          download(blob,label(picked)+'.'+blob.type.split('/')[1]);break;
        }
        case 'choose': item.cover=picked;item.reviewed=false;save(item);photo();draw();break;
        case 'retouch': {
          const id=await controls.retouch?.(picked);
          if(id){picked=id;photos=visible();photo();draw();}
          break;
        }
        case 'rewrite': {
          await controls.rewrite?.();
          draw();
          break;
        }
        case 'moveLeft':case 'moveRight':{
          const next=moveVisiblePhoto(item.photos,picked,key==='moveLeft'?-1:1,item.alternative);
          if(next.join()===item.photos.join())return;
          item.photos=next;photos=visible();item.reviewed=false;save(item);photo();draw();break;
        }
        case 'toggle':
          if(item.protectedPhotos?.includes(picked))return toast('Esta foto contém dados privados e fica fora do ZIP.');
          item.privatePhotos=included(item).includes(picked)?[...(item.privatePhotos||[]),picked]:item.privatePhotos.filter(id=>id!==picked);
          item.reviewed=false;save(item);photo();draw();break;
      }
    }catch(error){toast(error.message);}
  };
  photo();draw();showSave(item);window.scrollTo(0,0);
  const listingField=$('#listingUrl');
  if(listingField)listingField.onchange=()=>{
    const next=listingUrl(listingField.value.trim());
    if(listingField.value.trim()&&!next){toast('Indica um URL de anúncio da Vinted.');listingField.value=listingUrl(f.listingUrl);return;}
    f.listingUrl=next;change(item);
    const link=$('#published');
    link.hidden=!next;
    if(next)link.href=next;else link.removeAttribute('href');
  };
}
