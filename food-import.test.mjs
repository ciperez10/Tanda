import test from 'node:test';
import assert from 'node:assert/strict';
import {foodPrompt,foodPromptWithLibrary,parseFoodImport,planFoodImport} from './dist/food-import.js';
import {nutrients} from './dist/nutrition-label.js';
import {portionFields,readPortion} from './dist/food-units.js';

const template=JSON.parse(foodPrompt.match(/^\{\n[\s\S]*?^\}/m)[0]);
const response={...template,nombre:'  Batido de cacao  ',porcion:{cantidad:500,unidad:'ml',gramos:null},
  fuente:'etiqueta',porcionesEnvase:1,codigoBarras:'710779770096',
  nutrientes:{kcal:270,protein:40,carbs:9,fat:8,fiber:3,sugar:0,vitD:2.5,calcium:400}};
const parsed=value=>parseFoodImport(JSON.stringify(value));
const cola={id:'cola',name:'Coca-Cola',serving:'330 ml',measureAmount:330,measureUnit:'ml',barcode:'710779770096',
  nutrients:{kcal:140,carbs:35,sugar:35}};
const colaPortion={formato:'tanda-alimento-1',alimentoId:'cola',nombre:'Coca-Cola',porcion:{cantidad:165,unidad:'ml'},
  comida:'cena',nutrientes:null};

test('el prompt incluye todos los nutrientes y la respuesta pegada conserva la porción y los datos de la etiqueta',()=>{
  assert.deepEqual(Object.keys(template.nutrientes),nutrients.map(([id])=>id));
  const {food}=parseFoodImport('Aquí está el alimento\n```json\n'+JSON.stringify(response)+'\n```').items[0];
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
    codigoBarras:null,fuente:'estimado',nutrientes:{kcal:150}}).items[0];
  assert.equal(food.serving,'2 unidades');
  assert.equal(food.grams,75.5);
  assert.equal(food.estimated,true);
  assert.match(portionFields(food),/Calorías estimadas/);
  const entry=readPortion(new Map([['qty','1'],['portionUnit','units']]),food);
  assert.equal(entry.qty,.5);
  assert.equal(entry.qty*food.nutrients.kcal,75);
  assert.equal(parsed({...response,nutrientes:{kcal:0}}).items[0].food.nutrients.kcal,0);
});

test('un bloque con varios alimentos conserva cada consumo y su comida',()=>{
  const lineup=[
    {...response,nombre:'Yogur',comida:'Desayuno'},
    {...response,nombre:'Tostadas del almuerzo, dos unidades',comida:null},
    {...response,nombre:'Té del cine, como el de la cena',comida:null},
    {...response,nombre:'Yogur',comida:'merienda',porcion:{cantidad:250,unidad:'ml'},nutrientes:{kcal:135}}
  ];
  const {items}=parsed(lineup);
  assert.deepEqual(items.map(item=>item.meal),['desayuno','almuerzo','','merienda']);
  assert.deepEqual(items.map(item=>item.food.name),lineup.map(item=>item.nombre));
  assert.deepEqual(items.map(item=>item.food.measureAmount),[500,500,500,250]);
  assert.deepEqual(items.map(item=>item.food.nutrients.kcal),[270,270,270,135]);
  const blocks=lineup.map(item=>'```json\n'+JSON.stringify(item)+'\n```').join('\n');
  assert.deepEqual(parseFoodImport(blocks).items,items);
  assert.match(parsed([lineup[0],{...lineup[1],nutrientes:{kcal:null}}]).error,/^Alimento 2\./);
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
    [], [[response]]
  ])assert.ok(parsed(value).error);
  assert.ok(parseFoodImport('```json\n{}\n```\n```json\n{}\n```').error);
  assert.ok(parseFoodImport('Comí un batido').error);
});

