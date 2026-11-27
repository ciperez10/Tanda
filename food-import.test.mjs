import test from 'node:test';
import assert from 'node:assert/strict';
import {foodPrompt,parseFoodImport} from './dist/food-import.js';
import {nutrients} from './dist/nutrition-label.js';
import {portionFields,readPortion} from './dist/food-units.js';

const template=JSON.parse(foodPrompt.match(/^\{\n[\s\S]*?^\}/m)[0]);
const response={...template,nombre:'  Batido de cacao  ',porcion:{cantidad:500,unidad:'ml',gramos:null},
  fuente:'etiqueta',porcionesEnvase:1,codigoBarras:'710779770096',
  nutrientes:{kcal:270,protein:40,carbs:9,fat:8,fiber:3,sugar:0,vitD:2.5,calcium:400}};
const parsed=value=>parseFoodImport(JSON.stringify(value));

test('el prompt incluye todos los nutrientes y la respuesta pegada conserva la porción y los datos de la etiqueta',()=>{
  assert.deepEqual(Object.keys(template.nutrientes),nutrients.map(([id])=>id));
  const {food}=parseFoodImport('Aquí está el alimento\n```json\n'+JSON.stringify(response)+'\n```');
  assert.equal(food.name,'Batido de cacao');
  assert.equal(food.serving,'500 ml');
  assert.equal(food.measureUnit,'ml');
  assert.equal(food.measureAmount,500);
  assert.equal(food.grams,null);
  assert.equal(food.pack,1);
  assert.equal(food.barcode,'710779770096');
  assert.equal(food.estimated,false);
  assert.equal(food.nutrients.kcal,270);
  assert.equal(food.nutrients.sugar,0);
  assert.equal(food.nutrients.calcium,400);
  assert.equal(food.nutrients.vitD,2.5);
  assert.equal(food.nutrients.potassium,null);
});

test('un alimento estimado se registra en la medida importada y las porciones se ajustan al cambiar la cantidad',()=>{
  const {food}=parsed({...response,nombre:'Tostadas',porcion:{cantidad:2,unidad:'unidad',gramos:'75,5'},
    codigoBarras:null,fuente:'estimado',nutrientes:{kcal:150}});
  assert.equal(food.serving,'2 unidades');
  assert.equal(food.grams,75.5);
  assert.equal(food.estimated,true);
  assert.match(portionFields(food),/Calorías estimadas/);
  const entry=readPortion(new Map([['qty','1'],['portionUnit','units']]),food);
  assert.equal(entry.qty,.5);
  assert.equal(entry.qty*food.nutrients.kcal,75);
  assert.equal(parsed({...response,nutrientes:{kcal:0}}).food.nutrients.kcal,0);
});

test('una respuesta equivocada o incompleta no se convierte en un alimento',()=>{
  for(const value of [
    {...response,formato:'otro-formato'},
    {...response,porcion:{cantidad:100,unidad:'taza'}},
    {...response,porcion:{cantidad:100,unidad:'g',gramos:90}},
    {...response,porcion:{cantidad:100,unidad:{toString:false}}},
    {...response,nutrientes:{kcal:null}},
    {...response,nutrientes:{kcal:50,sodium:-1}},
    {...response,codigoBarras:710779770096},
    [response]
  ])assert.ok(parsed(value).error);
  assert.ok(parseFoodImport('```json\n{}\n```\n```json\n{}\n```').error);
  assert.ok(parseFoodImport('Comí un batido').error);
});
