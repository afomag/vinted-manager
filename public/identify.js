import {draft,flagged,reviewList} from './engine.js';
const types=[
  ['Sapatilhas','Calçado',[770],/\b(sapatilhas|sneakers?|trainers|running shoes?|air max|air force 1|air jordan|stan smith|superstar|samba og)\b/i],
  ['Sapatos','Calçado',[630,502],/\b(sapatos|loafers)\b/i],
  ['Botas','Calçado',[514],/\b(botas|boots)\b/i],
  ['Sandálias','Calçado',[774],/\b(sandals|sandalias)\b/i],
  ['Bata','Vestuário',[617],/\b(lab coat|bata de laboratorio)\b/i],
  ['Capa','Vestuário',[501],/\b(cloak|capa de chuva)\b/i],
  ['Casaco','Vestuário',[568,869],/\b(jacket|parka|coat|casaco|blusao|blazer|anorak)\b/i],
  ['Calças de ganga','Vestuário',[608],/\b(jeans|calcas de ganga|denim pants)\b/i],
  ['Calças','Vestuário',[],/\b(calcas|trousers|pants)\b/i],
  ['T-shirt','Vestuário',[],/\b(t[ -]?shirt|tee shirt)\b/i],
  ['Sweatshirt','Vestuário',[841],/\b(sweatshirt|hoodie)\b/i],
  ['Camisa','Vestuário',[],/\b(camisa|shirt)\b/i],
  ['Camisola','Vestuário',[610],/\b(camisola|jersey|pullover|sweater)\b/i],
  ['Vestido','Vestuário',[578],/\b(vestido|dress)\b/i],
  ['Cardigã','Vestuário',[474],/\bcardigan\b/i],
  ['Fato','Vestuário',[834]],['Saia','Vestuário',[655,689]],['Pijama','Vestuário',[697]],
  ['Mochila','Acessórios',[414],/\b(mochila|backpack)\b/i],
  ['Mala','Acessórios',[748],/\b(handbag|mala)\b/i],
  ['Carteira','Acessórios',[893],/\b(wallet|carteira)\b/i],
  ['Óculos de sol','Acessórios',[836,837],/\b(sunglasses|oculos de sol)\b/i],
  ['Relógio','Acessórios',[531],/\b(relogio|smartwatch)\b/i],
  ['Coluna Bluetooth','Áudio portátil',[],/\b(bluetooth speaker|caixa de som .*bluetooth|coluna bluetooth)\b/i],
  ['Sistema de cinema em casa','Áudio',[598],/\b(home theat(?:er|re)|home cinema)\b/i],
  ['Coluna de som','Áudio',[632],/\b(loudspeaker|speaker|lautsprecher|caixa de som|coluna de som)\b/i],
  ['Auscultadores','Áudio',[],/\b(headphones|headset|auscultadores)\b/i],
  ['Auriculares','Áudio',[],/\b(earbuds|earphones|airpods|auriculares)\b/i],
  ['Telemóvel','Eletrónica',[487],/\b(iphone|smartphone|telemovel|galaxy s\d+)\b/i],
  ['Computador portátil','Informática',[620,681],/\b(laptop|macbook|notebook)\b/i],
  ['Rato','Informática',[673]],['Teclado','Informática',[508]],['Monitor','Informática',[664]],
  ['Câmara fotográfica','Fotografia',[759,732]],['Microfone','Áudio',[650]],
  ['Guitarra','Instrumentos',[402,546]],['Bicicleta','Desporto',[671]],['Bola de futebol','Desporto',[805]],
  ['Raquete','Desporto',[752]],['Gravata','Acessórios',[906,457,451]],['Colar','Acessórios',[679]],
  ['Perfume','Beleza',[711]],['Rádio','Áudio',[754]],['Comando','Eletrónica',[613,761]],
  ['Peluche','Brinquedos',[850]],['Cafeteira','Cozinha',[505]],['Máquina de café','Cozinha',[550]]
];
const colours={BLU:'Azul',BLUE:'Azul',AZUL:'Azul',RED:'Vermelho',VERMELHO:'Vermelho',BLK:'Preto',BLACK:'Preto',PRETO:'Preto',WHITE:'Branco',WHT:'Branco',BRANCO:'Branco',GREEN:'Verde',VERDE:'Verde',GRY:'Cinzento',GREY:'Cinzento',CINZENTO:'Cinzento',PINK:'Rosa',ROSA:'Rosa',BEIGE:'Bege',BEGE:'Bege',BROWN:'Castanho',CASTANHO:'Castanho'};
const plain=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toUpperCase();
const one=values=>{const set=new Set(values.filter(Boolean));return set.size===1?[...set][0]:'';};
export function infer(readings,predictions=[],catalog=[]){
  const text=plain(readings.map(r=>r.text).join('\n'));
  const compact=text.replace(/[ \t-]/g,'');
  const code=compact.match(/\bJBL(GOES2?|GO[234]|FLIP[4567]|CHARGE[456]|CLIP[345])(BLU|BLK|RED|WHT|GRY|PINK)?\b/)?.[0];
  const tokens=new Set([...compact.split(/[^A-Z0-9]+/),...text.split(/[^A-Z0-9-]+/).map(x=>x.replaceAll('-',''))]);
  const known=catalog.find(f=>f.model?.length>=6&&tokens.has(plain(f.model).replace(/[ -]/g,'')));
  const field=(key)=>one(readings.map(r=>r[key]));
  let brand=field('brand')||['JBL','Samsung','Sony','Apple','Bose','Logitech','Canon','Nikon','Xiaomi','Lenovo','Philips','Huawei','Anker','Nintendo','Garmin','Asus','Marshall','Sennheiser','Bosch'].find(b=>new RegExp('\\b'+b+'\\b','i').test(text))||'';
  let model=text.match(/^(?:MODEL(?:O)?|REF(?:ERENCIA)?|STYLE|SKU|ART\.?)[ .:#-]+([A-Z0-9][A-Z0-9./-]{3,25})\s*$/m)?.[1]||'';
  let color=colours[text.match(/\b(?:COL(?:OU?R)?|COR|COULEUR)\s*[:.-]?\s*(\w+)\b/)?.[1]]||'';
  let type=types.find(t=>t[3]?.test(text));
  const visual=predictions[0];
  const top=types.find(t=>t[2].includes(visual?.id));
  const next=types.find(t=>t[2].includes(predictions[1]?.id));
  const visualType=visual?.score>=.42&&visual.score>=(predictions[1]?.score||0)*1.6?top:
    top&&next&&top[1]===next[1]&&visual.score+predictions[1].score>=.75?[top[1],top[1]]:null;
  let source='Etiqueta',name='',category='';
  if(known&&known.name&&(!brand||!known.brand||plain(brand)===plain(known.brand))){
    const keys=['name','brand','model','category','color'];
    return {source:'Referência do inventário',fields:Object.fromEntries(keys.map(k=>[k,known[k]]).filter(([,v])=>v))};
  }
  if(code){
    const series=code.slice(3).replace(/(BLU|BLK|RED|WHT|GRY|PINK)$/,'');
    const line=series.replace('GOES','Go Essential').replace('FLIP','Flip').replace('GO','Go').replace('CLIP','Clip').replace('CHARGE','Charge').replace(/(\d)$/,' $1');
    name='Coluna Bluetooth JBL '+line;model=code;brand='JBL';category='Áudio portátil';
    color=colours[code.slice(3+series.length)]||color;
  }else{
    const product=text.match(/\b(IPHONE \d{1,2}(?: PRO MAX| PRO| PLUS| MINI)?|GALAXY [AS]\d{2}(?: ULTRA| FE)?|AIRPODS(?: PRO| MAX)?(?: [234])?|AIR MAX \d{1,3}|AIR FORCE 1|STAN SMITH|SAMBA OG|WH-1000XM\d|GO ESSENTIAL(?: 2)?)\b/)?.[0];
    if(product){
      const family=[['IPHONE','Apple','iPhone'],['AIRPODS','Apple','AirPods'],['GALAXY','Samsung','Galaxy'],['AIR ','Nike','Air '],['SAMBA','Adidas','Samba'],['STAN','Adidas','Stan'],['WH-','Sony','WH-'],['GO ESSENTIAL','JBL','Go Essential']].find(([prefix])=>product.startsWith(prefix));
      if(brand && plain(brand)!==plain(family[1]))return {source,fields:{}};
      brand=family[1];
      name=brand+' '+product.replace(family[0],family[2]);
      model||=product;
      if(brand==='JBL')type=types.find(t=>t[0]==='Coluna Bluetooth');
      if(brand==='Sony')type=types.find(t=>t[0]==='Auscultadores');
      if(product.startsWith('GALAXY'))type=types.find(t=>t[0]==='Telemóvel');
    }
    if(!type&&visualType&&!product&&!/\b(HARMAN|BLUETOOTH|BARCODE|MADE IN CHINA)\b/.test(text)){
      type=visualType;source='Imagem'+(brand?' e etiqueta':'');
    }
    if(type){category=type[1];name=name?(category==='Calçado'?type[0]+' '+name:name):type[0];}
    if(!name&&model&&brand)name=brand+' '+model;
  }
  const fields={name,brand,model,color,category};
  if(!category||['Vestuário','Calçado','Acessórios'].includes(category)){
    fields.size=field('size');fields.material=field('material');
  }
  return {source,fields:Object.fromEntries(Object.entries(fields).filter(([,v])=>v))};
}
export function applyResult(item,result,touched=new Set()){
  const f=item.fields,changed=[];
  if(['brand','model'].some(k=>f[k]&&result.fields[k]&&plain(f[k].trim())!==plain(result.fields[k])))return {changed,conflict:true};
  for(const [key,value] of Object.entries(result.fields)){
    if(!f[key]?.trim()&&!touched.has(key)&&value){
      f[key]=value;changed.push(key);
    }
  }
  const canWrite=f.name?.trim()&&f.eligibility!=='private'&&!flagged({...f,...item.draft});
  if(canWrite&&changed.length&&(!item.draft||item.autoText&&item.draft.title===item.autoText.title&&item.draft.description===item.autoText.description&&!item.stale&&!item.reviewed)){
    item.draft=draft(f);item.autoText={...item.draft};item.reviewed=false;item.stale=false;
    item.checks=reviewList(item.checks);
  }else if(changed.length&&item.draft){item.stale=true;item.reviewed=false;}
  if(changed.length)delete item.query;
  return {changed};
}
