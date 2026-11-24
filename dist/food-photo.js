export const fullPhoto = Object.freeze({left:0, top:0, right:1, bottom:1});

function canvasOf(width,height){
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(width));
  canvas.height=Math.max(1,Math.round(height));
  return canvas;
}

function drawArea(image,width,height,area,longest,maxScale){
  const left=Math.floor(area.left*width), top=Math.floor(area.top*height);
  const w=Math.max(1,Math.ceil(area.right*width)-left), h=Math.max(1,Math.ceil(area.bottom*height)-top);
  const scale=Math.min(maxScale,longest/Math.max(w,h));
  const target=canvasOf(w*scale,h*scale), ctx=target.getContext('2d');
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,target.width,target.height);
  ctx.drawImage(image,left,top,w,h,0,0,target.width,target.height);
  return target;
}

export async function prepareFoodPhoto(file,longest=2000,maxScale=2){
  const url=URL.createObjectURL(file), image=new Image();
  try{
    image.src=url;
    await image.decode();
    if(!image.naturalWidth||!image.naturalHeight)throw new Error('Imagen ilegible.');
    return drawArea(image,image.naturalWidth,image.naturalHeight,fullPhoto,longest,maxScale);
  }finally{URL.revokeObjectURL(url);}
}

export function cropFoodPhoto(image,area=fullPhoto,longest=2000,maxScale=2){
  if(area===fullPhoto&&Math.max(image.width,image.height)<=longest&&maxScale===1)return image;
  return drawArea(image,image.width,image.height,area,longest,maxScale);
}

export function rotateFoodPhoto(image){
  const target=canvasOf(image.height,image.width), ctx=target.getContext('2d');
  ctx.translate(target.width,0);
  ctx.rotate(Math.PI/2);
  ctx.drawImage(image,0,0);
  return target;
}

export function grayPixels(rgba){
  const gray=new Uint8ClampedArray(rgba.length/4);
  for(let i=0;i<gray.length;i++)gray[i]=(rgba[i*4]+2*rgba[i*4+1]+rgba[i*4+2])/4;
  return gray;
}

export function contrastFoodPhoto(image){
  const target=canvasOf(image.width,image.height), ctx=target.getContext('2d');
  ctx.drawImage(image,0,0);
  const frame=ctx.getImageData(0,0,target.width,target.height);
  const gray=grayPixels(frame.data), hist=new Uint32Array(256);
  for(const shade of gray)hist[shade]++;
  const threshold=gray.length*.025;
  let dark=0, bright=255;
  for(let count=hist[dark];count<threshold&&dark<255;)count+=hist[++dark];
  for(let count=hist[bright];count<threshold&&bright>0;)count+=hist[--bright];
  if(bright-dark<24)return image;
  const factor=255/(bright-dark);
  for(let i=0;i<gray.length;i++){
    const shade=(gray[i]-dark)*factor, pixel=i*4;
    frame.data[pixel]=frame.data[pixel+1]=frame.data[pixel+2]=shade;
  }
  ctx.putImageData(frame,0,0);
  return target;
}
