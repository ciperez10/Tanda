import {openSecondaryMuscles} from './open-muscles.js';
import {btn,esc} from './ui.js';

export const muscleLabels={
  shoulders:'Hombros',chest:'Pectorales',biceps:'Bíceps',abs:'Abdomen',obliques:'Oblicuos',forearms:'Antebrazos',
  abductors:'Abductores',adductors:'Aductores',quads:'Cuádriceps',traps:'Trapecios',triceps:'Tríceps',
  back:'Espalda media',lats:'Dorsales',lumbar:'Lumbares',glutes:'Glúteos',hamstrings:'Isquiotibiales',calves:'Pantorrillas',
  hip:'Flexores de cadera',neck:'Cuello',full:'Cuerpo completo',cardio:'Cardio',other:'Sin clasificar'
};
const muscleTerms={
  shoulders:/hombro|deltoid/,chest:/pecho|pectoral/,biceps:/biceps|\bbraquial\b/,abs:/abdom|\bcore\b|tronco/,
  obliques:/oblicuo/,forearms:/antebrazo/,abductors:/abductor/,adductors:/\b(?:aductor|adductor)/,quads:/cuadriceps/,
  traps:/trapecio/,triceps:/triceps/,back:/espalda media|espalda alta|romboid/,lats:/dorsal/,lumbar:/lumbar|espalda baja/,
  glutes:/gluteo/,hamstrings:/isquiotibial|femoral/,calves:/pantorrilla|gemelo|soleo/,hip:/flexor(?:es)? de cadera/,
  neck:/cuello|cervical/,full:/cuerpo completo/
};
const additional={
  goblet:['glutes','abs'],rdl:['glutes','lumbar'],hipthrust:['hamstrings'],lunge:['glutes','adductors'],
  bench:['triceps','shoulders'],row:['biceps','forearms','lats'],shoulder:['triceps'],curl:['forearms'],
  pullup:['biceps','forearms'],barbellrow:['lats','biceps','lumbar'],machinerow:['lats','shoulders'],
  pulldown:['biceps','back'],hammer:['forearms'],cablecurl:['forearms'],pushup:['triceps','shoulders','abs'],
  plank:['shoulders','glutes'],
  'open-rope-jumping':['calves','glutes'], 'open-rowing-stationary':['lats','back','glutes','hamstrings'],
  'open-running-treadmill':['glutes','hamstrings','calves'], 'open-jogging-treadmill':['glutes','hamstrings','calves']
};
const obliqueMovements=/^open-(?:.*\boblique\b|.*\bside-bends?\b|cross-body-crunch|.*\brussian-twists?\b|standing-cable-wood-chop|side-(?:bridge|jackknife)|pallof-press)/;
const normalized=value=>String(value??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function regions(value){
  const text=normalized(value);
  const matches=Object.entries(muscleTerms).filter(([,pattern])=>pattern.test(text)).map(([id])=>id);
  if(/\bespalda\b/.test(text)&&!matches.some(id=>['back','lats','lumbar'].includes(id)))matches.push('back');
  return matches;
}
const musclesByDefinition=new WeakMap();
export function catalogMuscles(code,exercise){
  const cached=musclesByDefinition.get(exercise);
  if(cached)return cached;
  const cardio=exercise.cardio||normalized(exercise.category)==='cardio';
  const described=regions(exercise.muscle);
  let primary=cardio?['cardio']:described;
  if(code==='pulldown'&&normalized(exercise.muscle)==='espalda')primary=['lats'];
  if(obliqueMovements.test(code)&&described.length===1&&described[0]==='abs')primary=['obliques'];
  if(/^open-.*\bhip-flex(?:or|ion)s?\b/.test(code)&&described[0]==='quads')primary=['hip'];
  const secondary=[...new Set([...described,...regions((openSecondaryMuscles[code]||[]).join(' ')),...(additional[code]||[])])]
    .filter(id=>!primary.includes(id));
  const result={primary:primary.length?primary:['other'],secondary};
  musclesByDefinition.set(exercise,result);
  return result;
}

const views={
  front:[['shoulders',38,22,'left'],['chest',59,27,'right'],['biceps',36,34,'left'],['abs',53,37,'right'],
    ['obliques',44,45,'left'],['forearms',72,48,'right'],['abductors',40,57,'left'],['adductors',55,61,'right'],['quads',44,69,'left']],
  back:[['traps',55,20,'right'],['triceps',34,34,'left'],['back',55,30,'right'],['lats',58,40,'right'],
    ['lumbar',46,43,'left'],['glutes',56,53,'right'],['hamstrings',43,66,'left'],['calves',44,84,'left']]
};
export function musclePicker(hasUnclassified=false){
  const pick=(id,cls='button small',extra='')=>btn('catalog-muscle-pick',esc(muscleLabels[id]||'Todos'),id==='cardio'?'fire':'',cls,
    `data-value="${id}" aria-pressed="${!id}" ${extra}`);
  return `<section id="catalog-muscle-map" class="muscle-map" aria-label="Mapa muscular" hidden>
    <div class="muscle-view-bar"><div class="muscle-view-switch" role="group" aria-label="Vista del cuerpo">
      ${btn('catalog-muscle-side','Frente','','button small','data-value="front" aria-pressed="true"')}
      ${btn('catalog-muscle-side','Espalda','','button small','data-value="back" aria-pressed="false"')}</div>${pick('')}</div>
    ${Object.entries(views).map(([side,pins])=>`<div class="muscle-map-body" data-muscle-view="${side}" ${side==='back'?'hidden':''}>
      <div class="muscle-map-visual"><img src="./assets/muscle-map.webp" alt=""></div>
      ${pins.map(([id,x,y,align])=>pick(id,'muscle-pin '+align,`style="--pin-x:${x}%;--pin-y:${y}%"`)).join('')}</div>`).join('')}
    <div class="muscle-extra">${['cardio','full','neck','hip',...(hasUnclassified?['other']:[])].map(id=>pick(id)).join('')}</div></section>`;
}

export function updateMusclePicker(catalog){
  const selected=catalog.querySelector('#catalog-muscle').value;
  catalog.querySelector('[data-act="catalog-muscle-map"] span').textContent=muscleLabels[selected]||'Todos los músculos';
  for(const button of catalog.querySelectorAll('[data-act="catalog-muscle-pick"]')){
    button.setAttribute('aria-pressed',String(button.dataset.value===selected));
  }
}

export function controlMusclePicker(root,action,button){
  const catalog=root.querySelector('[data-catalog-mode]');
  const map=catalog?.querySelector('#catalog-muscle-map');
  if(!map)return false;
  const toggle=catalog.querySelector('[data-act="catalog-muscle-map"]');
  if(action==='catalog-muscle-side'){
    for(const panel of map.querySelectorAll('[data-muscle-view]'))panel.hidden=panel.dataset.muscleView!==button.dataset.value;
    for(const view of map.querySelectorAll('[data-act="catalog-muscle-side"]'))view.setAttribute('aria-pressed',String(view===button));
    return false;
  }
  if(action==='catalog-muscle-map'){
    map.hidden=!map.hidden;
    toggle.setAttribute('aria-expanded',String(!map.hidden));
    return false;
  }
  const picked=button.dataset.value;
  if(picked&&!Object.hasOwn(muscleLabels,picked))return false;
  catalog.querySelector('#catalog-muscle').value=picked||'';
  map.hidden=true;
  toggle.setAttribute('aria-expanded','false');
  root.scrollTop=0;
  toggle.focus({preventScroll:true});
  return true;
}
