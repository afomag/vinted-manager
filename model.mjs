// Bundle a pinned, local copy. No inference-time requests to a third party.
import {mkdir,readFile,writeFile,cp} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
export async function vision(out){
  const dir=out+'/vision',cache='.model-cache/';
  await mkdir(cache,{recursive:true});
  await mkdir(dir,{recursive:true});
  const base='https://storage.googleapis.com/tfjs-models/tfjs/mobilenet_v1_1.0_224/';
  const files=['model.json',...Array.from({length:55},(_,i)=>'group'+(i+1)+'-shard1of1')];
  async function get(name){
    try{return await readFile(cache+name);}catch(e){if(e.code!=='ENOENT')throw e;}
    for(let n=0;n<3;n++){
      try{
        const r=await fetch(base+name,{signal:AbortSignal.timeout(30000)});
        if(!r.ok)throw new Error(name+' '+r.status);
        const b=Buffer.from(await r.arrayBuffer());
        await writeFile(cache+name,b);
        return b;
      }catch(e){if(n===2)throw e;}
    }
  }
  const bytes=[];
  for(let i=0;i<files.length;i+=8)bytes.push(...await Promise.all(files.slice(i,i+8).map(get)));
  if(createHash('sha256').update(Buffer.concat(bytes)).digest('hex')!=='ad0eb03d343555113a7a7c49a8e0435bd85b6a8dbaae00f19bf34d4bf0daeee9')
    throw Error('A verificação do modelo falhou. Limpa .model-cache e repete o build.');
  const model=JSON.parse(bytes.shift());
  const weights=Buffer.concat(bytes),paths=[];
  for(let i=0;i<weights.length;i+=4194304){
    paths.push('weights-'+paths.length+'.bin');
    await writeFile(dir+'/'+paths.at(-1),weights.subarray(i,i+4194304));
  }
  model.weightsManifest=[{paths,weights:model.weightsManifest.flatMap(g=>g.weights)}];
  await writeFile(dir+'/model.json',JSON.stringify(model));
  for(const suffix of ['','-simd','-threaded-simd']){
    const file='tfjs-backend-wasm'+suffix+'.wasm';
    await cp('node_modules/@tensorflow/tfjs-backend-wasm/dist/'+file,dir+'/'+file);
  }
  await build({entryPoints:['vision.js'],outfile:dir+'/infer.js',bundle:true,format:'esm',minify:true,platform:'browser',target:'es2022'});
}
