import test from 'node:test';
import assert from 'node:assert/strict';
import * as lifecycle from '../src/app-data-lifecycle.js';

// Spec 022: copia automática antes de importar y de borrar la cuenta.
function importRun({confirm=true,backup}={}){
 const calls=[],reader={readAsText(){},result:JSON.stringify({weights:[{id:'w',date:'2026-12-01',kg:60}]})};
 const event={target:{files:[{size:10}],value:'x'}};
 const setters=new Proxy({},{get:(_,name)=>v=>calls.push(name)});
 lifecycle.importUserData(event,{userId:'u',createReader:()=>reader,validateBackup:d=>d,
  confirm:()=>{calls.push('confirm');return confirm;},notify:m=>calls.push('notify:'+m),
  migrateWorkouts:x=>x,migrateFoodUnits:x=>x,hydratePhotos:async(_,p)=>p,setters,
  backup:backup&&(async()=>{calls.push('backup');return backup();})});
 return {calls,run:()=>reader.onload()};
}

test('022 FR-001 FR-002 la importación descarga la copia antes de aplicar y no aplica si falla',async()=>{
 const ok=importRun({backup:async()=>true});await ok.run();
 assert.deepEqual(ok.calls,['confirm','backup','setWeights'],'FR-001: la copia va antes de reemplazar');
 const failed=importRun({backup:async()=>{throw new Error('sin espacio');}});await failed.run();
 assert.equal(failed.calls.includes('setWeights'),false,'FR-002: no se aplica nada si la copia falla');
 assert(failed.calls.some(c=>/no se importó nada/.test(c)),'FR-002: avisa que no se importó');
 const cancelled=importRun({confirm:false,backup:async()=>true});await cancelled.run();
 assert.deepEqual(cancelled.calls,['confirm'],'US1-AS3: cancelar no descarga ni importa');
});

test('022 FR-003 FR-004 borrar la cuenta descarga la copia antes y no borra si falla',async()=>{
 assert.equal(typeof lifecycle.backupThenDelete,'function');
 const calls=[];
 await lifecycle.backupThenDelete({backup:async()=>calls.push('backup'),startDelete:()=>calls.push('delete'),notify:m=>calls.push('notify:'+m)});
 assert.deepEqual(calls,['backup','delete']);
 const failed=[];
 await lifecycle.backupThenDelete({backup:async()=>{throw new Error('x');},startDelete:()=>failed.push('delete'),notify:m=>failed.push('notify:'+m)});
 assert.equal(failed.includes('delete'),false,'FR-004: no se borra si la copia falla');
 assert(failed.some(c=>/no se borró nada/.test(c)));
});

test('022 FR-005 la copia automática usa el mismo contenido que exportar y propaga los fallos',async()=>{
 assert.equal(typeof lifecycle.createUserBackup,'function');
 const downloads=[];
 await lifecycle.createUserBackup({data:{weights:[1],photos:['p']},photosForBackup:async p=>p.map(x=>x+'!'),download:b=>downloads.push(b)});
 assert.deepEqual(downloads,[{weights:[1],photos:['p!']}]);
 await assert.rejects(lifecycle.createUserBackup({data:{photos:[]},photosForBackup:async()=>{throw new Error('fotos');},download:()=>{}}),/fotos/);
});
