import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {laterPinTargets,laterReceiptFile,laterOriginalFile,laterDigest,canonicalLaterSource,validateLaterPinAmendment,approvedLaterPinHash} from '../scripts/later-pin-amendments.js';

test('014 FR-005 016 FR-004 el registro posterior solo acepta sus enmiendas canónicas',()=>{
 assert.equal(laterPinTargets.length,9);assert.equal(new Set(laterPinTargets.map(t=>t.id)).size,laterPinTargets.length);
 for(const target of laterPinTargets){
  const receipt=JSON.parse(readFileSync(laterReceiptFile(target),'utf8')),original=readFileSync(laterOriginalFile(target),'utf8');
  assert.equal(validateLaterPinAmendment(receipt,target,original),receipt);
  // La firma actual es la de la última enmienda del archivo; la cadena llega a ella.
  const last=laterPinTargets.filter(t=>t.file===target.file).at(-1);
  if(last===target)assert.equal(laterDigest(readFileSync(target.file,'utf8')),receipt.after,target.file);
  assert.equal(laterDigest(readFileSync(target.file,'utf8')),approvedLaterPinHash(target.file,receipt.before),target.file);
  // Una verificación que espera otra firma no recibe la enmienda.
  assert.equal(approvedLaterPinHash(target.file,'otra firma'),'otra firma');
  for(const change of [r=>r.id='ajena',r=>r.file='otro',r=>r.spec='013-quitar-registrar',r=>r.references=['FR-009'],r=>r.baseCommit='0000000',r=>r.before='falso',r=>r.after='falso',r=>r.unrelatedAssertionsChanged=true,r=>r.edits.push(['no existe','x']),r=>r.edits[0][1]+='\nthrow Error("ajeno");']){
   const bad=structuredClone(receipt);change(bad);assert.throws(()=>validateLaterPinAmendment(bad,target,original));
  }
  assert.throws(()=>validateLaterPinAmendment(receipt,target,original+'\n// cambio ajeno\n'));
 }
 assert.equal(approvedLaterPinHash('test/desconocido.test.js','firma'),'firma');
 assert.throws(()=>canonicalLaterSource('a a',[['a','b']]),/ancla no única/);
 assert.throws(()=>canonicalLaterSource('a',[]),/sin ediciones/);
});
