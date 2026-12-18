import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {build,transform} from 'esbuild';
import {
 RECIPE_TABS,TAB_NAMES,PLAN_LABELS,groupsOf,normalizeName,setItemAmount,recipeMacros,rescaleRecipe,
 scaledIngredientText,recipeMatches,filterRecipes,tabCounts,validateRecipeBook,mergeRecipeBook,
} from '../src/recipe-book.js';
import {parseIngredientLine,matchFood,toBaseAmount,estimateIngredients,isFreeIngredient} from '../src/recipe-estimate.js';
import {fromRecipe,nutritionOptions} from '../src/nutrition-model.js';

// Receta vieja: la forma que ya guarda la app, sin campos descriptivos.
const legacy={id:'r1',name:'Batido',servings:2,items:[{id:'i1',name:'Leche',grams:200,unit:'ml',kcal:122,protein:6.4,carbs:9.6,fat:6.4}]};
let n=0;const uid=()=>`n${++n}`;

test('011 FR-001 nueve pestañas con sus grupos y tres etiquetas de plan',()=>{
 assert.equal(RECIPE_TABS.length,9);
 assert.deepEqual(groupsOf('Postres'),['Postres de horno y sartén','Postres fríos y sin horno','Helados, paletas y sorbetes']);
 assert.equal(groupsOf('Comidas').length,12);assert.deepEqual(groupsOf('Bebidas'),[]);assert.deepEqual(groupsOf('Otra'),[]);
 assert.deepEqual(PLAN_LABELS,['Día a día','Con ajustes','Para darse un gusto']);
});

test('011 FR-002 macros totales y por porcion, con estado',()=>{
 const m=recipeMacros(legacy);
 assert.deepEqual(m.total,{kcal:122,protein:6.4,carbs:9.6,fat:6.4});
 assert.deepEqual(m.perServing,{kcal:61,protein:3.2,carbs:4.8,fat:3.2});
 assert.equal(m.status,'completo');assert.equal(m.estimated,false);
 assert.equal(recipeMacros({name:'Solo texto',servings:4,items:[],ingredients:[{id:'t',text:'2 huevos'}]}).status,'sin_macros');
 const partial={servings:1,items:[{id:'e1',name:'Huevo entero',grams:100,kcal:143,protein:12.6,carbs:0.7,fat:9.5,estimated:true}],
  ingredients:[{id:'a',text:'2 huevos',itemId:'e1'},{id:'b',text:'Cebolla picada'},{id:'c',text:'Sal',free:true}]};
 const p=recipeMacros(partial);assert.equal(p.status,'parcial');assert.equal(p.missing,1);assert.equal(p.estimated,true);
 assert.equal(recipeMacros({servings:0,items:legacy.items}).perServing.kcal,122,'porciones invalidas cuentan como una');
});

test('011 FR-003 cambiar porciones escala gramos, macros y cantidades de texto',()=>{
 const recipe={...legacy,ingredients:[{id:'a',text:'200 ml de leche',qty:200,unit:'ml',name:'leche',itemId:'i1'},{id:'b',text:'Hielo al gusto'},{id:'c',text:'2 a 3 fresas',qty:2,unit:'',name:'fresas'}]};
 const four=rescaleRecipe(recipe,4);
 assert.equal(four.servings,4);assert.equal(four.items[0].grams,400);assert.equal(four.items[0].kcal,244);
 assert.deepEqual(four.ingredients.map(i=>i.text),['400 ml de leche','Hielo al gusto','4 a 6 fresas']);
 assert.equal(recipeMacros(four).perServing.kcal,61,'la porcion no cambia al escalar');
 assert.deepEqual(rescaleRecipe(four,2).ingredients.map(i=>i.text),['200 ml de leche','Hielo al gusto','2 a 3 fresas']);
 assert.throws(()=>rescaleRecipe(recipe,0),/mayores que cero/);
 assert.equal(scaledIngredientText({text:'Queso crema 200 g',qty:200},1.5),'Queso crema 300 g');
 assert.equal(scaledIngredientText({text:'1 ½ tazas de avena',qty:1.5},2),'3 tazas de avena');
});

test('011 FR-004 ajustar la cantidad de un ingrediente recalcula sus macros',()=>{
 const half=setItemAmount(legacy.items[0],100);
 assert.equal(half.grams,100);assert.equal(half.kcal,61);assert.equal(half.protein,3.2);
 assert.deepEqual(setItemAmount({id:'x',name:'Sin gramos',grams:0,kcal:0,protein:0,carbs:0,fat:0},50).grams,50);
 assert.equal(setItemAmount(half,-5).grams,0);
});

