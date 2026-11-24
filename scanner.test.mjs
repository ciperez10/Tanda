import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {combineLabelReads,labelBasis,parseNutritionLabel} from './dist/label-ocr.js';
import {decodeBarcode,isGTIN,productCode,sameBarcode} from './dist/barcode.js';
import {nutritionLabel} from './dist/nutrition-label.js';
import {catalogNutrition,lookupProduct} from './dist/open-food-facts.js';

const require=createRequire(import.meta.url);
const bundle=new (require('node:module').Module)();
bundle._compile(readFileSync(new URL('./dist/assets/scanner/zxing.min.js',import.meta.url),'utf8'),'zxing.cjs');
const z=bundle.exports;
// EAN-13 4006381333931 rendered vertically, away from the centre of the frame.
function photo(){
  const bars='101'+'0001101'+'0100111'+'0101111'+'0111101'+'0001001'+'0110011'+'01010'+'1000010'+'1000010'+'1000010'+'1110100'+'1000010'+'1100110'+'101';
  const width=800,height=600,pixels=new Uint8ClampedArray(width*height).fill(245);
  for(let y=0;y<bars.length*3;y++)if(bars[Math.floor(y/3)]==='1')
    for(let x=90;x<180;x++)pixels[(y+35)*width+x]=22;
  return {pixels,width,height};
}
test('lee el código vertical completo en una foto',()=>{
  const {pixels,width,height}=photo();
  const raw=new z.BinaryBitmap(new z.HybridBinarizer(new z.RGBLuminanceSource(pixels,width,height)));
  assert.throws(()=>new z.MultiFormatReader().decode(raw));
  assert.equal(decodeBarcode(z,pixels,width,height),'4006381333931');
});
test('recupera valores partidos por OCR entre líneas',()=>{
  const {fields}=parseNutritionLabel('Calorías\n180\nProteína\n7 g');
  assert.deepEqual(fields.map(f=>[f.name,f.value]),[['kcal',180],['protein',7]]);
});

test('lee un UPC de la referencia y lo equipara al GTIN del QR',()=>{
  const upc='710779770096';
  const l=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
  const right=upc.slice(6).split('').map(d=>l[d].replace(/[01]/g,bit=>bit==='1'?'0':'1')).join('');
  const bars='101'+upc.slice(0,6).split('').map(d=>l[d]).join('')+'01010'+right+'101';
  const width=456,height=170,pixels=new Uint8ClampedArray(width*height).fill(255);
  for(let y=18;y<142;y++)for(let x=0;x<bars.length*4;x++)if(bars[Math.floor(x/4)]==='1')pixels[y*width+38+x]=0;
  const code=decodeBarcode(z,pixels,width,height);
  assert.equal(isGTIN(code),true);
  assert.equal(sameBarcode(code,upc),true);
  assert.equal(sameBarcode(code,'00710779770096'),true);
  assert.equal(sameBarcode(code,'00710779770095'),false);
});

test('decodifica una imagen QR y reconoce identificadores y enlaces de productos',()=>{
  const link='https://id.gs1.org/01/00710779770096/10/LAB2026';
  const width=320,height=320;
  const matrix=new z.QRCodeWriter().encode(link,z.BarcodeFormat.QR_CODE,width,height,new Map());
  const pixels=Uint8ClampedArray.from({length:width*height},(_,i)=>matrix.get(i%width,Math.floor(i/width))?0:255);
  assert.equal(decodeBarcode(z,pixels,width,height),link);
  const inverted=pixels.map(shade=>255-shade);
  assert.equal(decodeBarcode(z,inverted,width,height),link);
  assert.deepEqual(productCode(link),{barcode:'00710779770096'});
  assert.deepEqual(productCode('(01)00710779770096(10)ABC'),{barcode:'00710779770096'});
  assert.deepEqual(productCode('https://marca.example/producto'),{qr:'https://marca.example/producto'});
  assert.deepEqual(productCode('EAN-ETIQUETA-LOTE',true),{qr:'EAN-ETIQUETA-LOTE'});
  assert.equal(productCode('texto escrito'),null);
});

