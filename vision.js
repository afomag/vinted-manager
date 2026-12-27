import * as tf from '@tensorflow/tfjs';
import {setWasmPaths} from '@tensorflow/tfjs-backend-wasm';
let model;
async function load(){
  setWasmPaths(new URL('./',import.meta.url).href);
  if(!await tf.setBackend('wasm').catch(()=>false))await tf.setBackend('cpu');
  await tf.ready();
  return tf.loadLayersModel(new URL('./model.json',import.meta.url).href);
}
export async function classify(blob){
  const net=await (model??=load().catch(e=>{model=null;throw e;}));
  const image=await createImageBitmap(blob);
  try{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=224;
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.fillStyle='white';ctx.fillRect(0,0,224,224);
    ctx.drawImage(image,0,0,224,224);
    return tf.tidy(()=>{
      const input=tf.browser.fromPixels(canvas).toFloat().div(127.5).sub(1).expandDims(0);
      const scores=net.predict(input).dataSync();
      return Array.from(scores,(score,id)=>({score,id})).sort((a,b)=>b.score-a.score).slice(0,5);
    });
  }finally{image.close();}
}
