import test from 'node:test';
import assert from 'node:assert/strict';
import {mountNutrition,plain} from '../test-support/nutrition-dom.js';
import {recipe} from '../test-support/nutrition-fixtures.js';

// Receta del recetario: texto, pasos, pestaña y macros estimados.
const torta={id:'t1',name:'Torta de banano',servings:8,tab:'Horneado dulce',plan:'Para darse un gusto',mine:true,cook:'180 °C, 40 min',
 items:[{id:'e1',name:'Harina de trigo (todo uso)',grams:250,unit:'g',kcal:910,protein:25.8,carbs:190.8,fat:2.5,per100:{kcal:364,protein:10.3,carbs:76.3,fat:1},estimated:true}],
 ingredients:[{id:'a',text:'250 g de harina de trigo',qty:250,unit:'g',name:'harina de trigo',itemId:'e1'},{id:'b',text:'Sal',free:true}],
 steps:['Precalentar el horno','Mezclar y hornear']};
const text=(a)=>a.w.document.body.textContent;

test('011 FR-011 la biblioteca filtra por pestaña y plan y abre la receta para leer',async()=>{
 const a=await mountNutrition({view:'library',recipes:[recipe,torta]});
 try{
  await a.call(a.lib.switchTab,'recetas');
  assert(text(a).includes('HORNEADO DULCE 1'));assert(text(a).includes('SIN PESTAÑA 1'));
  await a.button('PARA DARSE UN GUSTO');
  assert.equal(a.w.document.querySelectorAll('.ft-lib-list button.ft-dc-row').length,1);
  assert(text(a).includes('114 kcal/porción · estimado'));
  await a.button('PARA DARSE UN GUSTO');
  await a.input('.ft-dc-search','sal');assert.equal(a.w.document.querySelectorAll('.ft-lib-list button.ft-dc-row').length,1,'busca dentro de los ingredientes');
  await a.input('.ft-dc-search','');
  await a.call(a.lib.setOpen,'t1');
  assert(text(a).includes('Precalentar el horno'));assert(text(a).includes('180 °C, 40 min'));assert(text(a).includes('RECETA PROPIA'));
  await a.call(()=>a.w.document.querySelector('[aria-label="Más porciones"]').click());
  assert(text(a).includes('281,25 g de harina de trigo'));
  await a.button('Guardar con 9 porciones');
  const saved=plain(a.state.recipes.find(r=>r.id==='t1'));
  assert.equal(saved.servings,9);assert.equal(saved.items[0].grams,281.3);assert.equal(saved.ingredients[0].text,'281,25 g de harina de trigo');
  assert.equal(saved.tab,'Horneado dulce');assert.deepEqual(saved.steps,torta.steps);
  await a.button('Editar');assert(a.w.document.querySelector('textarea'));
  await a.button('Ver receta');assert(text(a).includes('Mezclar y hornear'));
 }finally{a.close();}
});

test('011 FR-012 el archivo de recetario se suma sin borrar y rechaza archivos malos',async()=>{
 const a=await mountNutrition({view:'library',recipes:[recipe]});
 try{
  await a.call(a.lib.switchTab,'recetas');
  const input=a.w.document.querySelector('input[type=file]');
  const send=async(content)=>{Object.defineProperty(input,'files',{configurable:true,value:[{text:async()=>content}]});await a.call(()=>input.dispatchEvent(new a.w.Event('change',{bubbles:true})));await new Promise(r=>setTimeout(r,20));await a.call(()=>{});};
  await send(JSON.stringify({recipes:[{name:'batido',tab:'Bebidas',steps:['Licuar']},{name:'Sopa',tab:'Comidas',group:'Sopas, cremas y guisos',ingredients:['1 l de agua']}]}));
  assert.equal(a.state.recipes.length,2);
  const batido=plain(a.state.recipes[0]);assert.deepEqual(batido.items,recipe.items);assert.equal(batido.tab,'Bebidas');
  await send('{no es json');assert.equal(a.state.recipes.length,2);
  await send(JSON.stringify([{name:'Mala',servings:-1}]));assert.equal(a.state.recipes.length,2);
 }finally{a.close();}
});

test('011 FR-013 estimar macros desde el texto en el editor',async()=>{
 const a=await mountNutrition({view:'library',recipes:[]});
 try{
  await a.call(a.lib.switchTab,'recetas');await a.call(a.lib.setOpen,'nuevo');
  await a.input('.ft-lib-field input:not([type])','Arepas');
  const area=a.w.document.querySelector('textarea');Object.getOwnPropertyDescriptor(a.w.HTMLTextAreaElement.prototype,'value').set.call(area,'Masa:\n200 g de harina de maíz\n1 pizca de sal\nQueso al gusto');await a.call(()=>area.dispatchEvent(new a.w.Event('input',{bubbles:true})));
  const estimate=[...a.w.document.querySelectorAll('button.ft-dc-quiet')].find(b=>b.textContent.includes('Estimar macros'));assert(estimate);
  await a.call(()=>estimate.click());
  assert.equal(a.recipe.items.length,1);assert.equal(a.recipe.items[0].estimated,true);
  await a.button('Guardar receta');
  const saved=plain(a.state.recipes[0]);
  assert.equal(saved.name,'Arepas');assert.equal(saved.items[0].grams,200);
  assert.deepEqual(saved.ingredients.map(i=>[i.text,i.section]),[['200 g de harina de maíz','Masa'],['1 pizca de sal','Masa'],['Queso al gusto','Masa']]);
  assert.equal(saved.ingredients[0].itemId,saved.items[0].id);assert.equal(saved.tab,undefined);
 }finally{a.close();}
});