test('el prompt copia la biblioteca actual y permite registrar una referencia sin recalcular sus nutrientes',()=>{
  assert.equal(foodPromptWithLibrary([]),foodPrompt);
  const prompt=foodPromptWithLibrary([{...cola,secret:'historial privado'}]);
  assert.match(prompt,/"alimentoId":"cola","nombre":"Coca-Cola"/);
  assert.match(prompt,/"porcionGuardada":\{"cantidad":330,"unidad":"ml","gramos":null\}/);
  assert.doesNotMatch(prompt,/historial privado/);
  const library=[cola], {items}=parsed(colaPortion);
  const {foods,rows:[row]}=planFoodImport(items,library);
  assert.deepEqual(foods,library);
  assert.equal(row.food,cola);
  assert.equal(row.quantity.amount,165);
  assert.equal(row.quantity.qty,.5);
  assert.equal(row.quantity.qty*row.food.nutrients.kcal,70);
  assert.equal(row.meal,'cena');
  assert.equal(row.reused,true);
});

test('las coincidencias por nombre y código reutilizan la ficha con porciones distintas y respetan las variantes',()=>{
  const {items}=parsed([
    {...colaPortion,alimentoId:null,nombre:'Coca Cola',nutrientes:{kcal:75}},
    {...colaPortion,alimentoId:null,nombre:'Refresco del almuerzo',codigoBarras:cola.barcode,
      porcion:{cantidad:330,unidad:'ml'},nutrientes:{kcal:138}},
    {...colaPortion,alimentoId:null,nombre:'Coca Cola Zero',nutrientes:{kcal:0}},
    {...colaPortion,alimentoId:null,nombre:'Coca-Cola Zero',porcion:{cantidad:200,unidad:'ml'},nutrientes:{kcal:0}}
  ]);
  const {foods,rows}=planFoodImport(items,[cola]);
  assert.deepEqual(foods.map(food=>food.name),['Coca-Cola','Coca Cola Zero']);
  assert.deepEqual(rows.map(row=>row.quantity.amount),[165,330,165,200]);
  assert.deepEqual(rows.map(row=>row.quantity.qty*row.food.nutrients.kcal),[70,140,0,0]);
  assert.deepEqual(rows.map(row=>row.food.id),[cola.id,cola.id,foods[1].id,foods[1].id]);
  const distinct=parsed({...colaPortion,alimentoId:null,codigoBarras:'012345678905',nutrientes:{kcal:50}});
  assert.equal(planFoodImport(distinct.items,[cola]).foods.length,2);
});

test('una referencia utiliza una equivalencia en gramos conocida o conserva los valores de la porción recibida',()=>{
  const saved={id:'pan',name:'Pan',serving:'2 unidades',measureAmount:2,measureUnit:'units',grams:60,nutrients:{kcal:160}};
  const example={...colaPortion,alimentoId:'pan',nombre:'Pan'};
  const byWeight=parsed({...example,porcion:{cantidad:30,unidad:'ml',gramos:30}});
  const row=planFoodImport(byWeight.items,[saved]).rows[0];
  assert.deepEqual(row.quantity,{qty:.5,grams:30,amount:30,amountUnit:'grams'});
  const custom=parsed({...example,porcion:{cantidad:30,unidad:'ml'},nutrientes:{kcal:90}});
  const result=planFoodImport(custom.items,[saved]);
  assert.deepEqual(result.foods,[saved]);
  assert.equal(result.rows[0].food.id,'pan');
  assert.equal(result.rows[0].food.nutrients.kcal,90);
});

test('las referencias dudosas o sin equivalencia no agregan productos al resolver un lote',()=>{
  const library=[cola,{...cola,id:'otra-cola',nutrients:{kcal:142}}];
  const ambiguous=parsed({...colaPortion,alimentoId:null,nutrientes:{kcal:72}});
  assert.match(planFoodImport(ambiguous.items,library).error,/varias fichas/);
  const wrongId=parsed({...colaPortion,nombre:'Coca Cola Zero'});
  assert.match(planFoodImport(wrongId.items,library).error,/no coincide/);
  const obsolete=parsed([{...response,codigoBarras:null},{...colaPortion,alimentoId:'obsoleto',nombre:'Otro producto'}]);
  assert.match(planFoodImport(obsolete.items,library).error,/no aparece/);
  assert.equal(library.length,2);
  const missingWeight=parsed({...colaPortion,porcion:{cantidad:1,unidad:'unidad'}});
  assert.match(planFoodImport(missingWeight.items,library).error,/medida guardada/);
});
