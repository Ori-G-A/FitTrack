import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {build,transform} from 'esbuild';
import {parseRecipeText,planRecipeIntake,applyRecipeIntake} from '../src/recipe-intake.js';
import {validateRecipeBook} from '../src/recipe-book.js';

let n=0;const uid=()=>`n${++n}`;

// Texto con la forma del recetario: pestaña, nombre, plan, rinde, secciones.
const doc=`# Bebidas

## Limonada de jengibre

Plan: Día a día
Rinde: 4 vasos
Fuente: Tasty

### Ingredientes

- 5 limones
- 100 g de azúcar de caña
- 750 ml de agua

### Preparación

1. Exprimir los limones.
2. Infusionar 30 minutos.

### Cocción

Hervor lento.

Pendiente: cantidades de hielo.

# Pollo

## Pollo asado

### Ingredientes

Marinado:
- 2 cdas de aceite de oliva
- 500 g de pechuga de pollo

### Preparación

1. Marinar y hornear.
`;

test('012 FR-009 el texto pegado con la forma del recetario se reconoce receta por receta',()=>{
 const {recipes,errors}=parseRecipeText(doc);
 assert.deepEqual(errors,[]);
 assert.deepEqual(recipes.map(r=>r.name),['Limonada de jengibre','Pollo asado']);
 const [lim,pollo]=recipes;
 assert.equal(lim.tab,'Bebidas');assert.equal(lim.group,undefined);assert.equal(lim.plan,'Día a día');assert.equal(lim.servings,4);
 assert.equal(lim.source,'Tasty');assert.equal(lim.cook,'Hervor lento.');assert.equal(lim.pending,'cantidades de hielo.');
 assert.deepEqual(lim.steps,['Exprimir los limones.','Infusionar 30 minutos.']);
 assert.deepEqual(lim.ingredients.map(i=>i.text),['5 limones','100 g de azúcar de caña','750 ml de agua']);
 assert(lim.items.length>=1,'estima lo que puede');assert(lim.items.every(i=>i.estimated));
 assert.equal(pollo.tab,'Comidas');assert.equal(pollo.group,'Pollo');assert.equal(pollo.servings,undefined,'sin rinde queda desconocido');
 assert.deepEqual(pollo.ingredients.map(i=>i.section),['Marinado','Marinado']);
 const chicken=pollo.items.find(i=>i.grams===500);assert(chicken);
 assert.equal(pollo.ingredients.find(i=>i.text.includes('pechuga')).itemId,chicken.id);
});

test('012 FR-009 una sola receta pegada sin encabezados usa la primera línea como nombre',()=>{
 const {recipes,errors}=parseRecipeText('Arepas de queso\n200 g de harina de maíz\nQueso al gusto\n1. Amasar\n2. Asar');
 assert.deepEqual(errors,[]);assert.equal(recipes.length,1);
 assert.equal(recipes[0].name,'Arepas de queso');
 assert.deepEqual(recipes[0].ingredients.map(i=>i.text),['200 g de harina de maíz','Queso al gusto']);
 assert.deepEqual(recipes[0].steps,['Amasar','Asar']);
});

test('012 FR-013 sin recetas reconocibles o con una receta vacía no se acepta nada',()=>{
 assert.match(parseRecipeText('   \n\n').errors[0],/No encontré recetas/);
 const {errors}=parseRecipeText('## Buena\n### Ingredientes\n- 2 huevos\n\n## Vacía\nPlan: Día a día\n');
 assert.equal(errors.length,1);assert.match(errors[0],/Línea 5: «Vacía» no tiene ingredientes ni preparación/);
});

test('012 FR-010 el archivo acepta rinde ausente y la lista de recetas que reemplaza',()=>{
 const [r]=validateRecipeBook({recipes:[{name:'Mezcla de chocolate con canela',replaces:['Cinco mezclas de chocolate',' ',42],steps:['Mezclar']}]});
 assert.equal('servings' in r,false);assert.deepEqual(r.replaces,['Cinco mezclas de chocolate']);
 assert.equal(validateRecipeBook([{name:'Con rinde',servings:3}])[0].servings,3);
 assert.throws(()=>validateRecipeBook([{name:'Mala',servings:0}]));
});

