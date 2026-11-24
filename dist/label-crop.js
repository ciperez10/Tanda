import {cropFoodPhoto,fullPhoto,rotateFoodPhoto} from './food-photo.js';

const cropPresets={
  full:fullPhoto,
  left:{...fullPhoto,right:.65},
  center:{...fullPhoto,left:.17,right:.83},
  right:{...fullPhoto,left:.35}
};

export function labelCropControls(){
  return `<details class="credits" data-ocr-adjust hidden><summary>Recortar o girar foto</summary>
    <p class="form-help">Arrastra sobre la tabla o elige una zona de la foto.</p>
    <div class="ocr-picture"><img alt="Foto para encuadrar la tabla" draggable="false"><span data-ocr-area aria-hidden="true"></span></div>
    <div class="ocr-picture-actions">
      <select aria-label="Zona de la foto"><option value="full">Foto completa</option><option value="left">Izquierda</option>
      <option value="center">Centro</option><option value="right">Derecha</option><option value="manual" disabled>Recorte manual</option></select>
      <button type="button" class="button small" data-ocr-rotate>Girar 90°</button>
    </div><button type="button" class="button wide" data-ocr-retry>Volver a leer</button></details>`;
}

export function setupLabelCrop(panel,source,read){
  const picture=panel.querySelector('.ocr-picture'), img=picture.querySelector('img'), marker=panel.querySelector('[data-ocr-area]');
  const select=panel.querySelector('select'), turn=panel.querySelector('[data-ocr-rotate]'), retry=panel.querySelector('[data-ocr-retry]');
  let image=source, area=fullPhoto, drag;
  const draw=box=>{
    marker.hidden=box===fullPhoto;
    marker.style.left=box.left*100+'%';marker.style.top=box.top*100+'%';
    marker.style.width=(box.right-box.left)*100+'%';marker.style.height=(box.bottom-box.top)*100+'%';
  };
  const preview=()=>{img.src=cropFoodPhoto(image,fullPhoto,960,1).toDataURL('image/jpeg',.78);draw(area);};
  const clamp=value=>Math.min(1,Math.max(0,value));
  const position=event=>{
    const rect=img.getBoundingClientRect();
    return rect.width&&rect.height?{x:clamp((event.clientX-rect.left)/rect.width),y:clamp((event.clientY-rect.top)/rect.height)}:null;
  };
  function endDrag(event,keep){
    if(!drag||drag.id!==event.pointerId)return;
    if(keep&&drag.box&&drag.box.right-drag.box.left>=.05&&drag.box.bottom-drag.box.top>=.05){
      area=drag.box;select.value='manual';
    }
    drag=null;draw(area);
  }
  picture.onpointerdown=event=>{
    if(retry.disabled||event.button!==0||drag)return;
    const start=position(event);
    if(!start)return;
    drag={id:event.pointerId,start};
    picture.setPointerCapture?.(event.pointerId);
  };
  picture.onpointermove=event=>{
    if(!drag||drag.id!==event.pointerId)return;
    const end=position(event), start=drag.start;
    if(!end)return;
    drag.box={left:Math.min(start.x,end.x),top:Math.min(start.y,end.y),right:Math.max(start.x,end.x),bottom:Math.max(start.y,end.y)};
    draw(drag.box);
  };
  picture.onpointerup=event=>{picture.onpointermove(event);endDrag(event,true);};
  picture.onpointercancel=event=>endDrag(event,false);
  picture.onlostpointercapture=picture.onpointercancel;
  select.onchange=()=>{area=cropPresets[select.value]??area;draw(area);};
  turn.onclick=()=>{image=rotateFoodPhoto(image);area=fullPhoto;select.value='full';preview();};
  retry.onclick=()=>{panel.open=false;read(cropFoodPhoto(image,area,2000,area===fullPhoto?1:2));};
  select.value='full';panel.hidden=false;preview();
}
