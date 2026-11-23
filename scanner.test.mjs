import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {parseNutritionLabel} from './dist/label-ocr.js';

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
test('lee el código vertical completo en una foto',async()=>{
  const {pixels,width,height}=photo();
  const raw=new z.BinaryBitmap(new z.HybridBinarizer(new z.RGBLuminanceSource(pixels,width,height)));
  assert.throws(()=>new z.MultiFormatReader().decode(raw));
  const {decodeBarcode}=await import('./dist/barcode.js');
  assert.equal(decodeBarcode(z,pixels,width,height),'4006381333931');
});
test('recupera valores partidos por OCR entre líneas',()=>{
  const {fields}=parseNutritionLabel('Calorías\n180\nProteína\n7 g');
  assert.deepEqual(fields.map(f=>[f.name,f.value]),[['kcal',180],['protein',7]]);
});