const mine=[
 {id:'a',name:'Torta de banano',servings:8,items:[],ingredients:[{id:'t',text:'3 bananos'}],steps:['Hornear']},
 {id:'b',name:'Cinco mezclas de chocolate',items:[],ingredients:[{id:'t',text:'Cacao'}],steps:['Mezclar']},
 {id:'c',name:'Sopa',servings:2,items:[],ingredients:[{id:'t',text:'Agua'}],steps:['Hervir']},
];
const incoming=[
 {name:'torta de BANANO',servings:8,items:[],ingredients:[{text:'3 bananos'}],steps:['Hornear']},
 {name:'Sopa',servings:4,items:[],ingredients:[{text:'Agua'},{text:'Sal'}],steps:['Hervir']},
 {name:'Mezcla de chocolate con canela',items:[],ingredients:[{text:'Cacao'}],steps:['Mezclar'],replaces:['Cinco mezclas de chocolate']},
 {name:'Mezcla de chocolate con menta',items:[],ingredients:[{text:'Cacao'}],steps:['Mezclar'],replaces:['Cinco mezclas de chocolate']},
 {name:'Sopa',servings:9,items:[],ingredients:[],steps:['Otra']},
];

test('012 FR-011 la revisión clasifica sin tocar nada',()=>{
 const before=structuredClone(mine);
 const plan=planRecipeIntake(mine,incoming);
 assert.deepEqual(mine,before);
 assert.deepEqual(plan.entries.map(e=>e.status),['igual','distinta','nueva','nueva','repetida']);
 assert.equal(plan.entries[1].existing.id,'c');assert.equal(plan.entries[1].choice,'mia','por defecto se conserva la tuya');
 assert.deepEqual(plan.entries[2].replaces,[{id:'b',name:'Cinco mezclas de chocolate'}]);
 assert.deepEqual(plan.counts,{nueva:2,igual:1,distinta:1,repetida:1,retiradas:1});
});

test('012 FR-012 confirmar aplica el plan una sola vez: añade, elige, retira',()=>{
 const plan=planRecipeIntake(mine,incoming);
 const kept=applyRecipeIntake(mine,plan,uid);
 assert.deepEqual(kept.recipes.map(r=>r.name),['Torta de banano','Sopa','Mezcla de chocolate con canela','Mezcla de chocolate con menta']);
 assert.equal(kept.recipes.find(r=>r.id==='c').servings,2,'conserva la tuya');
 assert.deepEqual({added:kept.added,updated:kept.updated,skipped:kept.skipped,removed:kept.removed},{added:2,updated:0,skipped:3,removed:1});
 assert(kept.recipes.every(r=>!('replaces' in r)));
 const again=applyRecipeIntake(kept.recipes,plan,uid);
 assert.deepEqual(again.recipes,kept.recipes,'aplicar dos veces no cambia nada más');
 plan.entries[1].choice='nueva';
 const used=applyRecipeIntake(mine,plan,uid);
 const sopa=used.recipes.find(r=>r.id==='c');assert.equal(sopa.servings,4);assert.deepEqual(sopa.ingredients.map(i=>i.text),['Agua','Sal']);
 assert.equal(used.updated,1);
 assert.deepEqual(applyRecipeIntake(used.recipes,plan,uid).recipes,used.recipes);
});

test('012 P4 el módulo de entrada es puro',async()=>{
 const r=await build({stdin:{contents:`export * from './src/recipe-intake.js';`,resolveDir:resolve('.'),sourcefile:'fixture.js'},bundle:true,write:false,metafile:true,format:'esm',platform:'browser',logLevel:'silent'});
 for(const f of Object.keys(r.metafile.inputs)){
  assert.doesNotMatch(f,/node_modules|supabase|FitTrack|app-utils|\.jsx$/,f);
  if(f==='fixture.js')continue;
  const {code}=await transform(await readFile(f,'utf8'),{minifyWhitespace:true});
  assert.doesNotMatch(code,/\b(?:window|document|localStorage|fetch)\b/,f);
 }
});
