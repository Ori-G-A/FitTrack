import test from 'node:test';
import assert from 'node:assert/strict';
import {mountInterface} from '../test-support/interface-dom.js';

// Spec 015: con dos registros del mismo día, Diario y Métricas usan el último guardado.
const date='2026-10-18',prior='2026-10-17';
const done=async(a,fn)=>{try{await fn(a);}finally{await a.close();}};

test('015 FR-001 FR-002 un registro por día conserva el último y no toca la lista',async()=>{
 const {onePerDay}=await import('../src/day-records.js');
 const list=[{id:'old',date:prior,kg:69},{id:'a',date,kg:70},{id:'b',date,kg:71}];
 const copy=structuredClone(list);
 assert.deepEqual(onePerDay(list).map(r=>r.id),['old','b']);
 assert.deepEqual(list,copy,'no modifica la lista recibida');
 // El orden por fecha se conserva aunque la lista llegue desordenada.
 assert.deepEqual(onePerDay([{id:'x',date},{id:'y',date:prior},{id:'z',date}]).map(r=>r.id),['y','z']);
 assert.deepEqual(onePerDay([]),[]);assert.deepEqual(onePerDay(undefined),[]);
 // US1-AS3: sin duplicados no cambia nada.
 const single=[{id:'old',date:prior,kg:69},{id:'a',date,kg:70}];assert.deepEqual(onePerDay(single),single);
});

test('015 FR-001 US1-AS1 US1-AS2 el Diario muestra el último registro del día',{timeout:45000},async()=>{
 const seed={goals:{sex:'hombre',autoMacros:false},
  weights:[{id:'old',date:prior,kg:69},{id:'a',date,kg:70},{id:'b',date,kg:71}],
  wellness:[{id:'s1',date,steps:5000},{id:'s2',date,steps:9000}],
  nutrition:[{id:'n1',date,name:'Avena',kcal:200,protein:8,carbs:30,fat:4},{id:'n2',date,name:'Arroz',kcal:300,protein:6,carbs:60,fat:1}]};
 await done(await mountInterface(seed,{mode:'app'}),async a=>{
  await a.ready();await a.click('.ft-nav button[title="Diario"]');
  const text=a.w.document.querySelector('.ft-dc').textContent;
  assert.match(text,/71 kg/);assert.doesNotMatch(text,/70 kg/,'la entrada del día usa el primer peso');
  assert.match(text,/9\.?000/);assert.doesNotMatch(text,/5\.?000/,'los pasos usan la primera nota del día');
  // FR-003: las comidas siguen siendo varias por día.
  assert.match(text,/500/);
 });
});
