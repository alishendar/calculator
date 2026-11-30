import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {translatedLabel} from '../frontend/tool-manuals.mjs';
import {toolTranslations} from '../frontend/i18n-tools.mjs';

test('tool labels include a value for every site language', async () => {
 for(const row of toolTranslations){
  assert.equal(row.length,4,row[0]);
  assert.ok(row.every(value=>value.trim()),row[0]);
 }
 for(const language of ['de','es','en']){
  const url=new URL('../frontend/locales/'+language+'.json',import.meta.url);
  const entries=Object.entries(JSON.parse(await readFile(url,'utf8')));
  assert.ok(entries.length>0);
  for(const [source,value] of entries){
   assert.ok(value.trim(),source);
   const numbers=text=>text.replaceAll(',','.').match(/\d+(?:\.\d+)*/g)||[];
   assert.deepEqual(numbers(source),numbers(value),source);
  }
 }
});

test('composed transport labels keep the values and translate both components', () => {
 assert.equal(translatedLabel('plateau 13,6 m · CU 25,0 t','de'),'Ladefläche 13,6 m · Nutzlast 25,0 t');
 assert.equal(translatedLabel('4 tronçon(s) sans données','en'),'4 road sections without data');
 assert.equal(translatedLabel('Effort tranchant','es'),'Esfuerzo cortante');
});
