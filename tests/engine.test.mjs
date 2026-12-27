import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = await readFile(new URL('../public/engine.js', import.meta.url), 'utf8');
const { searchUrl, market, parseListings, draft, flagged } =
  await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

const fields = {
  name: 'Casaco de ganga', brand: 'Levi’s', size: 'M', color: 'Azul',
  condition: 'Bom', material: 'Algodão', details: 'Desgaste discreto no punho.', cost: 997, price: 999
};
const draftText = draft(fields);
assert.match(draftText.title, /Casaco de ganga · Levi’s · M · Azul/);
assert.match(draftText.description, /Desgaste discreto no punho/);
assert.doesNotMatch(JSON.stringify(draftText), /997|999/);
assert.equal(draft({ name: 'Casaco Levi’s', brand: "Levi's" }).title, 'Casaco Levi’s');
assert.deepEqual(draft({}), { title: '', description: '' });
assert.equal(new URL(searchUrl(fields)).searchParams.get('search_text'), 'Casaco de ganga Levi’s M');
assert.equal(new URL(searchUrl({name: 'Sapatilhas #42 & azul'})).searchParams.get('search_text'), 'Sapatilhas #42 & azul');
assert.ok(flagged({details: 'Réplica de casaco'}));
assert.ok(flagged({details: 'Não sei se é original.'}));
assert.ok(flagged({details: 'Não garanto a autenticidade.'}));
assert.equal(flagged({name: 'Casaco em pele sintética com pelo falso'}), false);
const copied = `Calças Levi's
XL / 42 / 14·Muito bom·Levi's
17,30 €
18,87 €
Inclui Proteção do Comprador
Portes de envio
a partir de 0,00 €
Casaco de ganga
M·Bom·Levi’s
30,00 €
32,20 € incl. taxa Vinted
Casaco preto 21,00 € 22,40 € incl. taxa Vinted
3,59 € com Proteção
`;
assert.deepEqual(parseListings(copied).map(a => a.price), [17.3,30,21]);
assert.deepEqual(parseListings('12\n14,40\n15.00\n22 €\nCasaco — 1.230,20 €').map(a=>a.price), [12,14.4,15,22,1230.2]);
const link = 'https://www.vinted.pt/items/12345-casaco';
const linked = parseListings(link+'?q=x\nCasaco 21,5 €');
assert.equal(linked[0].url, link);
assert.equal(linked[0].title, 'Casaco');
assert.equal(market(fields, [{price:-1}, {price:0}, {price:NaN}]).median, null);
const analysis = market(fields, [{price:10}, ...parseListings(copied), ...linked, ...linked, {price:55,title:'réplica' }]);
assert.deepEqual([analysis.low,analysis.high,analysis.median,analysis.count], [10,30,21,5]);
assert.match(analysis.items[0].title, /Casaco de ganga/);
assert.equal(market({},[{price:10.01},{price:20.02}]).median, 15.02);
assert.equal(market({},[{price:12.25,url:'javascript:alert(1)'}]).items[0].url, '');
assert.equal(market({},[{price:12.25,url:'https://www.vinted.pt.evil.example/items/123'}]).items[0].url, '');
assert.equal(flagged({details: 'Não é uma réplica.'}), false);
assert.deepEqual(parseListings('12\nBrand\n42\n22,00 €\n24,25 €\nincl. taxa Vinted').map(a=>a.price), [22]);
assert.equal(parseListings('35 €\n'+link)[0].url, link);
console.log('Todos os testes do motor passaram.');
const {previousSets,reviewList,reviewPending,movePhoto,moveVisiblePhoto,listingUrl}=await import('../public/engine.js');
const checks=reviewList();
assert.equal(checks.length,4);assert.equal(checks.every(c=>!c.done),true);
assert.equal(reviewPending({draft:{title:'x'},checks}),true);
assert.equal(reviewPending({draft:{title:'x'}}),true);
assert.equal(reviewPending({example:'jacket',draft:{title:'x'}}),false);
checks[0].done=true;
assert.equal(reviewList(checks)[0].done,true);
assert.equal(reviewPending({draft:{title:'x'},checks:reviewList(checks.map(c=>({...c,done:true})))}),false);
assert.deepEqual(movePhoto(['a','b','c'],'b',-1),['b','a','c']);
assert.deepEqual(movePhoto(['a','b','c'],'b',1),['a','c','b']);
assert.deepEqual(movePhoto(['a','b','c'],'a',-1),['a','b','c']);
assert.deepEqual(moveVisiblePhoto(['a','alt','b'],'b',-1,'alt'),['b','alt','a']);
assert.equal(listingUrl('https://www.vinted.pt/items/12345-casaco?x=1'),'https://www.vinted.pt/items/12345-casaco');
assert.equal(listingUrl('https://example.com/items/1'),'');
const close=market(fields,[{price:10,title:'Casaco de ganga Levi’s M'},{price:40,title:'Mala vermelha'},{price:22,title:'Casaco Levi’s azul M'}]);
assert.equal(close.median,22);assert.equal(close.closeCount,2);assert.equal(close.closeMedian,16);
const older={id:'a',fields,comparables:linked};
assert.equal(previousSets('Casaco de ganga',[older])[0],older);
assert.deepEqual(previousSets('Casaco de ganga',[older],'a'),[]);
assert.deepEqual(previousSets('Sapatilhas pretas',[older]),[]);
assert.deepEqual(previousSets('Casaco de ganga',[{...older,fields:{...fields,eligibility:'private'}}]),[]);
