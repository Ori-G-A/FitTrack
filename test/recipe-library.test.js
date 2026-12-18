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
const setValue=async(a,el,value)=>{const p=el instanceof a.w.HTMLTextAreaElement?a.w.HTMLTextAreaElement.prototype:a.w.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(el,value);await a.call(()=>el.dispatchEvent(new a.w.Event('input',{bubbles:true})));};
const blur=async(a,el,value)=>{await setValue(a,el,value);await a.call(()=>el.dispatchEvent(new a.w.FocusEvent('focusout',{bubbles:true})));};

// 011 FR-011 sigue: filtros y lectura. 012 FR-014: la ficha se lee por partes y
// el escalado guarda desde la ficha; 012 FR-006: sin rinde solo hay total.
test('011 FR-011 012 FR-006 FR-014 la biblioteca filtra y abre la ficha para leer y escalar',async()=>{
 const sinRinde={id:'s1',name:'Sopa sin rinde',tab:'Comidas',group:'Sopas, cremas y guisos',items:[{id:'i9',name:'Leche',grams:200,unit:'ml',kcal:122,protein:6.4,carbs:9.6,fat:6.6}],ingredients:[{id:'x',text:'200 ml de leche',qty:200,unit:'ml',name:'leche',itemId:'i9'}],steps:['Hervir']};
 const a=await mountNutrition({view:'library',recipes:[recipe,torta,sinRinde]});
 try{
  await a.call(a.lib.switchTab,'recetas');
  assert(text(a).includes('HORNEADO DULCE 1'));assert(text(a).includes('SIN PESTAÑA 1'));
  assert(text(a).includes('falta el rinde · 122 kcal en total'),'sin rinde la lista muestra el total');
  await a.button('PARA DARSE UN GUSTO');
  assert.equal(a.w.document.querySelectorAll('.ft-lib-list button.ft-dc-row').length,1);
  assert(text(a).includes('114 kcal/porción · estimado'));
  await a.button('PARA DARSE UN GUSTO');
  await a.input('.ft-dc-search','sal');assert.equal(a.w.document.querySelectorAll('.ft-lib-list button.ft-dc-row').length,1,'busca dentro de los ingredientes');
  await a.input('.ft-dc-search','');
  await a.call(a.lib.setOpen,'t1');
  assert(text(a).includes('Precalentar el horno'));assert(text(a).includes('180 °C, 40 min'));assert(text(a).includes('RECETA PROPIA'));
  assert.equal(a.w.document.querySelector('textarea'),null,'abre para leer');
  assert(a.w.document.querySelector('.ft-dc-acts button').disabled,'sin cambios no hay nada que guardar');
  await a.call(()=>a.w.document.querySelector('[aria-label="Más porciones"]').click());
  assert(text(a).includes('281,25 g de harina de trigo'));
  const scale=[...a.w.document.querySelectorAll('button.ft-dc-quiet')].find(b=>b.textContent.includes('Guardar la receta con 9 porciones'));assert(scale);await a.call(()=>scale.click());
  const saved=plain(a.state.recipes.find(r=>r.id==='t1'));
  assert.equal(saved.servings,9);assert.equal(saved.items[0].grams,281.3);assert.equal(saved.ingredients[0].text,'281,25 g de harina de trigo');
  assert.equal(saved.tab,'Horneado dulce');assert.deepEqual(saved.steps,torta.steps);
  await a.call(()=>a.w.document.querySelector('[aria-label="Editar preparación"]').click());
  assert(a.w.document.querySelector('textarea'),'solo la preparación pasa a editarse');
  assert.equal(a.w.document.querySelector('[aria-label="Ingrediente"]'),null);
  await a.call(a.lib.setOpen,'s1');
  assert(text(a).includes('TOTAL · RECETA ENTERA'));assert(!text(a).includes('POR PORCIÓN'));assert(text(a).includes('Falta el rinde'));
 }finally{a.close();}
});

