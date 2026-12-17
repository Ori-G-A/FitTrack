import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recipeDirectory,recipePinTargets,recipeOriginalFile,canonicalRecipeSource,recipeDigest,validateRecipePinAmendment,approvedRecipePinHash,validateRecipeTransition,recipeSourceView} from '../scripts/recipe-pin-amendments.js';
import {sourceHash} from '../scripts/save-state-evidence.js';

test('011 FR-014 el registro del recetario solo acepta sus enmiendas y su fuente',()=>{
 for(const target of recipePinTargets){
  const original=readFileSync(recipeOriginalFile(target.file),'utf8'),amendment=JSON.parse(readFileSync(recipeDirectory+target.id.toLowerCase()+'.json','utf8'));
  assert.equal(approvedRecipePinHash(target.file,target.before),recipeDigest(readFileSync(target.file,'utf8')),target.file);
  assert.equal(validateRecipePinAmendment(amendment,target.before,original),amendment.after);
  for(const change of [a=>a.id='ajena',a=>a.file='otro',a=>a.before='falso',a=>a.after='falso',a=>a.references=['FR-001'],a=>a.spec='010-entradas-cuerpo',a=>a.unrelatedAssertionsChanged=true]){const bad=structuredClone(amendment);change(bad);assert.throws(()=>validateRecipePinAmendment(bad,target.before,original));}
  const altered=original+'\nthrow Error("aserción ajena");\n';assert.throws(()=>validateRecipePinAmendment({...amendment,after:recipeDigest(canonicalRecipeSource(target.file,altered))},target.before,altered));
  assert.throws(()=>validateRecipePinAmendment(amendment,'otra firma',original));
 }
 assert.equal(approvedRecipePinHash('desconocido','firma'),'firma');assert.throws(()=>canonicalRecipeSource('desconocido','texto'));
 const current=sourceHash(),transition=JSON.parse(readFileSync(recipeDirectory+'source-transition.json','utf8'));
 assert.equal(validateRecipeTransition(transition,current),transition);assert.equal(recipeSourceView(current).after,current);
 assert.throws(()=>recipeSourceView('ajeno'));
 for(const change of [t=>t.before='ajeno',t=>t.references=['FR-001'],t=>t.files.push({file:'src/App.jsx',before:'x',after:'y'}),t=>t.files.pop(),t=>t.files[0].after='falso',t=>t.files[0].before='falso',t=>t.files[2].before='falso']){const bad=structuredClone(transition);change(bad);assert.throws(()=>validateRecipeTransition(bad,current));}
 // Un cambio de un archivo del recetario sin volver a registrarlo también se rechaza.
 const edited=file=>file==='src/recipe-book.js'?Buffer.from(readFileSync(file,'utf8')+'\n// cambio sin registrar\n'):readFileSync(file);
 assert.throws(()=>validateRecipeTransition(transition,current,edited));
});