test('Nutrition Facts con una porción de 500 ml y dos micronutrientes por línea',()=>{
  const label=`Nutrition Facts
1 serving per container
Serving size 17 fl oz (500 mL)
Amount per serving
Calories 270
% Daily Value*
Total Fat 8g 10%
Saturated Fat 1g 5%
Trans Fat Og
Cholesterol 25mg 8%
Sodium 360mg 16%
Total Carbohydrate 9g 3%
Dietary Fiber 3g 11%
Total Sugars 0g
Includes Og Added Sugars 0%
Protein 40g 80%
Vitamin D 2.5mcg 10% • Calcium 400mg 30%
Iron Omg 0% + Potassium 600mg 15%`;
  const result=parseNutritionLabel(label);
  assert.equal(result.ambiguousBasis,false);
  const values=Object.fromEntries(result.fields.map(({name,value})=>[name,value]));
  assert.deepEqual(labelBasis(values.serving),{measureAmount:500,measureUnit:'ml'});
  assert.deepEqual(values,{pack:1,serving:'17 fl oz (500 mL)',kcal:270,fat:8,saturated:1,trans:0,cholesterol:25,
    sodium:360,carbs:9,fiber:3,sugar:0,addedSugar:0,protein:40,vitD:2.5,calcium:400,iron:0,potassium:600});
  assert.deepEqual(result.dailyValues,{fat:10,saturated:5,cholesterol:8,sodium:16,carbs:3,fiber:11,
    addedSugar:0,protein:80,vitD:10,calcium:30,iron:0,potassium:15});
});

test('distingue cantidad del envase y columnas reales con bases diferentes',()=>{
  const concrete=parseNutritionLabel('Servings per container: about 2\nServing size\n  200 mL\nAmount per serving\nCalories 90');
  assert.equal(concrete.ambiguousBasis,false);
  assert.deepEqual(concrete.fields.map(({name,value})=>[name,value]),[['pack',2],['serving','200 mL'],['kcal',90]]);
  const twoColumns=parseNutritionLabel('Nutrientes por 100 g y por porción\nEnergía 270 kcal 135 kcal\nProteínas 40 g 20 g');
  assert.equal(twoColumns.ambiguousBasis,true);
  assert.equal(twoColumns.fields.length,0);
  const spanish=parseNutritionLabel('1 porción por envase\nTamaño de porción 1 botella (0,5 L)\nPor porción\nCalorías 270\nIncluye 0 g de azúcares añadidos\nPotasio 600mg');
  assert.deepEqual(labelBasis(spanish.fields.find(field=>field.name==='serving').value),{measureAmount:500,measureUnit:'ml'});
  assert.deepEqual(spanish.fields.map(({name,value})=>[name,value]),[['pack',1],['serving','1 botella (0,5 L)'],['kcal',270],['addedSugar',0],['potassium',600]]);
});

test('la segunda lectura recupera nutrientes de la misma porción y aparta valores contradictorios',()=>{
  const first=parseNutritionLabel('Serving size 17 fl oz (500 mL)\nCalories 270\nProtein 40g\nSodium 360mg');
  const second=parseNutritionLabel('Serving size 500 ml\nCalories 270\nTotal Fat 8g\nTotal Carbohydrate 9g\nSodium 390mg');
  const merged=combineLabelReads(first,second);
  assert.deepEqual(Object.fromEntries(merged.fields.map(({name,value})=>[name,value])),{serving:'17 fl oz (500 mL)',kcal:270,fat:8,carbs:9,protein:40});
  assert.deepEqual(merged.conflicts,['sodium']);
});

test('conserva la porción declarada, vitaminas en línea o separadas y cantidades no exactas',()=>{
  const result=parseNutritionLabel(`Nutrition Facts
About 8 servings per container
Serving size 2/3 cup
(55g)
Calories 230
Total Fat 8g 10%
Includes 10g Added Sugars 20%
Vitamin D 2mcg 10% Calcium 260mg 20% Iron 8mg 45% Potassium 240mg 6%
Folate 400mcg DFE (48mcg folic acid) 100%
Vitamin B12
0.5mcg
20%
Magnesium 1,100mg 274%
Selenium 11mcg 20%
Vitamin A 180mcg 20%
Vitamin E <1mg <1%
Vitamin C 15%`);
  assert.deepEqual(result.basis,{measureAmount:55,measureUnit:'grams'});
  const {pack,serving,grams,...values}=Object.fromEntries(result.fields.map(({name,value})=>[name,value]));
  assert.equal(pack,8);
  assert.equal(grams,55);
  assert.equal(result.approximatePack,true);
  assert.equal(serving,'2/3 cup (55g)');
  assert.deepEqual(values,{kcal:230,fat:8,addedSugar:10,vitD:2,calcium:260,iron:8,potassium:240,
    folate:400,folicAcid:48,b12:.5,magnesium:1100,selenium:11});
  assert.deepEqual(result.declared,{vitA:'180 µg',vitE:'<1 mg'});
  assert.deepEqual(result.dailyValues,{fat:10,addedSugar:20,vitD:10,calcium:20,iron:45,potassium:6,
    folate:100,b12:20,magnesium:274,selenium:20,vitA:20,vitE:'<1',vitC:15});
  const html=nutritionLabel({pack,serving,nutrients:values,labelInfo:result});
  assert.match(html,/Información nutricional/);
  assert.match(html,/Aprox\. 8 porciones por envase/);
  assert.match(html,/Calorías<\/strong><\/label><b>230<\/b>/);
  assert.match(html,/Vitamina B12[\s\S]*0\.5 µg/);
  assert.match(html,/&lt;1 mg/);
  assert.match(html,/% Valor diario/);
});

