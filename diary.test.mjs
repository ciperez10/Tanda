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
  const sections=html.match(/<section class="fd-card fd-meal-group">[\s\S]*?<\/section>/g);
  assert.equal(sections.length,5);
  assert.match(sections[0],/Desayuno[\s\S]*Leche[\s\S]*250 ml/);
  assert.match(sections[4],/Sin clasificar[\s\S]*Manzana/);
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
  assert.match(html,/Agua bebida registrada<\/small><b>Sin registro/);
  assert.equal(reviewWeeks(s,day).at(-1).meanKcal,null);
});

test('los pasos manuales y de distintas fuentes no se suman, ni se convierte una unidad desconocida en pasos',async()=>{
  const record=(source,unit,value)=>`<Record type="HKQuantityTypeIdentifierStepCount" sourceName="${source}" unit="${unit}" value="${value}" startDate="2026-11-23 10:00:00 -0400"/>`;
  const xml='<HealthData>'+record('A','count','400')+record('A','km','3')+record('B','count','350')+'</HealthData>';
  const amounts=await readStepFile(new Blob([xml]));
  assert.equal(amounts.get('A').get('2026-11-23'),400);
  assert.equal(amounts.get('B').get('2026-11-23'),350);
  assert.equal(stepsDay({steps:{imported:{days:{'2026-11-23':400}},manual:{'2026-11-23':0}}},'2026-11-23'),0);
});
