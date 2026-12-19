import test from 'node:test';
import assert from 'node:assert/strict';
import {mountInterface} from '../test-support/interface-dom.js';

// Spec 013: una sola forma de añadir. La cabecera del Diario ya no lleva a
// Entrenar; «+ Añadir» sigue abriendo la hoja compartida.
const date='2026-10-18';
const seed={goals:{sex:'hombre',autoMacros:false},workouts:[{id:'t',date,exercises:[{id:'e',name:'Remo',primary:'Espalda',sets:[{id:'set',reps:8,kg:20,rpe:8}]}]}]};
const done=async(a,fn)=>{try{await fn(a);}finally{await a.close();}};

test('013 FR-001 US1-AS1 la cabecera del Diario no tiene botón Registrar',{timeout:45000},async()=>{
 await done(await mountInterface(seed,{mode:'diary'}),async a=>{
  const head=a.w.document.querySelector('.ft-dc-head');assert(head,'cabecera del Diario');
  assert.equal(head.querySelector('h1').textContent,'Diario');
  const labels=[...head.querySelectorAll('button')].map(b=>b.textContent.trim());
  assert(!labels.includes('Registrar'),'la cabecera todavía muestra Registrar: '+labels.join(', '));
  assert(head.querySelector('button[aria-label="Tu cuenta"]'),'el botón de la cuenta se conserva');
 });
});

test('013 FR-002 US1-AS2 «+ Añadir» abre la hoja y lleva a Entrenar',{timeout:45000},async()=>{
 await done(await mountInterface(seed,{mode:'app'}),async a=>{
  await a.ready();await a.click('.ft-nav button[title="Diario"]');
  await a.click('.ft-tabbar button.add');
  const rows=[...a.w.document.querySelectorAll('.ft-sheet-row')];
  assert.deepEqual(rows.map(r=>r.textContent.split(/series|kcal|báscula|sueño|cintura/)[0]),['Entreno','Comida','Peso','Nota del día','Medidas']);
  await a.act(()=>rows[0].click());assert.equal(a.app.tab,'entrenar');
 });
});
