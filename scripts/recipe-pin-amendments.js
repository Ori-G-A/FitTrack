import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {approvedLaterPinHash} from './later-pin-amendments.js';

// Spec 011 (FR-014): registra la transición de fuente del recetario sobre el
// estado final de 010 sin relajar las verificaciones congeladas de 009 y 010.
// Las verificaciones siguen exigiendo que el resto de src/ sea el estado de 010:
// solo se descuentan estos cuatro archivos, con sus originales archivados.
export const recipeDirectory='specs/011-recetario/evidence/';
export const recipeReferences=['FR-014'];
export const recipeBaseCommit='e427682';
export const recipeBaseSourceHash='d98481bc21caa1ade1675c38fef36c33f0a74ff2ab7a1db94d301a4d3388a38e';
// 013 FR-003: quitar el botón «Registrar» de la cabecera del Diario se registra
// con el mismo mecanismo; su original de 010 queda archivado.
// 014 FR-005: el reloj de Entrenar (sesión guiada, pantalla y cronómetro) también.
// 015 FR-004: un registro por día en Diario y Métricas (FitTrack.jsx y src/day-records.js).
// 016 FR-004: Cuerpo (nota del día y sección) también.
// 022 FR-006: copia automática (app-data-lifecycle.js, SettingsScreen.jsx).
// 019: src/data-sync.js (guardado al ocultar y reintento) se registra igual.
export const recipeSourceChanged=['src/BodyScreen.jsx','src/DiarioScreen.jsx','src/FitTrack.jsx','src/LibraryScreen.jsx','src/SessionScreen.jsx','src/SettingsScreen.jsx','src/TrainingScreen.jsx','src/app-data-lifecycle.js','src/data-sync.js','src/nutrition-model.js','src/use-training-timer.js'];
// 012 FR-015: la entrada de recetas (src/recipe-intake.js) se registra con el
// mismo mecanismo de 011, sin abrir ningún otro archivo de src/.
export const recipeSourceAdded=['src/day-records.js','src/recipe-book.js','src/recipe-estimate.js','src/recipe-intake.js'];
export const recipePinTargets=[
 ['PIN-011-001','scripts/body-inputs-pin-amendments.js','f15436a84ed005f92a6e9056f6134f0ca6486ed2f3f741abc4cd211037c7dc8c'],
 ['PIN-011-002','scripts/body-inputs-evidence.js','03132e450082179f3b8b7fc870324ce57e11ee2626d2715820f0b73bd718462e'],
 ['PIN-011-003','test/body-inputs-architecture.test.js','6beb9c9be343221870a85720faf86906d4c188f8685a0c596d06797e534285e8'],
].map(([id,file,before])=>({id,file,before}));
export const recipeDigest=text=>createHash('sha256').update(text.replace(/\r\n/g,'\n')).digest('hex');
const json=file=>JSON.parse(readFileSync(file,'utf8'));
const digestFile=file=>recipeDigest(readFileSync(file,'utf8'));
export const recipeOriginalFile=file=>recipeDirectory+'original-files/'+file+'.txt';
const indexedSource=()=>execFileSync('git',['ls-files','src'],{encoding:'utf8'}).trim().split(/\r?\n/).filter(Boolean);
const listedSource=()=>[...new Set(execFileSync('git',['ls-files','--cached','--others','--exclude-standard','src'],{encoding:'utf8'}).trim().split(/\r?\n/).filter(Boolean))].sort();
function currentSourceHash(){const h=createHash('sha256');for(const file of indexedSource())h.update(file).update(readFileSync(file));return h.digest('hex');}

