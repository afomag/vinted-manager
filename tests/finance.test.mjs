import assert from 'node:assert/strict';
import {report,dates,net,logChanges,cents,alerts,salesCsv,today} from '../public/finance.js';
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
