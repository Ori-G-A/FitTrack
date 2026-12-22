import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';

// Spec 014 (FR-005): registro de enmiendas posteriores a 010 sobre archivos
// fijados por las verificaciones congeladas de 003 y 007–010.
// Cada verificación lo consulta en último lugar. Solo acepta un archivo listado
// aquí cuando la firma que la verificación espera es exactamente la de main
// antes de la enmienda (`before`), su original está archivado, y su recibo
// describe ediciones con anclas únicas, la spec y los FR. Cualquier otro cambio
// de un archivo fijado sigue fallando. Este módulo solo usa node:*.
// Cada enmienda vive en la carpeta de evidencia de su spec y parte de un commit base de main.
export const laterDirectory='specs/014-reloj-entrenar/evidence/';
export const laterBaseCommit='6d40d14';
const evidenceDirectory=target=>'specs/'+target.spec+'/evidence/';
export const laterPinTargets=[
 ['PIN-014-001','test/training-guided.test.js','014-reloj-entrenar',['FR-001','FR-002']],
 ['PIN-014-002','test/training-timer.test.js','014-reloj-entrenar',['FR-004']],
 ['PIN-014-003','scripts/save-state-evidence.js','014-reloj-entrenar',['FR-005']],
 ['PIN-014-004','scripts/body-inputs-pin-amendments.js','014-reloj-entrenar',['FR-005']],
 ['PIN-014-005','scripts/clock-state-evidence.js','014-reloj-entrenar',['FR-005']],
 ['PIN-014-006','scripts/body-inputs-evidence.js','014-reloj-entrenar',['FR-005']],
 ['PIN-014-007','test/delete-state-trace.test.js','014-reloj-entrenar',['FR-005']],
 // 016 FR-002/FR-004: la sección de Cuerpo que deja de existir pasa a PESO.
 ['PIN-016-001','test/body-routing.test.js','016-cuerpo',['FR-002'],'33ade92'],
 // 016 FR-004: la verificación de 010 mide sus archivos registrados con su original de 010.
 ['PIN-016-002','scripts/body-inputs-pin-amendments.js','016-cuerpo',['FR-004'],'33ade92'],
].map(([id,file,spec,references,baseCommit=laterBaseCommit])=>({id,file,spec,references,baseCommit}));

export const laterDigest=text=>createHash('sha256').update(String(text).replace(/\r\n/g,'\n')).digest('hex');
export const laterOriginalFile=target=>evidenceDirectory(target)+'original-files/'+target.id.toLowerCase()+'/'+target.file+'.txt';
export const laterReceiptFile=target=>evidenceDirectory(target)+target.id.toLowerCase()+'.json';

// Aplica las ediciones del recibo al original: cada ancla debe aparecer una vez.
export function canonicalLaterSource(original,edits){
 assert(Array.isArray(edits)&&edits.length>0,'enmienda sin ediciones');
 let source=String(original).replace(/\r\n/g,'\n');
 for(const [from,to] of edits){
  assert.equal(typeof from,'string');assert.equal(typeof to,'string');assert(from.length>0,'ancla vacía');
  assert.equal(source.split(from).length,2,'ancla no única');source=source.replace(from,()=>to);
 }
 return source;
}

export function validateLaterPinAmendment(receipt,target,original){
 assert(target,'enmienda ajena al registro 014');
 assert.equal(receipt.id,target.id);assert.equal(receipt.file,target.file);
 assert.equal(receipt.spec,target.spec);assert.deepEqual(receipt.references,target.references);
 assert.equal(receipt.baseCommit,target.baseCommit);assert.equal(receipt.unrelatedAssertionsChanged,false);
 assert.equal(laterDigest(original),receipt.before,'original archivado distinto de la firma previa');
 assert.equal(receipt.after,laterDigest(canonicalLaterSource(original,receipt.edits)),'firma posterior distinta de la transformación canónica');
 return receipt;
}

// Devuelve la firma aprobada tras las enmiendas posteriores, o la esperada sin
// cambios. Un archivo puede tener varias enmiendas en orden: cada una parte de
// la firma que dejó la anterior.
export function approvedLaterPinHash(file,expected){
 for(const target of laterPinTargets){
  if(target.file!==file)continue;
  const path=laterReceiptFile(target);if(!existsSync(path))continue;
  const receipt=JSON.parse(readFileSync(path,'utf8'));
  if(expected!==receipt.before)continue;
  expected=validateLaterPinAmendment(receipt,target,readFileSync(laterOriginalFile(target),'utf8')).after;
 }
 return expected;
}

// Cuántas firmas de una lista estaban intactas y pasan a enmendadas por este
// registro: las que coinciden con el `before` de la primera enmienda del archivo.
export function laterAmendedPins(pins){
 return pins.filter(pin=>{const first=laterPinTargets.find(t=>t.file===pin.file&&existsSync(laterReceiptFile(t)));
  return first&&JSON.parse(readFileSync(laterReceiptFile(first),'utf8')).before===pin.sha256;}).length;
}
