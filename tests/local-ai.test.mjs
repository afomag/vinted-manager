import test from 'node:test';
import assert from 'node:assert/strict';
import { listingPrompt, parseListing, grounded } from '../server/local-ai.js';
import { borderTone } from '../public/retouch.js';
import { draft } from '../public/engine.js';

test('o pedido à IA local envia só factos da ficha e pede JSON', () => {
  const prompt = listingPrompt({
    name: 'Sapatilhas', brand: 'Nike', size: '42', cost: '18', location: 'Caixa 2', details: 'Sola gasta.'
  });
  assert.match(prompt, /Sapatilhas/);
  assert.match(prompt, /Sola gasta/);
  assert.doesNotMatch(prompt, /Caixa 2|"18"/);
  assert.match(prompt, /"title"/);
});

test('a leitura da resposta aceita JSON e rejeita texto solto', () => {
  assert.deepEqual(parseListing('```json\n{"title":"Nike 42","description":"Sapatilhas Nike tamanho 42."}\n```'), {
    title: 'Nike 42', description: 'Sapatilhas Nike tamanho 42.'
  });
  assert.equal(parseListing('Não sei escrever isto.'), null);
});

test('a IA local rejeita material, referência ou disponibilidade inventados', () => {
  const fields = { name: 'Sapatilhas de camurça', brand: 'Nike', size: '41', details: 'Ligeiro desgaste na biqueira.' };
  assert.equal(grounded({
    title: 'Sapatilhas Nike 41',
    description: 'Sapatilhas de camurça Nike 41. Ligeiro desgaste na biqueira.'
  }, fields), true);
  assert.equal(grounded({
    title: 'Sapatilhas Nike 41',
    description: 'Material: couro. Referência: 123456. Disponível em loja física.'
  }, fields), false);
});

test('o modelo de texto local fica mais completo sem inventar dados em falta', () => {
  const text = draft({ name: 'Mochila' });
  assert.equal(text.description, 'Mochila');
  const full = draft({ name: 'Casaco', brand: 'Levi’s', size: 'M', condition: 'Bom', details: 'Punho gasto.' });
  assert.match(full.description, /Punho gasto/);
  assert.match(full.description, /Fotos reais da peça/);
});

test('um fundo uniforme é detetado pelas bordas da fotografia', () => {
  const width = 8, height = 8;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 240; data[i + 1] = 236; data[i + 2] = 228; data[i + 3] = 255;
  }
  assert.equal(borderTone(data, width, height).uniform, true);
});