test('011 FR-005 busqueda por nombre o ingrediente y filtros por pestaña, grupo, plan y propias',()=>{
 const recipes=[
  {id:'a',name:'Arepa de queso',tab:'Desayunos',plan:'Día a día',mine:true,items:[],ingredients:[{id:'t',text:'Harina de maíz'}]},
  {id:'b',name:'Pollo al curry',tab:'Comidas',group:'Pollo',plan:'Con ajustes',items:[],ingredients:[{id:'t',text:'Leche de coco'}]},
  {id:'c',name:'Brownie',tab:'Horneado dulce',plan:'Para darse un gusto',items:[],ingredients:[]},
  legacy,
 ];
 assert(recipeMatches(recipes[1],'coco'));assert(recipeMatches(recipes[0],'MAIZ'));assert(recipeMatches(legacy,'leche'));assert(!recipeMatches(recipes[2],'pollo'));
 const ids=(f)=>filterRecipes(recipes,f).map(r=>r.id);
 assert.deepEqual(ids({}),['a','b','c','r1']);assert.deepEqual(ids({tab:'Comidas',group:'Pollo'}),['b']);
 assert.deepEqual(ids({tab:'sin'}),['r1']);assert.deepEqual(ids({plan:'Para darse un gusto'}),['c']);assert.deepEqual(ids({mine:true}),['a']);
 assert.deepEqual(ids({query:'harina'}),['a']);
 assert.equal(tabCounts(recipes).get('sin'),1);assert.equal(tabCounts(recipes).get('Comidas'),1);
 assert.equal(normalizeName('  Ñame, AÑO  '),'name ano');
});

test('011 FR-006 importar valida el archivo antes de tocar nada',()=>{
 const ok=validateRecipeBook({recipes:[{name:' Torta ',servings:'8',tab:'Horneado dulce',group:'Pollo',plan:'Día a día',mine:true,ingredients:['3 huevos',{text:'Sal',free:true}],steps:['Mezclar',''],cook:'180 °C, 35 min',extra:'x',
  items:[{id:'e1',name:'Huevo entero',grams:150,kcal:214.5,protein:18.9,carbs:1.1,fat:14.3,per100:{kcal:143,protein:12.6,carbs:0.7,fat:9.5},estimated:true,source:'catálogo FitTrack'}]}]});
 assert.equal(ok.length,1);const [r]=ok;
 assert.equal(r.name,'Torta');assert.equal(r.servings,8);assert.equal(r.tab,'Horneado dulce');assert.equal(r.group,undefined,'grupo de otra pestaña se descarta');
 assert.equal(r.mine,true);assert.deepEqual(r.steps,['Mezclar']);assert.equal(r.extra,undefined);assert.equal(r.ingredients[1].free,true);assert.equal(r.items[0].estimated,true);
 // 012 FR-010: sin rinde la receta queda con el rinde desconocido (antes se ponía 1).
 assert.deepEqual(validateRecipeBook([{name:'X',plan:'Inventado',tab:'Nada'}])[0],{name:'X',items:[],ingredients:[],steps:[]});
 for(const bad of [null,{},'texto',[{}],[{name:'A',servings:0}],[{name:'A',items:[{name:'B',grams:-1,kcal:0,protein:0,carbs:0,fat:0}]}],[{name:'A',items:[{name:'B',grams:10,kcal:'x',protein:0,carbs:0,fat:0}]}],[{name:'A',ingredients:[{text:''}]}]])
  assert.throws(()=>validateRecipeBook(bad),Error);
 assert.throws(()=>validateRecipeBook(Array.from({length:2001},(_,i)=>({name:'r'+i}))),/demasiadas/);
});

test('011 FR-007 fusion aditiva por nombre: no borra, no duplica y conserva tus macros',()=>{
 const current=[legacy,{id:'r2',name:'Arepa',servings:1,items:[]}];
 const incoming=validateRecipeBook([
  {name:'batido',servings:4,tab:'Bebidas',plan:'Día a día',ingredients:[{text:'400 ml de leche',qty:400,unit:'ml',name:'leche',itemId:'e1'}],steps:['Licuar'],
   items:[{id:'e1',name:'Leche entera',grams:400,kcal:244,protein:12.8,carbs:19.2,fat:12.8}]},
  {name:'ARÉPA',tab:'Desayunos',items:[{id:'e1',name:'Harina de maíz precocida (arepa)',grams:100,kcal:350,protein:7,carbs:76,fat:1.5}],ingredients:[{text:'100 g de harina',itemId:'e1'}]},
  {name:'Galletas',tab:'Horneado dulce'},{name:'galletas',tab:'Bebidas'},{name:'Batido'},
 ]);
 const {recipes,added,completed,skipped}=mergeRecipeBook(current,incoming,uid);
 assert.equal(added,1);assert.equal(completed,2);assert.equal(skipped,2);assert.equal(recipes.length,3);
 const batido=recipes.find(r=>r.id==='r1');
 assert.deepEqual(batido.items,legacy.items,'tus ingredientes con macros no se tocan');assert.equal(batido.servings,2);
 assert.equal(batido.tab,'Bebidas');assert.deepEqual(batido.steps,['Licuar']);assert.equal(batido.ingredients[0].itemId,undefined);
 assert.equal(recipeMacros(batido).status,'completo');
 const arepa=recipes.find(r=>r.id==='r2');assert.equal(arepa.items.length,1);assert.equal(arepa.ingredients[0].itemId,'e1');assert.equal(arepa.tab,'Desayunos');
 assert.equal(recipes.find(r=>r.name==='Galletas').tab,'Horneado dulce');
 assert.equal(mergeRecipeBook(recipes,incoming,uid).added,0,'volver a importar no duplica');
});

