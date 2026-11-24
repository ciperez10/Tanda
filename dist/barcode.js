import {grayPixels,prepareFoodPhoto} from './food-photo.js';

export const maxQRLength=2048;

export function isGTIN(value){
  if(typeof value!=='string'||!/^(?:\d{8}|\d{12,14})$/.test(value))return false;
  let sum=0, weight=3;
  for(let i=value.length-2;i>=0;i--){sum+=Number(value[i])*weight;weight=4-weight;}
  return (10-sum%10)%10===Number(value.at(-1));
}

export function sameBarcode(a,b){
  return !!a&&!!b&&(a===b||isGTIN(a)&&isGTIN(b)&&a.padStart(14,'0')===b.padStart(14,'0'));
}

export function productCode(value,fromPhoto=false){
  const text=String(value??'').trim();
  if(!text||text.length>maxQRLength||/[\0\r\n]/.test(text))return null;
  const element=/^\(01\)(\d{14})(?=$|\()/.exec(text)||/^(?:\]Q[13]|\]d2|\u001d)?01(\d{14})(?=$|\u001d)/.exec(text);
  if(isGTIN(element?.[1]))return {barcode:element[1]};
  if(/^\d{6,32}$/.test(text))return {barcode:text};
  if(/^https?:\/\//i.test(text)){
    try{
      const url=new URL(text);
      const code=url.pathname.match(/\/(?:01|gtin)\/(\d{8,14})(?:\/|$)/i)?.[1]??
        url.searchParams.get('gtin')??url.searchParams.get('01');
      if(isGTIN(code))return {barcode:code};
      return {qr:text};
    }catch{return null;}
  }
  return fromPhoto?{qr:text}:null;
}

export async function lookupProductName(code){
  if(!isGTIN(code))return '';
  const url=new URL(`https://world.openfoodfacts.org/api/v2/product/${code}.json`);
  url.searchParams.set('fields','code,product_name_es,product_name');
  const abort=new AbortController(), deadline=setTimeout(()=>abort.abort(),6000);
  try{
    const response=await fetch(url,{credentials:'omit',redirect:'error',signal:abort.signal,
      headers:{'X-User-Agent':'Tanda Gym Diary (https://tanda-diario-de-gimnasio.ciperez.chatgpt.site)'}});
    if(!response.ok)return '';
    const data=await response.json(), product=data.product;
    if(data.status!==1||!sameBarcode(String(product?.code??data.code??''),code))return '';
    return [product?.product_name_es,product?.product_name].find(name=>typeof name==='string'&&name.trim())?.trim().slice(0,100)??'';
  }finally{clearTimeout(deadline);}
}

let decoderLoading;
export function barcodeReader(){
  if(window.ZXing)return Promise.resolve(window.ZXing);
  if(!decoderLoading)decoderLoading=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=new URL('./assets/scanner/zxing.min.js',import.meta.url).href;
    const failed=()=>{decoderLoading=null;reject(new Error('No se pudo abrir el lector.'));};
    script.onload=()=>window.ZXing?resolve(window.ZXing):failed();script.onerror=failed;document.head.append(script);
  });
  return decoderLoading;
}

export async function scanCodePhoto(file){
  const z=await barcodeReader(), canvas=await prepareFoodPhoto(file,2400,1), {width,height}=canvas;
  const data=canvas.getContext('2d').getImageData(0,0,width,height).data;
  return decodeBarcode(z,grayPixels(data),width,height);
}

export function decodeBarcode(z,pixels,width,height,retry=true){
  const formats=['EAN_13','EAN_8','UPC_A','UPC_E','CODE_128','ITF','QR_CODE','DATA_MATRIX'].map(key=>z.BarcodeFormat[key]);
  const hints=new Map([[z.DecodeHintType.POSSIBLE_FORMATS,formats],[z.DecodeHintType.TRY_HARDER,true]]);
  const reader=new z.MultiFormatReader();
  function read(data,w,h,inverted=false){
    const source=new z.RGBLuminanceSource(data,w,h);
    const bitmap=new z.BinaryBitmap(new z.HybridBinarizer(inverted?source.invert():source));
    const decoded=reader.decode(bitmap,hints), value=decoded.getText(), format=decoded.getBarcodeFormat();
    if(format===z.BarcodeFormat.QR_CODE||format===z.BarcodeFormat.DATA_MATRIX){
      if(!productCode(value,true))throw new Error('Código QR vacío o ilegible');
    }else if(!/^\d{6,32}$/.test(value))throw new Error('Código de barras no numérico');
    return value;
  }
  try{return read(pixels,width,height);}
  catch(error){
    if(!retry)throw error;
    const rotated=new Uint8ClampedArray(pixels.length);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)rotated[x*height+height-1-y]=pixels[y*width+x];
    try{return read(rotated,height,width);}
    catch{
      try{return read(pixels,width,height,true);}
      catch{return read(rotated,height,width,true);}
    }
  }
}
