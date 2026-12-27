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
  c.width=0;
  return {strip,score:score/Math.max(w*h,1)};
}

export async function recognizeBatch(files,catalog,progress,active){
  const [{readPhoto},{infer}]=await Promise.all([import('/ocr/read.js'),import('./identify.js')]);
  const samples=[],readings=[];
  let failures=0;
  for(const [i,file] of files.entries()){
    if(!active())return;
    progress('A procurar etiquetas',i/files.length*.18);
    try{samples.push({...await inspect(file),file});}catch{failures++;}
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
    const prediction=await classify(files[0]);
    return {...infer(readings,prediction,catalog),failures};
  }catch{return {...result,failures:failures+1};}
}