test('011 FR-008 macros estimados desde el texto, marcados como estimados',()=>{
 assert.deepEqual(parseIngredientLine('250 g de harina de trigo'),{text:'250 g de harina de trigo',qty:250,unit:'g',name:'harina de trigo'});
 assert.deepEqual(parseIngredientLine('1/2 taza de azúcar').qty,0.5);assert.equal(parseIngredientLine('3 cucharadas de mantequilla').unit,'cda');
 assert.equal(parseIngredientLine('Queso crema 200 g').qty,200);assert.equal(parseIngredientLine('Cebolla al gusto').qty,null);
 assert.equal(matchFood('tomates maduros').name,'Tomate');assert.equal(matchFood('harina').name,'Harina de trigo (todo uso)');assert.equal(matchFood('unicornio'),null);
 assert(isFreeIngredient('sal y pimienta'));assert(!isFreeIngredient('leche'));
 assert.equal(toBaseAmount(2,'cda',matchFood('azúcar')),25);assert.equal(toBaseAmount(2,'',matchFood('huevos')),100);assert.equal(toBaseAmount(1,'',matchFood('harina')),null);
 const {ingredients,items}=estimateIngredients(['Masa:','250 g de harina de trigo','2 huevos','1 cucharadita de sal','Bocadillo de guayaba']);
 assert.equal(ingredients.length,4);assert.equal(ingredients[0].section,'Masa');assert.equal(ingredients[2].free,true);
 assert.equal(items.length,2);assert(items.every(i=>i.estimated&&i.per100&&i.source));assert.equal(items[0].kcal,910);
 const m=recipeMacros({servings:2,items,ingredients});assert.equal(m.status,'parcial');assert.equal(m.missing,1);
});

test('011 FR-008 libras, onzas y latas se pasan a gramos; condimentos del recetario',()=>{
 const grams=(line)=>estimateIngredients([line]).items.map(i=>[i.name,i.grams]);
 assert.deepEqual(grams('1 lb (450 g) de camarones'),[['Camarón / gamba',453.6]]);
 assert.deepEqual(grams('1 lata de leche condensada'),[['Leche condensada',395]]);
 assert.deepEqual(grams('2 cucharadas de mostaza (estimado)'),[['Mostaza',30]]);
 assert.deepEqual(grams('½ taza de parmesano rallado'),[['Queso parmesano',50]]);
 assert.equal(estimateIngredients(['1 cucharadita de cayena']).ingredients[0].free,true);
 assert.deepEqual(grams('½ taza de leche en polvo'),[['Leche en polvo',64]]);
});

test('011 FR-009 Nutricion solo ofrece recetas con macros y lee las viejas igual',()=>{
 const textOnly={id:'t',name:'Sopa',servings:4,items:[],ingredients:[{id:'a',text:'Agua'}]};
 const options=nutritionOptions('recetas',{foods:[],recipes:[legacy,textOnly],recent:[],mine:new Set(),query:''});
 assert.deepEqual(options.map(o=>o.name),['Batido']);
 assert.equal(fromRecipe(legacy).per.kcal,6100);
});

test('011 FR-010 los modulos de recetario son puros',async()=>{
 for(const name of ['recipe-book','recipe-estimate']){
  const r=await build({stdin:{contents:`export * from './src/${name}.js';`,resolveDir:resolve('.'),sourcefile:'fixture.js'},bundle:true,write:false,metafile:true,format:'esm',platform:'browser',logLevel:'silent'});
  for(const f of Object.keys(r.metafile.inputs)){
   assert.doesNotMatch(f,/node_modules|supabase|FitTrack|app-utils|\.jsx$/,f);
   if(f==='fixture.js')continue;
   const {code}=await transform(await readFile(f,'utf8'),{minifyWhitespace:true});
   assert.doesNotMatch(code,/\b(?:window|document|localStorage|fetch)\b/,f);
  }
 }
 assert.equal(TAB_NAMES.length,9);
});
