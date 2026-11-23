export function decodeBarcode(z,pixels,width,height){
  const formats=['EAN_13','EAN_8','UPC_A','UPC_E','CODE_128','ITF'].map(key=>z.BarcodeFormat[key]);
  const hints=new Map([[z.DecodeHintType.POSSIBLE_FORMATS,formats],[z.DecodeHintType.TRY_HARDER,true]]);
  const reader=new z.MultiFormatReader();
  function read(data,w,h){
    const source=new z.RGBLuminanceSource(data,w,h);
    const bitmap=new z.BinaryBitmap(new z.HybridBinarizer(source));
    const value=reader.decode(bitmap,hints).getText();
    if(!/^\d{6,32}$/.test(value))throw new Error('Código no numérico');
    return value;
  }
  try{return read(pixels,width,height);}
  catch{
    const rotated=new Uint8ClampedArray(pixels.length);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)rotated[x*height+height-1-y]=pixels[y*width+x];
    return read(rotated,height,width);
  }
}