export function canonicalRecipeSource(file,original){
 assert(recipePinTargets.some(t=>t.file===file),'archivo ajeno a 011: '+file);let source=original.replace(/\r\n/g,'\n');
 const replace=(from,to)=>{assert.equal(source.split(from).length,2,'ancla única 011 '+file);source=source.replace(from,to);};
 const listing="[...new Set(execFileSync('git',['ls-files','--cached','--others','--exclude-standard','src'],{encoding:'utf8'}).trim().split(/\\r?\\n/)";
 if(file==='scripts/body-inputs-pin-amendments.js'){
  source="import {recipeSourceView} from './recipe-pin-amendments.js';\n"+source;
  replace('assert.equal(transition.after,current.sourceHash);','const recipe=recipeSourceView(current.sourceHash);assert.equal(transition.after,recipe?recipe.before:current.sourceHash);');
  replace('const files='+listing+'.filter(Boolean))].sort();','const allFiles='+listing+".filter(Boolean))].sort(),files=allFiles.filter(file=>!recipe?.added.has(file));\n // 011 FR-014: los archivos del recetario se miden con su original de 010.\n const viewed=file=>recipe?.originals.has(file)?digestFile(recipe.originals.get(file)):digestFile(file);");
  replace('else if(digestFile(file)!==before.get(file))changed.push(file);','else if(viewed(file)!==before.get(file))changed.push(file);');
  replace('historical.update(readFileSync(changed.includes(file)?originalFile(file):file));','historical.update(readFileSync(changed.includes(file)?originalFile(file):recipe?.originals.get(file)||file));');
  replace("assert.deepEqual(indexed,files,'El nuevo módulo",'assert.deepEqual(indexed,allFiles,\'El nuevo módulo');
  replace("return {mode:'010',before:transition.before,after:transition.after,modified:2,added:1};","return {mode:'010',before:transition.before,after:transition.after,modified:2,added:1,recipe:recipe?{before:recipe.before,after:recipe.after}:null};");
 }else if(file==='scripts/body-inputs-evidence.js'){
  source="import {approvedRecipePinHash} from './recipe-pin-amendments.js';\n"+source;
  replace('assert.equal(actual,approvedBodyInputBudgetPinHash(pin.file,pin.sha256),pin.file);','assert.equal(actual,approvedRecipePinHash(pin.file,approvedBodyInputBudgetPinHash(pin.file,pin.sha256)),pin.file);');
 }else{
  source="import {recipeSourceView} from '../scripts/recipe-pin-amendments.js';\nimport {sourceHash} from '../scripts/save-state-evidence.js';\n"+source;
  replace('const files='+listing+')].sort();','const listed='+listing+")].sort();\n // 011 FR-014: se descuenta la transición registrada del recetario y nada más.\n const recipe=recipeSourceView(sourceHash()),files=listed.filter(file=>!recipe?.added.has(file));");
  replace("const digest=file=>bodyInputDigest(readFileSync(file,'utf8'));verify(files,digest);","const digest=file=>bodyInputDigest(readFileSync(recipe?.originals.get(file)||file,'utf8'));verify(files,digest);");
 }
 return source;
}

export function validateRecipePinAmendment(amendment,expected,original){
 const target=recipePinTargets.find(t=>t.file===amendment.file);assert(target,'enmienda ajena');
 assert.equal(amendment.id,target.id);assert.equal(amendment.before,target.before);assert.equal(expected,target.before);assert.equal(recipeDigest(original),target.before);
 assert.equal(amendment.spec,'011-recetario');assert.deepEqual(amendment.references,recipeReferences);assert.equal(amendment.unrelatedAssertionsChanged,false);
 assert.equal(amendment.after,recipeDigest(canonicalRecipeSource(amendment.file,original)));
 return amendment.after;
}

// 014 FR-005: el registro de enmiendas posteriores se consulta en último lugar.
export function approvedRecipePinHash(file,expected){return approvedLaterPinHash(file,approvedRecipePinHash011(file,expected));}
function approvedRecipePinHash011(file,expected){
 const target=recipePinTargets.find(t=>t.file===file);if(!target)return expected;
 const path=recipeDirectory+target.id.toLowerCase()+'.json';if(!existsSync(path))return expected;
 return validateRecipePinAmendment(json(path),expected,readFileSync(recipeOriginalFile(file),'utf8'));
}

