// Compare only local file bytes. Never delete a photo based on a quality estimate.
export async function photoFingerprint(blob){
  return new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())).join('.');
}

export function lowDetail(rgba,width,height){
  if(width<3||height<3)return true;
  let energy=0;
  const stride=width*4;
  for(let y=1;y<height-1;y++){
    for(let x=1;x<width-1;x++){
      const i=y*stride+x*4+1;
      const edge=4*rgba[i]-rgba[i-4]-rgba[i+4]-rgba[i-stride]-rgba[i+stride];
      energy+=edge*edge;
    }
  }
  return energy/((width-2)*(height-2))<25;
}

// Look for close, alternating vertical bars. Read only the small print underneath.
// The crops live in memory and are never saved as product photos.
export async function inspect(blob){
  const photo=await createImageBitmap(blob);
  const c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true});
  const scale=Math.min(1,1850/Math.max(photo.width,photo.height));
  const w=c.width=Math.round(photo.width*scale),h=c.height=Math.round(photo.height*scale);
  g.drawImage(photo,0,0,w,h);photo.close();
  const data=g.getImageData(0,0,w,h).data;
  const boxes=[];
  let score=0;
  for(let y=2;y<h-2;y+=3){
    let start=0,last=0,n=0;
    for(let x=2;x<w+22;x++){
      const i=4*(y*w+x)+1;
      if(x<w&&Math.abs(data[i]-data[i-8])>105&&Math.abs(data[i]-data[i-4])>38){
        if(!n)start=x;
        n++;last=x;score++;
      }else if(n&&x-last>20){
        if(n>=25&&last-start>=80){
          const seen=boxes.find(b=>y-b.y<8&&Math.abs(start-b.left)<24&&Math.abs(last-b.right)<24);
          if(seen)seen.y=y;
          else boxes.push({left:start,right:last,top:y,y});
        }
        n=0;
      }
    }
  }
  const lines=boxes.filter(b=>b.y-b.top>=12).sort((a,b)=>b.y-a.y).slice(0,5);
  let strip;
  if(lines.length){
    const sheet=document.createElement('canvas');
    sheet.width=760;sheet.height=lines.length*100;
    const pen=sheet.getContext('2d');
    pen.fillStyle='#fff';pen.fillRect(0,0,sheet.width,sheet.height);
    lines.forEach(({left,right,y},index)=>{
      const width=right-left;
      const height=Math.min(h-y,Math.ceil(width*.125));
      if(height>0)pen.drawImage(c,left-6,y+2,width+12,height,32,100*index+8,690,Math.round(height*690/width));
    });
    strip=await new Promise(r=>sheet.toBlob(r));
  }
  const sample=document.createElement('canvas');
  const ratio=Math.min(1,360/Math.max(w,h));
  const sw=sample.width=Math.max(1,Math.round(w*ratio)),sh=sample.height=Math.max(1,Math.round(h*ratio));
  const pen=sample.getContext('2d');
  pen.drawImage(c,0,0,sw,sh);
  const soft=lowDetail(pen.getImageData(0,0,sw,sh).data,sw,sh);
  c.width=sample.width=0;
  return {strip,soft,score:score/Math.max(w*h,1)};
}

export async function recognizeBatch(files,catalog,progress,active,quality=()=>{}){
  const [{readPhoto},{infer}]=await Promise.all([import('/ocr/read.js'),import('./identify.js')]);
  const samples=[],readings=[];
  let failures=0;
  for(const [i,file] of files.entries()){
    if(!active())return;
    progress('A procurar etiquetas',i/files.length*.18);
    try{
      const sample=await inspect(file);
      quality(i,{soft:sample.soft,hash:await photoFingerprint(file)});
      samples.push({...sample,file});
    }catch{failures++;}
  }
  samples.sort((a,b)=>b.score-a.score);
  async function read(file){
    try{readings.push(await readPhoto(file,()=>{},true));}catch{failures++;}
    return infer(readings,[],catalog);
  }
  const labels=samples.filter(s=>s.strip).slice(0,2);
  for(const [i,s] of labels.entries()){
    if(!active())return;
    progress('A ler referências',.19+i*.1);
    const result=await read(s.strip);
    if(result.fields.name&&result.fields.model)return result;
  }
  const best=samples.slice(0,3);
  for(const [i,s] of best.entries()){
    if(!active())return;
    progress('A ler texto · '+(i+1)+' de '+best.length,.4+.4*i/best.length);
    const result=await read(s.file);
    if(result.fields.name&&result.fields.brand&&(result.fields.model||result.fields.size))return result;
  }
  const result=infer(readings,[],catalog);
  if(result.fields.name||!active())return result;
  progress('A identificar o tipo de artigo',.86);
  try{
    const {classify}=await import('/vision/infer.js');
    // If the first shot is inconclusive, try a second clear image, not a barcode.
    const extra=samples.find(s=>s.file!==files[0]&&!s.soft&&!s.strip);
    for(const image of extra?[files[0],extra.file]:[files[0]]){
      if(!active())return;
      const prediction=await classify(image);
      const guess=infer(readings,prediction,catalog);
      if(guess.fields.name)return {...guess,failures};
    }
    return {...result,failures};
  }catch{return {...result,failures:failures+1};}
}