// 012 FR-001 FR-002 FR-003 FR-004: una sola lista; cada línea escrita trae sus
// macros; cambiar la cantidad cambia texto y macros; guardar enlaza uno a uno.
test('012 FR-001 FR-002 FR-003 FR-004 la ficha nueva arma una sola lista de ingredientes',async()=>{
 const a=await mountNutrition({view:'library',recipes:[]});
 try{
  await a.call(a.lib.switchTab,'recetas');await a.call(a.lib.setOpen,'nuevo');
  await a.input('.ft-lib-field input:not([type])','Arepas');
  const line=a.w.document.querySelector('[aria-label="Nueva línea de ingrediente"]');
  for(const value of ['Masa:','200 g de harina de maíz','1 pizca de sal','Queso al gusto']){await setValue(a,line,value);await a.button('Añadir línea');}
  assert.equal(a.recipe.items.length,1);assert.equal(a.recipe.items[0].estimated,true);assert.equal(a.recipe.items[0].grams,200);
  assert.equal(a.w.document.querySelectorAll('[aria-label="Ingrediente"]').length,3,'una línea por ingrediente, sin lista aparte');
  await blur(a,a.w.document.querySelector('[aria-label="Cantidad de 200 g de harina de maíz"]'),'300');
  assert.equal(a.recipe.items[0].grams,300);assert(a.w.document.querySelector('[aria-label="Cantidad de 300 g de harina de maíz"]'),'el texto cambia con la cantidad');
  assert.equal(a.recipe.servings,'','una receta nueva empieza sin rinde');
  await a.button('Guardar receta');
  const saved=plain(a.state.recipes[0]);
  assert.equal(saved.name,'Arepas');assert.equal('servings' in saved,false);assert.equal(saved.items.length,1);assert.equal(saved.items[0].grams,300);
  assert.deepEqual(saved.ingredients.map(i=>[i.text,i.section]),[['300 g de harina de maíz','Masa'],['1 pizca de sal','Masa'],['Queso al gusto','Masa']]);
  assert.equal(saved.ingredients[0].itemId,saved.items[0].id);assert.equal(saved.ingredients.filter(i=>i.itemId).length,1);assert.equal(saved.tab,undefined);
 }finally{a.close();}
});

// 012 FR-008 FR-010 FR-011 FR-012 FR-013: el archivo y el texto pegado pasan
// por la revisión; nada cambia hasta confirmar y lo malo no cambia nada.
test('012 FR-008 FR-010 FR-011 FR-012 FR-013 añadir desde archivo o texto pasa por la revisión',async()=>{
 const grouped={id:'g1',name:'Dos batidos',items:[],ingredients:[{id:'t',text:'Leche'}],steps:['Licuar']};
 const a=await mountNutrition({view:'library',recipes:[recipe,grouped]});
 try{
  await a.call(a.lib.switchTab,'recetas');
  assert(![...a.w.document.querySelectorAll('button.ft-dc-quiet')].some(b=>b.textContent.includes('archivo')),'la entrada ya no está al pie de la lista');
  const input=a.w.document.querySelector('input[type=file]');
  const send=async(content)=>{Object.defineProperty(input,'files',{configurable:true,value:[{text:async()=>content}]});await a.call(()=>input.dispatchEvent(new a.w.Event('change',{bubbles:true})));await new Promise(r=>setTimeout(r,20));await a.call(()=>{});};
  await send('{no es json');assert.equal(a.state.recipes.length,2);assert.equal(a.w.document.querySelector('.ft-lib-detail'),null);
  await send(JSON.stringify([{name:'Mala',servings:-1}]));assert.equal(a.state.recipes.length,2);
  await send(JSON.stringify({recipes:[{name:'Batido',servings:4,steps:['Otro']},{name:'Batido de fresa',steps:['Licuar'],replaces:['Dos batidos']},{name:'Batido de mango',steps:['Licuar'],replaces:['Dos batidos']}]}));
  assert.equal(a.state.recipes.length,2,'revisar no cambia nada');
  assert(text(a).includes('Revisar recetas'));assert(text(a).includes('Dos batidos (la reemplaza'));
  const choice=a.w.document.querySelector('[aria-label="Qué hacer con Batido"]');assert.equal(choice.value,'mia');
  await a.button('Confirmar');
  assert.deepEqual(plain(a.state.recipes).map(r=>r.name),['Batido','Batido de fresa','Batido de mango']);
  assert.deepEqual(plain(a.state.recipes[0]),recipe,'se conserva la tuya');
  assert(a.state.recipes.every(r=>!('replaces' in r)));assert.equal('servings' in a.state.recipes[1],false);
  await a.button('Pegar recetas');
  const area=a.w.document.querySelector('[aria-label="Texto de las recetas"]');
  await setValue(a,area,'## Buena\n### Ingredientes\n- 2 huevos\n\n## Vacía\nPlan: Día a día\n');await a.button('Revisar');
  assert(text(a).includes('Línea 5: «Vacía» no tiene ingredientes ni preparación'));assert.equal(a.state.recipes.length,3);
  await setValue(a,area,'# Desayunos\n## Huevos pericos\nRinde: 2\n### Ingredientes\n- 4 huevos\n### Preparación\n1. Revolver');await a.button('Revisar');
  await a.button('Confirmar');
  const pericos=plain(a.state.recipes.at(-1));
  assert.equal(pericos.name,'Huevos pericos');assert.equal(pericos.tab,'Desayunos');assert.equal(pericos.servings,2);assert.equal(pericos.items[0].grams,200);
 }finally{a.close();}
});