export function validateRecipeTransition(transition,sourceHash,read=file=>readFileSync(file)){
 assert.equal(transition.spec,'011-recetario');assert.deepEqual(transition.references,recipeReferences);
 assert.equal(transition.before,recipeBaseSourceHash);assert.equal(transition.after,sourceHash,'fuente distinta de la transición registrada de 011');
 assert.deepEqual(transition.files.map(f=>f.file),[...recipeSourceChanged,...recipeSourceAdded].sort());
 for(const f of transition.files){
  const changed=recipeSourceChanged.includes(f.file);
  assert.equal(f.before,changed?recipeDigest(read(recipeOriginalFile(f.file)).toString('utf8')):null,f.file);
  assert.equal(f.after,recipeDigest(read(f.file).toString('utf8')),f.file);
 }
 return transition;
}

// Devuelve la vista de 011 o null si la transición no está registrada.
export function recipeSourceView(sourceHash){
 const path=recipeDirectory+'source-transition.json';if(!existsSync(path))return null;
 const transition=validateRecipeTransition(json(path),sourceHash);
 const indexed=indexedSource();assert.deepEqual(listedSource(),[...indexed].sort(),'fuente sin indexar');
 for(const file of recipeSourceAdded)assert(indexed.includes(file),'falta '+file);
 // Reconstruir el estado de 010 con los originales archivados impide ocultar
 // cualquier otro cambio de src/ detrás del registro de 011.
 const h=createHash('sha256');for(const file of indexed){if(recipeSourceAdded.includes(file))continue;h.update(file).update(readFileSync(recipeSourceChanged.includes(file)?recipeOriginalFile(file):file));}
 assert.equal(h.digest('hex'),recipeBaseSourceHash,'src/ no coincide con 010 más el recetario');
 return {before:transition.before,after:transition.after,added:new Set(recipeSourceAdded),originals:new Map(recipeSourceChanged.map(file=>[file,recipeOriginalFile(file)]))};
}

// Uso: node scripts/recipe-pin-amendments.js
// Archiva los originales de 010, aplica las enmiendas canónicas y escribe los
// recibos. Volver a ejecutarlo tras cada cambio de fuente de 011.
export function emitRecipeTransition(){
 const show=file=>execFileSync('git',['show',recipeBaseCommit+':'+file]);
 for(const file of [...recipeSourceChanged,...recipePinTargets.map(t=>t.file)]){const path=recipeOriginalFile(file);mkdirSync(dirname(path),{recursive:true});writeFileSync(path,show(file));}
 for(const target of recipePinTargets){
  const original=readFileSync(recipeOriginalFile(target.file),'utf8');assert.equal(recipeDigest(original),target.before,target.file);
  const current=digestFile(target.file),canonical=canonicalRecipeSource(target.file,original);
  if(current===target.before)writeFileSync(target.file,canonical);else assert.equal(current,approvedLaterPinHash(target.file,recipeDigest(canonical)),'enmienda manual en '+target.file);
  writeFileSync(recipeDirectory+target.id.toLowerCase()+'.json',JSON.stringify({...target,after:recipeDigest(canonical),spec:'011-recetario',references:recipeReferences,unrelatedAssertionsChanged:false},null,2)+'\n');
 }
 const files=[...recipeSourceChanged,...recipeSourceAdded].sort().map(file=>({file,before:recipeSourceChanged.includes(file)?digestFile(recipeOriginalFile(file)):null,after:digestFile(file)}));
 const transition={spec:'011-recetario',references:recipeReferences,baseCommit:recipeBaseCommit,before:recipeBaseSourceHash,after:currentSourceHash(),files};
 writeFileSync(recipeDirectory+'source-transition.json',JSON.stringify(transition,null,2)+'\n');
 recipeSourceView(transition.after);return transition;
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)console.log(JSON.stringify(emitRecipeTransition(),null,1));
