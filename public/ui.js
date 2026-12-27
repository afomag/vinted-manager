export const $ = (selector,root=document)=>root.querySelector(selector);
export const $$ = (selector,root=document)=>[...root.querySelectorAll(selector)];
export const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const euro = n => new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'}).format(n);
export const icon = (name,cls='') => '<svg aria-hidden="true" class="icon '+cls+'"><use href="/icons.svg#'+name+'"/></svg>';
export const button = (action,label,symbol='',cls='') => '<button type="button" class="'+cls+'" data-act="'+action+'">'+(symbol?icon(symbol):'')+label+'</button>';
export const iconButton = (action,label,symbol) => '<button type="button" class="iconBtn" aria-label="'+label+'" title="'+label+'" data-act="'+action+'">'+icon(symbol)+'</button>';
export function field(key,label,value='',placeholder='',type='text',extra=''){
  return '<label>'+label+'<input autocomplete="off" name="'+key+'" type="'+type+'" value="'+escape(value)+'" placeholder="'+escape(placeholder)+'" '+extra+'></label>';
}
export function select(key,label,value,options) {
  return '<label>'+label+'<select name="'+key+'">'+options.map(([id,text])=>'<option value="'+escape(id)+'" '+(value===id?'selected':'')+'>'+escape(text)+'</option>').join('')+'</select></label>';
}
let timer;
export function toast(message) {
  const box=$('#toast');
  clearTimeout(timer);
  box.hidden=false;
  box.textContent=message;
  timer=setTimeout(()=>box.hidden=true,4500);
}
export function dialog(title,body) {
  const d=$('#dialog');
  d.innerHTML='<div class="spread"><h2>'+escape(title)+'</h2>'+iconButton('close','Fechar','x')+'</div>'+body;
  if (!d.open) d.showModal();
  return d;
}
export async function api(url,method='GET',body) {
  const options={method};
  if(body instanceof Blob) options.body=body;
  else if(body) {
    options.headers={'Content-Type':'application/json'};
    options.body=JSON.stringify(body);
  }
  const response=await fetch(url,options);
  const data=await response.json().catch(()=>null);
  if(!response.ok||data===null) throw new Error(data?.error || 'Não foi possível contactar o servidor. Volta a tentar.');
  return data;
}
export function download(blob,name) {
  const a=document.createElement('a');
  a.download=name;
  a.href=URL.createObjectURL(blob);
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Texto copiado.');
  } catch {
    const d=dialog('Copiar texto','<p>Seleciona e copia o texto abaixo.</p><textarea rows="7" readonly>'+escape(text)+'</textarea>');
    $('textarea',d).select();
  }
}
