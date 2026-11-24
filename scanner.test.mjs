import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {combineLabelReads,labelBasis,parseNutritionLabel} from './dist/label-ocr.js';
import {decodeBarcode,isGTIN,productCode,sameBarcode} from './dist/barcode.js';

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
  assert.deepEqual(Object.fromEntries(merged.fields.map(({name,value})=>[name,value])),{serving:'500 ml',kcal:270,fat:8,carbs:9,protein:40});
  assert.deepEqual(merged.conflicts,['sodium']);
});

test('las lecturas por distinta cantidad se revisan antes de copiar al formulario',()=>{
  const withServing=parseNutritionLabel('Serving size 500 mL\nCalories 270\nProtein 40g');
  const byWeight=parseNutritionLabel('Por 100 g\nCalorías 120\nProteína 8g');
  assert.equal(combineLabelReads(withServing,byWeight).ambiguousBasis,true);
  assert.deepEqual(combineLabelReads(withServing,byWeight).fields,[]);
  const withoutServing=parseNutritionLabel('Calories 100\nProtein 15g\nTotal Fat 4g\nTotal Carbohydrate 2g');
  assert.deepEqual(combineLabelReads(withServing,withoutServing),withServing);
});
