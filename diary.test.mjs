import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNutritionLabel} from './dist/label-ocr.js';
import {sumNutrition,foodPage} from './dist/food.js';
import {reviewWeeks} from './dist/trends.js';
import {readStepFile,stepsDay} from './dist/steps.js';

const label=text=>Object.fromEntries(parseNutritionLabel(text).fields.map(f=>[f.name,f.value]));

test('el diario agrupa las comidas sin asignar horarios inventados a registros anteriores',()=>{
  const day='2026-11-23', entries=[
    {id:'a',name:'Leche',mealTime:'breakfast',serving:'100 ml',amount:250,amountUnit:'ml',qty:2.5,nutrients:{kcal:40}},
    {id:'b',name:'Manzana',qty:1,serving:'1 unidad',nutrients:{kcal:80}}
  ];
  const html=foodPage({history:[],food:{days:{[day]:{entries}}}},{foodDay:day});
  const sections=html.match(/<section class="fd-card fd-meal-group"[^>]*>[\s\S]*?<\/section>/g);
  assert.equal(sections.length,2);
  assert.match(sections[0],/Desayuno[\s\S]*Leche[\s\S]*250 ml/);
  assert.match(sections[1],/Sin clasificar[\s\S]*Manzana/);
  assert.equal(sections[0].match(/100 kcal/g).length,1);
  assert.match(html,/fd-meal-shortcuts[\s\S]*data-meal-time="dinner"/);
  assert.equal(sumNutrition(entries).kcal,180);
});

test('las columnas por ración y envase o por masa y volumen requieren revisión',()=>{
  for(const headers of ['Per serving | Per container','Por 100 g | Por 100 ml']){
    const result=parseNutritionLabel(headers+'\nCalories 170\nProteína 4 g');
    assert.equal(result.ambiguousBasis,true);
    assert.ok(!result.fields.some(f=>f.name==='kcal'||f.name==='protein'));
  }
  const pack=label('4 servings per container\nServing size 30 g\nPer package\nCalories 400');
  assert.deepEqual(pack,{kcal:400,serving:'1 envase completo'});
  assert.equal(label('4 servings per container\nServing size 30 g\nCalories 100').grams,30);
});

test('el OCR usa una masa identificable y conserva porciones ambiguas para revisión',()=>{
  assert.equal(label('Serving size 1/2 g').grams,undefined);
  assert.equal(label('Tamaño de porción 30-40 g').grams,undefined);
  assert.equal(label('Serving size 1/2 cup (40 g)').grams,40);
});

test('cantidades desconocidas permanecen pendientes al combinar y al mostrar',()=>{
  assert.equal(sumNutrition([]).kcal,null);
  const parts=[{qty:1.5,nutrients:{kcal:100,sodium:0}},{qty:.5,nutrients:{kcal:60}}];
  assert.deepEqual([sumNutrition(parts).kcal,sumNutrition(parts).sodium],[180,null]);
  assert.equal(sumNutrition(parts.slice(0,1)).sodium,0);
  const day='2026-11-23',s={history:[],food:{days:{[day]:{entries:[{id:'a',name:'Sin datos',qty:1,nutrients:{kcal:null}}]}}}};
  assert.doesNotMatch(foodPage(s,{foodDay:day}),/0 kcal<\/b>/);
  const html=foodPage({history:[]},{foodDay:day});
  assert.match(html,/data-water-total>Sin registro/);
  assert.doesNotMatch(html,/fd-energy-balance|fd-macro-list|fd-meal-group/);
  assert.equal(html.match(/class="fd-meal-shortcut"/g)?.length,4);
  assert.equal(reviewWeeks(s,day).at(-1).meanKcal,null);
});