test('no mezcla dos columnas y completa los micronutrientes tras verificar dos valores de referencia',()=>{
  const bilingual=parseNutritionLabel('Información nutricional\nPor 100 ml\nEnergía 249 kJ / 60 kcal\nSodio 1.200 mg 52%\nVitamina B6 0,5 mg 30%');
  assert.deepEqual(bilingual.basis,{measureAmount:100,measureUnit:'ml'});
  assert.equal(bilingual.fields.find(field=>field.name==='sodium').value,1200);
  assert.equal(bilingual.fields.find(field=>field.name==='b6').value,.5);
  const duplicate=parseNutritionLabel('Serving size 30 g\nCalories 230 kcal 460 kcal\nSodium 20mg 1% 40mg 2%');
  assert.deepEqual(duplicate.fields.map(field=>field.name),['serving','grams']);
  const first=parseNutritionLabel('Serving size 55 g\nCalories 230\nTotal Fat 8g 10%');
  const second=parseNutritionLabel('Calories 230\nTotal Fat 8g 11%\nZinc 5mg 45%');
  const combined=combineLabelReads(first,second);
  assert.equal(combined.fields.find(field=>field.name==='zinc').value,5);
  assert.deepEqual(combined.dailyValues,{zinc:45});
});

test('Open Food Facts convierte las unidades y usa una sola base para toda la etiqueta',()=>{
  const perServing={serving_size:'1 bottle (340.194 g)',serving_quantity:340.194,serving_quantity_unit:'g',
    nutriments:{'energy-kcal_serving':270,proteins_serving:40,sodium_serving:.36,'vitamin-d_serving':.0000025,
      'vitamin-b12_serving':.0000005,calcium_100g:.118,iron_serving:0}};
  const label=catalogNutrition(perServing);
  assert.deepEqual(label.basis,{measureAmount:340.194,measureUnit:'grams'});
  assert.deepEqual(Object.fromEntries(label.fields.map(({name,value})=>[name,value])),{
    serving:'1 bottle (340.194 g)',kcal:270,protein:40,sodium:360,vitD:2.5,b12:.5,iron:0});
  const standard=catalogNutrition({serving_size:'250 ml',product_quantity_unit:'ml',nutriments:{'energy-kj_100g':418.4,
    sugars_100g:8,proteins_serving:4}});
  assert.deepEqual(standard.basis,{measureAmount:100,measureUnit:'ml'});
  assert.deepEqual(standard.fields.map(({name,value})=>[name,value]),[['serving','100 ml'],['kcal',100],['sugar',8]]);
});

test('la búsqueda reintenta un GTIN equivalente y rechaza los datos de otro producto',async t=>{
  const visited=[];
  t.mock.method(globalThis,'fetch',async url=>{
    visited.push(url.pathname);
    if(visited.length===1)return new Response(null,{status:404});
    return Response.json({status:1,product:{code:'0710779770096',product_name_es:'Batido de chocolate',brands:'Labrada',
      serving_size:'500 ml',nutriments:{'energy-kcal_serving':270}}});
  });
  const result=await lookupProduct('00710779770096');
  assert.deepEqual(visited,['/api/v2/product/00710779770096.json','/api/v2/product/0710779770096.json']);
  assert.equal(result.name,'Batido de chocolate');
  assert.equal(result.fields.find(field=>field.name==='kcal').value,270);
  assert.equal(await lookupProduct('4006381333931'),null);
});

test('las lecturas por distinta cantidad se revisan antes de copiar al formulario',()=>{
  const withServing=parseNutritionLabel('Serving size 500 mL\nCalories 270\nProtein 40g');
  const byWeight=parseNutritionLabel('Por 100 g\nCalorías 120\nProteína 8g');
  assert.equal(combineLabelReads(withServing,byWeight).ambiguousBasis,true);
  assert.deepEqual(combineLabelReads(withServing,byWeight).fields,[]);
  const withoutServing=parseNutritionLabel('Calories 100\nProtein 15g\nTotal Fat 4g\nTotal Carbohydrate 2g');
  assert.deepEqual(combineLabelReads(withServing,withoutServing),withServing);
});
