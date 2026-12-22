import test from 'node:test';
import assert from 'node:assert/strict';
import {mountBody} from '../test-support/body-dom.js';
import {today,blankWell} from '../test-support/body-fixtures.js';

// Spec 016: la nota del día sigue lo guardado mientras no se edite.
test('016 FR-001 FR-003 la nota del día sin tocar se actualiza y la editada se conserva',async()=>{
 const h=await mountBody({section:'nota',wellness:[]});try{
  assert.equal(h.b.wel.notes,'');
  await h.call(h.state.setWellness,[{id:'sync',date:today,sleep:8,notes:'llegó'}]);
  assert.equal(h.b.wel.sleep,8,'FR-001: el borrador sin tocar muestra lo guardado');assert.equal(h.b.wel.notes,'llegó');
  await h.call(h.state.setWellness,[{id:'sync2',date:today,sleep:6,notes:'otra vez'}]);
  assert.equal(h.b.wel.notes,'otra vez','FR-001: sigue lo guardado mientras no se edite');
  await h.call(h.b.setWel,{...blankWell,notes:'mío'});
  await h.call(h.state.setWellness,[{id:'sync3',date:today,sleep:9,notes:'externo'}]);
  assert.equal(h.b.wel.notes,'mío','FR-003: el borrador editado se conserva');
 }finally{h.close();}
});