test('el resumen muestra la meta restante y distingue un macro parcial de un total',()=>{
  const day='2026-11-23';
  const entries=[
    {id:'a',name:'Leche',qty:2,nutrients:{kcal:100,protein:4,carbs:12,fat:2}},
    {id:'b',name:'Otra comida',qty:1,nutrients:{kcal:300,carbs:16,fat:0}}
  ];
  const state={history:[],profile:{from:day,overrides:{kcal:1800,protein:90,carbs:220,fat:60,water:2000}},
    food:{days:{[day]:{entries,water:500}}}};
  const html=foodPage(state,{foodDay:day});
  assert.match(html,/Te quedan<\/span>\s*<strong>1,300<\/strong> <span class="fd-energy-unit">kcal<\/span>/);
  assert.match(html,/fd-energy-caption">500 de 1,800 kcal consumidas/);
  assert.match(html,/data-macro="protein"[\s\S]*?<span>8 g · parcial<\/span>/);
  assert.doesNotMatch(html,/Faltan 82 g/);
  assert.match(html,/data-macro="carbs"[\s\S]*Faltan 180 g/);
  assert.match(html,/data-water-total>500<\/strong> <span>de 2,000 ml<\/span>/);
  assert.match(html,/data-act="food-water-add" data-ml="250"/);
  assert.match(html,/data-act="food-gaps" data-nutrient="macros"/);
  entries[1].nutrients.kcal=null;
  const partial=foodPage(state,{foodDay:day});
  assert.match(partial,/Faltan calorías por registrar[\s\S]*200 kcal registradas/);
  assert.doesNotMatch(partial,/Te quedan/);
  entries[1].nutrients.kcal=1900;
  assert.match(foodPage(state,{foodDay:day}),/Sobre tu meta<\/span>\s*<strong>300<\/strong> <span class="fd-energy-unit">kcal/);
});

test('Comida agrupa nutrientes del día y distingue valores parciales, ceros y metas sin datos',()=>{
  const day='2026-11-23', entries=[
    {id:'a',name:'Primer alimento',qty:2,nutrients:{kcal:100,fiber:3,sugar:0,sodium:360,vitD:1.25,copper:0.015,saturated:1}},
    {id:'b',name:'Segundo alimento',qty:1,nutrients:{kcal:300,sugar:0,sodium:20}}
  ];
  const state={history:[],steps:{manual:{[day]:1345}},profile:{from:day,overrides:{vitC:45}},food:{days:{[day]:{entries}}}};
  const html=foodPage(state,{foodDay:day});
  assert.doesNotMatch(html,/steps-open|Registrar pasos|1,345 pasos|Otros nutrientes/);
  assert.match(html,/fd-nutrient-featured">[\s\S]*data-nutrient="fiber"><dt>Fibra<\/dt><dd><strong>6 g<\/strong><small>Parcial<\/small>/);
  assert.match(html,/data-nutrient="sugar"><dt>Azúcares totales<\/dt><dd><strong>0 g<\/strong><\/dd>/);
  assert.match(html,/data-nutrient="sodium"><dt>Sodio<\/dt><dd><strong>740 mg<\/strong>/);
  assert.match(html,/<details class="fd-nutrient-group"><summary><span>Vitaminas<\/span>/);
  assert.match(html,/data-nutrient="vitD"><dt>Vitamina D<\/dt><dd><strong>2.5 µg<\/strong><small>Parcial<\/small>/);
  assert.match(html,/data-nutrient="vitC"><dt>Vitamina C<\/dt><dd><strong>Sin dato<\/strong><small>Meta 45 mg<\/small>/);
  assert.match(html,/<details class="fd-nutrient-group"><summary><span>Minerales<\/span>[\s\S]*data-nutrient="copper"><dt>Cobre<\/dt><dd><strong>0.03 mg<\/strong>/);
  assert.doesNotMatch(html,/data-nutrient="vitK"/);
  assert.equal(html.match(/data-nutrient="sodium"/g)?.length,1);
  assert.doesNotMatch(foodPage(state,{foodDay:'2026-11-22'}),/fd-nutrients|Registrar pasos/);
});

test('los pasos manuales y de distintas fuentes no se suman, ni se convierte una unidad desconocida en pasos',async()=>{
  const record=(source,unit,value)=>`<Record type="HKQuantityTypeIdentifierStepCount" sourceName="${source}" unit="${unit}" value="${value}" startDate="2026-11-23 10:00:00 -0400"/>`;
  const xml='<HealthData>'+record('A','count','400')+record('A','km','3')+record('B','count','350')+'</HealthData>';
  const amounts=await readStepFile(new Blob([xml]));
  assert.equal(amounts.get('A').get('2026-11-23'),400);
  assert.equal(amounts.get('B').get('2026-11-23'),350);
  assert.equal(stepsDay({steps:{imported:{days:{'2026-11-23':400}},manual:{'2026-11-23':0}}},'2026-11-23'),0);
});
