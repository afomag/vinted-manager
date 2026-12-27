import test from 'node:test';
import assert from 'node:assert/strict';
import { batchChange, choices, managedItem, matchingItems, selectable } from '../public/inventory.js';
import { rows } from '../public/business.js';

const items=[
  {id:'a',revision:4,fields:{brand:'Árvore',name:'Saia',size:'38',price:'20,00',cost:'2',location:'Caixa 5',supplier:'Loja A',condition:'Bom'}},
  {id:'b',revision:2,fields:{brand:'arvore',size:'40',stage:'Anunciado',price:'20.01',cost:'13',boughtOn:'2025-01-01'}},
  {id:'c',revision:1,fields:{stage:'Vendido',price:'15',sale:'50',size:'8',cost:'23',boughtOn:'2024-01-01'}},
  {id:'d',revision:1,fields:{stage:'Reservado',price:'50.01',sku:'AZ 12'}},
  {id:'e',revision:1,fields:{}}
];
const statusOf=item=>item.id==='b'?'Revista':'Em preparação';
const ids=(filters,privacy)=>matchingItems(items,filters,statusOf,privacy).map(i=>i.id);

test('combina pesquisa, marca, tamanho, condição, estado e anúncio sem distinguir acentos',()=>{
  assert.deepEqual(choices(items,'brand'),['Árvore']);
  assert.deepEqual(choices(items,'size'),['8','38','40']);
  assert.deepEqual(ids({query:' arvore ',brand:'Árvore',size:'40',stage:'Anunciado',status:'Revista'}),['b']);
  assert.deepEqual(ids({query:'loja a',condition:'Bom',stage:'Em stock'}),['a']);
  assert.deepEqual(ids({query:'az 12'}),['d']);
  assert.deepEqual(ids({query:'caixa'}),['a']);
  assert.deepEqual(ids({query:'caixa'},true),[]);
  assert.deepEqual(ids({query:'loja'},true),[]);
});

test('os filtros do painel com uma lista vazia nunca mostram todas as peças',()=>{
  assert.deepEqual(ids({ids:new Set()}),[]);
  assert.deepEqual(ids({ids:new Set(['a','b','x']),stage:'Anunciado'}),['b']);
});

test('preços usam cêntimos e valor final de venda, sem perder os valores desconhecidos',()=>{
  assert.deepEqual(ids({price:'low'}),['a']);
  assert.deepEqual(ids({price:'mid'}),['b','c']);
  assert.deepEqual(ids({price:'high'}),['d']);
  assert.deepEqual(ids({price:'missing'}),['e']);
  assert.deepEqual(ids({order:'price'}),['d','c','b','a','e']);
  assert.deepEqual(ids({order:'profit'}),['c','a','b','d','e']);
  assert.deepEqual(ids({order:'age'}),['c','b','a','d','e']);
  assert.deepEqual(ids({order:'profit'},true),['a','b','c','d','e']);
  assert.deepEqual(ids({}),['a','b','c','d','e']);
});

test('a edição em lote recusa vendas, revisões em conflito e fichas por guardar',()=>{
  for(const stage of ['Vendido','Enviado','Concluído']){
    const item={...items[2],fields:{...items[2].fields,stage}};
    assert.equal(selectable(item),false);
    assert.throws(()=>batchChange(item,1,'supplier','Loja'));
  }
  assert.throws(()=>batchChange(items[0],3,'location','Loja'));
  assert.throws(()=>batchChange({...items[0],error:'erro'},4,'location','Loja'));
  assert.throws(()=>batchChange({...items[0],revision:0},0,'location','Loja'));
  assert.throws(()=>batchChange(items[0],4,'stage','Vendido'));
  assert.throws(()=>batchChange(items[0],4,'supplier','  '));
});

test('o lote preserva a revisão, a revisão do anúncio e o histórico; não repete gravações iguais',()=>{
  const item={...items[0],reviewed:true,history:[{price:2000}],receipts:['id']};
  const updated=batchChange(item,4,'location',' Estante 3 ');
  assert.deepEqual(updated,{...item,fields:{...item.fields,location:'Estante 3'}});
  assert.equal(item.fields.location,'Caixa 5');
  assert.equal(batchChange(updated,4,'location','Estante 3'),null);
});

test('retirar um comprovativo não altera a ficha original antes de guardar',()=>{
  const item={...items[0],receipts:['um','dois'],reviewed:true,updated:'2026-01-01'};
  const removed=new Set(['um']);
  const pending=managedItem(item,{price:'25'},removed,'2026-01-02');
  assert.deepEqual(pending.receipts,['dois']);
  assert.equal(pending.reviewed,false);
  assert.deepEqual(pending.history.map(h=>[h.price,h.when]),[[2000,'2026-01-01'],[2500,'2026-01-02']]);
  assert.deepEqual(item.receipts,['um','dois']);
  assert.equal(item.fields.price,'20,00');
  assert.equal(item.history,undefined);
  removed.clear();
  const restored=managedItem(item,{price:'20.00'},removed,'2026-01-03');
  assert.deepEqual(restored.receipts,item.receipts);
  assert.equal(restored.history.length,1);
  assert.equal(restored.reviewed,true);
});

test('Gerir regista a venda e a sua reversão sem duplicar o histórico',()=>{
  const sale=managedItem(items[0],{stage:'Vendido',sale:'19',soldOn:'2026-01-04'},new Set(),'2026-01-04');
  const stock=managedItem(sale,{stage:'Em stock'},new Set(),'2026-01-05');
  assert.deepEqual(stock.history.map(h=>h.sale),[null,1900,null]);
  assert.equal(sale.history.length,2);
  assert.equal(stock.fields.soldOn,'');
  assert.equal(stock.fields.sale,'');
});

test('a lista partilhada mantém os botões e escapa valores sem mostrar seleção no painel',()=>{
  const html=rows([{id:'a',fields:{name:'<blusa>',location:'A & B'}}],{statusOf});
  assert.match(html,/data-manage="a"/);
  assert.match(html,/data-piece="a"/);
  assert.match(html,/&lt;blusa&gt;/);
  assert.match(html,/A &amp; B/);
  assert.doesNotMatch(html,/data-pick/);
});
