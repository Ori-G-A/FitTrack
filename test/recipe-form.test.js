import test from 'node:test';
import assert from 'node:assert/strict';
import {recipeLines,linesToRecipe,setLineAmount,recipeMacros,hasYield} from '../src/recipe-book.js';
import {estimateLine} from '../src/recipe-estimate.js';
import {fromRecipe,nutritionOptions} from '../src/nutrition-model.js';

const flour={id:'e1',name:'Harina de trigo (todo uso)',grams:250,unit:'g',kcal:910,protein:25.8,carbs:190.8,fat:2.5,per100:{kcal:364,protein:10.3,carbs:76.3,fat:1},estimated:true};
const torta={id:'t1',name:'Torta',servings:8,items:[flour],
 ingredients:[{id:'a',text:'250 g de harina de trigo',qty:250,unit:'g',name:'harina de trigo',itemId:'e1',section:'Masa'},{id:'b',text:'Sal',free:true}]};
const legacy={id:'r1',name:'Batido',servings:2,items:[{id:'i1',name:'Leche',grams:200,unit:'ml',kcal:122,protein:6.4,carbs:9.6,fat:6.6}]};

test('012 FR-001 una sola lista de ingredientes, sin duplicar y sin tocar lo guardado',()=>{
 const before=structuredClone(torta);
 const lines=recipeLines(torta);
 assert.deepEqual(torta,before);
 assert.deepEqual(lines.map(l=>[l.text,l.section||'',l.item?.id||null]),[['250 g de harina de trigo','Masa','e1'],['Sal','',null]]);
 const old=recipeLines(legacy);
 assert.equal(old.length,1);assert.equal(old[0].text,'Leche: 200 ml');assert.equal(old[0].qty,200);assert.equal(old[0].item.id,'i1');
 assert.equal(legacy.ingredients,undefined);
});

test('012 FR-002 guardar la lista escribe ingredientes y los mismos macros que muestra',()=>{
 const {ingredients,items}=linesToRecipe(recipeLines(legacy));
 assert.deepEqual(items,legacy.items,'items sin campos nuevos');
 assert.deepEqual(ingredients,[{id:'l-i1',text:'Leche: 200 ml',qty:200,unit:'ml',name:'Leche',itemId:'i1'}]);
 const round=linesToRecipe(recipeLines(torta));
 assert.deepEqual(round.items,torta.items);assert.deepEqual(round.ingredients,torta.ingredients);
 assert.deepEqual(recipeMacros({...legacy,ingredients,items}).total,recipeMacros(legacy).total);
});

test('012 FR-003 cada línea propone macros: mis alimentos antes que el catálogo',()=>{
 const mineFood={id:'f1',name:'Harina de trigo',unit:'g',kcal:350,protein:12,carbs:72,fat:1.5};
 const own=estimateLine('100 g de harina de trigo',[mineFood],'x');
 assert.equal(own.item.name,'Harina de trigo');assert.equal(own.item.kcal,350);assert.equal(own.item.source,'mis alimentos');assert.equal(own.item.estimated,true);
 const catalog=estimateLine('100 g de harina de trigo',[],'x');
 assert.equal(catalog.item.name,'Harina de trigo (todo uso)');assert.equal(catalog.qty,100);assert.equal(own.itemId,undefined);
 assert.equal(estimateLine('Sal al gusto',[],'x').item,null);assert.equal(estimateLine('Sal al gusto',[],'x').free,true);
 assert.equal(estimateLine('Un poco de amor',[],'x').item,null);
});

test('012 FR-004 cambiar la cantidad de una línea cambia texto y macros a la vez',()=>{
 const [line]=recipeLines(torta);
 const next=setLineAmount(line,500);
 assert.equal(next.text,'500 g de harina de trigo');assert.equal(next.qty,500);
 assert.equal(next.item.grams,500);assert.equal(next.item.kcal,1820);
 const [milk]=recipeLines(legacy);const more=setLineAmount(milk,300);
 assert.equal(more.text,'Leche: 300 ml');assert.equal(more.item.kcal,183);
 const loose={id:'q',text:'Queso al gusto',qty:null,item:{id:'z',name:'Queso fresco',grams:100,unit:'g',kcal:264,protein:18,carbs:3,fat:20}};
 const cheese=setLineAmount(loose,50);assert.equal(cheese.text,'Queso al gusto');assert.equal(cheese.item.grams,50);assert.equal(cheese.item.kcal,132);
 assert.equal(setLineAmount(line,-5).qty,0);
});

test('012 FR-005 FR-006 el rinde es opcional: sin rinde solo hay total',()=>{
 assert.equal(hasYield(legacy),true);assert.equal(hasYield({servings:-2}),true,'lo guardado se respeta');
 assert.equal(hasYield({}),false);assert.equal(hasYield({servings:''}),false);assert.equal(hasYield({servings:null}),false);
 const m=recipeMacros({...legacy,servings:undefined});
 assert.equal(m.servings,null);assert.equal(m.perServing,null);assert.deepEqual(m.total,{kcal:122,protein:6.4,carbs:9.6,fat:6.6});
 assert.equal(recipeMacros(legacy).perServing.kcal,61);
});

test('012 FR-007 Nutrición registra una receta sin rinde como fracción de la receta entera',()=>{
 const open={...legacy,servings:undefined};
 const option=fromRecipe(open);
 assert.equal(option.per.kcal,12200,'1 = la receta entera');assert.equal(option.base,1);assert.equal(option.unit,'porc.');
 assert.deepEqual(option.atajos,[0.25,0.5,1]);assert.match(option.line,/sin rinde/);
 assert.deepEqual(fromRecipe(legacy).atajos,[0.5,1,1.5,2]);assert.match(fromRecipe(legacy).line,/^rinde 2 porc\./);
 assert.deepEqual(nutritionOptions('recetas',{foods:[],recipes:[open],recent:[],mine:new Set(),query:''}).map(o=>o.name),['Batido']);
});
