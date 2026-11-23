// 2024 Adult Compendium, Conditioning Exercise: 02054, 02052 and 02022.
// Category estimates, not measurements of individual lifts.
export const newLifts={
  barcurl:{name:'Curl de bíceps con barra',gear:'Barra',muscle:'Bíceps',reps:10},
  hammer:{name:'Curl martillo de pie',gear:'Mancuernas',muscle:'Braquial y bíceps',reps:10},
  cablecurl:{name:'Curl de bíceps en polea baja',gear:'Polea baja',muscle:'Bíceps',reps:10},
  pullup:{name:'Dominadas pronas',gear:'Barra fija · peso corporal',muscle:'Dorsales',reps:6},
  seatedrow:{name:'Remo sentado en polea',gear:'Polea baja',muscle:'Dorsales y espalda media',reps:10},
  backsquat:{name:'Sentadilla trasera con barra',gear:'Barra',muscle:'Cuádriceps y glúteos',reps:8},
  legpress:{name:'Prensa de piernas inclinada',gear:'Prensa de 45°',muscle:'Cuádriceps y glúteos',reps:10},
  bodylunge:{name:'Zancada al frente sin peso',gear:'Peso corporal',muscle:'Cuádriceps y glúteos',reps:10},
  legextension:{name:'Extensión de rodilla en máquina',gear:'Máquina de extensión',muscle:'Cuádriceps',reps:10},
  legcurl:{name:'Curl femoral tumbado',gear:'Máquina de curl femoral',muscle:'Isquiotibiales',reps:10}
};
export const illustrated=new Set([...Object.keys(newLifts),'bench','pushup','pulldown']);
export const technique={
  barcurl:'Sujeta la barra con las palmas hacia arriba. Flexiona los codos manteniendo el tronco quieto y controla la bajada.',
  hammer:'Mantén los pulgares hacia arriba durante todo el recorrido. Acerca las mancuernas a los hombros sin balancearlas.',
  cablecurl:'De pie frente a la polea baja, toma el agarre con las palmas hacia arriba y flexiona los codos junto al cuerpo.',
  bench:'Apoya ambos pies y estabiliza los hombros sobre el banco. Baja la barra de forma controlada hacia el pecho y vuelve a empujar.',
  pushup:'Apoya manos y puntas de los pies. Acerca el pecho al suelo y empuja manteniendo alineados tronco y cadera.',
  pullup:'Cuelga de una barra fija con las palmas hacia delante. Lleva los codos hacia abajo y controla el descenso.',
  seatedrow:'Con los pies apoyados y el tronco estable, lleva el agarre hacia las costillas bajas. Extiende los brazos con control.',
  pulldown:'Ajusta el apoyo de los muslos. Lleva la barra por delante de la cara hacia la parte alta del pecho y controla la vuelta.',
  backsquat:'Apoya la barra sobre la musculatura de la espalda alta. Flexiona caderas y rodillas con los pies apoyados y vuelve a subir.',
  legpress:'Mantén la pelvis y la espalda apoyadas en el respaldo. Baja la plataforma hasta donde puedas conservar esos apoyos y empuja con ambos pies.',
  bodylunge:'Da un paso hacia delante y flexiona ambas rodillas. Empuja con la pierna delantera para volver al inicio.',
  legextension:'Alinea la rodilla con el eje de la máquina y coloca el rodillo por encima del tobillo. Extiende las rodillas y baja con control.',
  legcurl:'Túmbate boca abajo con las rodillas alineadas con el eje. Flexiónalas contra el rodillo manteniendo la pelvis apoyada.'
};
export function referenceMet(code){
  if(!illustrated.has(code))return null;
  if(code==='backsquat')return 5;
  if(['pushup','bodylunge','pullup'].includes(code))return 3.8;
  return 3.5;
}
export function activeRate(code,personalRate,kg){
  if(Number.isFinite(personalRate))return personalRate;
  const met=referenceMet(code);
  return met && Number.isFinite(kg) && kg>0?(met-1)*3.5*kg/200:null;
}
export function activeMinutes(item){
  if(item.minutes>0)return item.minutes;
  const sets=item.sets.filter(t=>t.done);
  return sets.length && sets.every(t=>Number.isFinite(t.began)&&Number.isFinite(t.finished)&&t.finished>t.began)?
    sets.reduce((sum,t)=>sum+(t.finished-t.began)/60000,0):null;
}
