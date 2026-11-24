import {barcodeReader,decodeBarcode} from './barcode.js';
import {grayPixels} from './food-photo.js';
import {ic} from './ui.js';

export function codeCameraControls(){
  return `<button type="button" class="button wide code-camera-start" data-code-start>${ic('camera',18)} Escanear en vivo</button>
    <div data-code-camera hidden>
      <div class="code-camera-frame"><video muted playsinline aria-label="Vista de la cámara"></video></div>
      <button type="button" class="button small" data-code-stop>Detener cámara</button>
    </div>`;
}

export function setupCodeCamera(root,status,onCode){
  const start=root.querySelector('[data-code-start]'), panel=root.querySelector('[data-code-camera]');
  const stopButton=panel.querySelector('[data-code-stop]'), video=panel.querySelector('video');
  const dialog=root.closest('dialog');
  let stream, timer, watcher, generation=0;
  const visible=()=>root.isConnected&&(!dialog||dialog.open)&&!document.hidden;
  const stopTracks=media=>media?.getTracks().forEach(track=>track.stop());
  function stop(){
    generation++;
    clearTimeout(timer);
    stopTracks(stream);stream=null;
    if(video.srcObject){video.pause();video.srcObject=null;}
    panel.hidden=true;start.hidden=false;
    watcher?.disconnect();watcher=null;
    document.removeEventListener('visibilitychange',verifyOpen);
    window.removeEventListener('pagehide',stop);
  }
  function verifyOpen(){if(!visible())stop();}
  stopButton.onclick=()=>{
    stop();status.textContent='Cámara detenida.';start.focus({preventScroll:true});
  };
  start.onclick=async()=>{
    if(!navigator.mediaDevices?.getUserMedia){status.textContent='Puedes usar una foto del código o escribir sus números.';return;}
    if(!visible()||!panel.hidden)return;
    const run=++generation, active=()=>run===generation&&visible();
    start.hidden=true;panel.hidden=false;status.textContent='Abriendo la cámara…';
    stopButton.focus({preventScroll:true});
    watcher=new MutationObserver(verifyOpen);
    watcher.observe(dialog||document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
    document.addEventListener('visibilitychange',verifyOpen);
    window.addEventListener('pagehide',stop);
    try{
      const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
      if(!active()){stopTracks(media);return;}
      stream=media;video.srcObject=stream;video.muted=true;
      await video.play();
      const z=await barcodeReader();
      if(!active())return;
      status.textContent='Encuadra el código completo y mantén la cámara firme.';
      const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true});
      if(!ctx)throw new Error('Cámara sin lector de imagen');
      function frame(){
        if(!active())return;
        const {videoWidth:w,videoHeight:h}=video;
        if(w&&h&&video.readyState>=2){
          const scale=Math.min(1,840/Math.max(w,h));
          const width=Math.max(1,Math.round(w*scale)), height=Math.max(1,Math.round(h*scale));
          if(canvas.width!==width)canvas.width=width;
          if(canvas.height!==height)canvas.height=height;
          let decoded;
          try{
            ctx.drawImage(video,0,0,width,height);
            decoded=decodeBarcode(z,grayPixels(ctx.getImageData(0,0,width,height).data),width,height,false);
          }catch{/* Wait for a readable frame. */}
          if(decoded){stop();onCode(decoded);return;}
        }
        timer=setTimeout(frame,260);
      }
      frame();
    }catch{
      if(!active())return;
      stop();status.textContent='Prueba con una foto o escribe el código del envase.';
    }
  };
  return stop;
}
