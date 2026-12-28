import test from 'node:test';
import assert from 'node:assert/strict';
import {draft,market} from '../public/engine.js';
import {lowDetail,photoFingerprint} from '../public/scan.js';
import {included} from '../public/studio.js';

test('estratégias usam quartis em cêntimos dos anúncios próximos quando há amostra',()=>{
  const piece={name:'Casaco de ganga',brand:'Levis',size:'M'};
  const sample=[15,25,30,40].map(price=>({title:'Casaco de ganga Levis M',price}));
  const other=[{title:'Mala',price:500},{title:'Réplica',price:1}];
  assert.deepEqual(market(piece,[...sample,...other]).strategies,
    {quick:22.5,normal:27.5,high:32.5,count:4,similar:true});
  const general=market({},[1,1.01,1.02,1.03].map(price=>({price})));
  assert.equal(general.strategies.normal,general.median);
  assert.equal(general.strategies.similar,false);
  assert.equal(market(piece,sample.slice(0,2)).strategies,null);
  assert.equal(market(piece,Array(3).fill({price:15})).strategies,null);
});

test('o texto conserva os defeitos e evita repetir referências e revelar dados internos',()=>{
  const result=draft({name:'Sony WH-1000XM4',brand:'Sony',model:'WH-1000XM4',
    details:'Risco visível na lateral.',condition:'Bom',cost:145,location:'Estante A'});
  assert.equal(result.title,'Sony WH-1000XM4');
  assert.equal(result.description,'Sony WH-1000XM4\n\nBom estado\n\nRisco visível na lateral.\n\nFotos reais da peça. Se precisares de mais pormenores, envia mensagem.');
  assert.equal(draft({name:'Mochila'}).description,'Mochila');
});

test('aviso de nitidez distingue imagem uniforme de contornos; duplicados exigem os mesmos bytes',async()=>{
  const pixels=new Uint8ClampedArray(4*8*8);
  assert.equal(lowDetail(pixels,8,8),true);
  pixels.fill(255,4*8*4);
  assert.equal(lowDetail(pixels,8,8),false);
  const hash=await photoFingerprint(new Blob([pixels]));
  assert.equal(await photoFingerprint(new Blob([pixels])),hash);
  pixels[10]=42;
  assert.notEqual(await photoFingerprint(new Blob([pixels])),hash);
});

test('ZIP da revisão: capa primeiro, sem fotos privadas ou variantes',()=>{
  assert.deepEqual(included({photos:['1','2','3','4'],cover:'3',privatePhotos:['2'],alternative:'4'}),['3','1']);
  assert.deepEqual(included({photos:['1','2'],cover:'2',protectedPhotos:['2']}),['1']);
});
