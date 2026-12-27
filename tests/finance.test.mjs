import assert from 'node:assert/strict';
import test from 'node:test';
import {report,dates,net,logChanges,cents,alerts,salesCsv,today,overview} from '../public/finance.js';
const items=[
 {fields:{stage:'Reservado',price:'23',cost:'10.10'}},
 {fields:{stage:'Comprado',price:'32'}},
 {fields:{stage:'Vendido',soldOn:'2026-01-03',boughtOn:'2025-12-30',sale:'20',price:'55',cost:'13.50',fees:'1.01',brand:'A'}},
 {fields:{stage:'Enviado',soldOn:'2026-01-04',sale:'2',cost:'3',brand:'a'}},
 {fields:{stage:'Concluído',soldOn:'2025-12-31',sale:'5'}}];
const r=report(items,'2026-01');
assert.equal(r.revenue,2200);assert.equal(r.profit,449);assert.equal(r.days,4);
assert.equal(r.brands.length,1);assert.equal(r.brands[0].profit,449);
assert.equal(r.stock.length,2);assert.equal(r.missingCapital,1);assert.equal(r.capital,1010);
assert.equal(r.asking,5500);assert.equal(report(items,'2025-12').profit,null);
assert.equal(net({cost:'0',price:'0.29'}),29);assert.equal(cents('1,21'),121);
assert.equal(cents(''),null);assert.equal(cents('-1'),null);
assert.deepEqual(dates('2026-01',3),['2025-11','2025-12','2026-01']);
logChanges(items[0]);logChanges(items[0]);items[0].fields.price='12';logChanges(items[0]);
assert.equal(items[0].history.length,2);assert.equal(items[0].history[1].price,1200);
items[2].fields.stage='Em stock';assert.equal(report(items,'2026-01').profit,-100);
const aged=[{fields:{stage:'Em stock',boughtOn:'2020-01-01',price:'10'}},{fields:{stage:'Anunciado'}},{fields:{stage:'Vendido',soldOn:today().slice(0,7)+'-02',sale:'12'}}];
const notice=alerts(aged,today().slice(0,7));
assert.equal(notice.old.length,1);assert.equal(notice.unpriced.length,1);assert.equal(notice.missing.length,1);
assert.match(salesCsv([{fields:{stage:'Vendido',soldOn:'2026-01-03',name:'Casaco, azul',brand:'A',cost:'10',sale:'20',fees:'1'}}]),/2026-01-03,"Casaco, azul",A,10,20,1,9.00/);

const sale=(soldOn,amount,cost,fees='')=>({fields:{stage:'Vendido',soldOn,sale:amount,cost,fees}});

test('compara meses consecutivos em cêntimos, incluindo perdas e mudança de ano',()=>{
  const {history,change,current}=overview([
    sale('2025-12-31','20,50','10','1,50'),
    sale('2026-01-01','8,01','10','0,02'),
    sale('2026-01-02','1','0')
  ],'2026-01');
  assert.deepEqual(history.map(h=>h.month),['2025-08','2025-09','2025-10','2025-11','2025-12','2026-01']);
  assert.deepEqual(history.map(h=>h.count),[0,0,0,0,1,2]);
  assert.equal(current.profit,-101);
  assert.deepEqual(change,{revenue:-1149,cost:0,fees:-148,profit:-1001});
});

test('não compara lucros nem custos parciais e distingue custo zero de custo desconhecido',()=>{
  const sales=[sale('2026-02-03','10',''),sale('2026-03-01','4','0')];
  const feb=overview(sales,'2026-02'),mar=overview(sales,'2026-03');
  assert.equal(feb.current.profit,null);
  assert.equal(feb.change.profit,null);
  assert.equal(feb.change.cost,null);
  assert.deepEqual(feb.alerts.missing,[sales[0]]);
  assert.equal(mar.current.profit,400);
  assert.equal(mar.change.profit,null);
  assert.equal(mar.change.cost,null);
  assert.equal(mar.change.revenue,-600);
  assert.equal(mar.history.at(-2).profit,null);
  assert.equal(mar.bestMargin.margin,1);
});

test('maior margem usa preço final após despesas, não lucro absoluto nem estimativas',()=>{
  const sales=[
    sale('2026-03-01','100','40','20'),sale('2026-03-02','10','5'),
    sale('2026-03-03','20',''),sale('2026-03-04','0','0'),
    sale('2026-02-15','100','1'),{fields:{stage:'Reservado',price:'100',cost:'0'}}
  ];
  const result=overview(sales,'2026-03');
  assert.deepEqual(result.bestMargin,{item:sales[1],margin:0.5});
  assert.equal(result.current.profit,null);
  assert.equal(overview(sales.slice(2),'2026-03').bestMargin,null);
  assert.equal(overview([sale('2026-03-10','1','2')],'2026-03').bestMargin.margin,-1);
});

test('stock atual ignora datas desconhecidas, impossíveis ou futuras e mantém todos os alertas',()=>{
  const stock=['2026-03-02','2026-03-01','2026-02-28','2026-02-27','2026-02-26','2026-02-25',
    '2026-02-30','2026-04-01',''].map((boughtOn,id)=>({id,fields:{boughtOn,stage:'Anunciado'}}));
  const soldItem=sale('2025-10-10','15','5');
  soldItem.fields.boughtOn='2025-10-01';
  const result=overview([...stock,soldItem],'2025-10','2026-03-31');
  assert.deepEqual(result.oldest,{item:stock[5],days:34});
  assert.deepEqual(result.alerts.old,stock.slice(1,6));
  assert.deepEqual(result.alerts.unpriced,stock);
  assert.deepEqual(result.alerts,alerts([...stock,soldItem],'2025-10','2026-03-31'));
  assert.equal(overview(stock.slice(6),'2025-10','2026-03-31').oldest,null);
  assert.equal(overview(stock,'2025-10','2026-03-02').alerts.old.length,0);
});

test('só considera datas válidas no tempo médio e nas vendas',()=>{
  const valid=sale('2026-03-30','20','10'),invalid=sale('2026-03-28','50','5');
  valid.fields.boughtOn='2026-03-28';
  invalid.fields.boughtOn='2026-02-29';
  const {current,history}=overview([valid,invalid,sale('2026-02-29','30','2')],'2026-03');
  assert.equal(current.days,2);
  assert.equal(history.at(-2).count,0);
  assert.equal(overview([],'2026-03').oldest,null);
});
