export async function photoFile(file) {
  if(!file?.type.startsWith('image/')) throw new Error('Escolhe um ficheiro de imagem.');
  let image;
  try {image=await createImageBitmap(file);}
  catch {throw new Error('O navegador não conseguiu abrir a foto. Experimenta JPEG, PNG ou WebP.');}
  try {
    if(['image/jpeg','image/webp','image/png'].includes(file.type) && file.size<=8388608) return file;
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,2700/Math.max(image.width,image.height));
    canvas.width=Math.round(image.width*scale);
    canvas.height=Math.round(image.height*scale);
    const context=canvas.getContext('2d',{alpha:false});
    context.fillStyle='#fff';
    context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94));
    if(!blob || blob.size>8388608) throw new Error('A foto excede o limite de 8 MB.');
    return blob;
  } finally {image.close();}
}
export async function readText(file,report) {
  const {readPhoto}=await import('/ocr/read.js');
  return readPhoto(file,report);
}
