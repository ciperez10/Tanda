// 2024 Adult Compendium, Conditioning Exercise: 02054, 02052 and 02022.
// Category estimates, not measurements of individual lifts.
export const newLifts={
  dips:{name:'Fondos de tríceps en paralelas',gear:'Paralelas · peso corporal',muscle:'Tríceps y pecho',reps:8},
  pushdown:{name:'Extensión de tríceps en polea alta',gear:'Polea con cuerda',muscle:'Tríceps',reps:10},
  frontdb:{name:'Sentadilla frontal con dos mancuernas',gear:'Mancuernas',muscle:'Cuádriceps y glúteos',reps:8},
  dbbench:{name:'Press de pecho con mancuernas',gear:'Banco plano y mancuernas',muscle:'Pecho y tríceps',reps:10},
  twist:{name:'Giro ruso con mancuerna',gear:'Mancuerna',muscle:'Oblicuos',reps:10},
  crunch:{name:'Crunch abdominal',gear:'Peso corporal',muscle:'Recto abdominal',reps:10},
  legraise:{name:'Elevación de piernas tumbado',gear:'Peso corporal',muscle:'Flexores de cadera y abdomen',reps:10},
  plank:{name:'Plancha de antebrazos',gear:'Peso corporal',muscle:'Abdomen y estabilizadores del tronco',reps:1},
  vup:{name:'Abdominal en V (V-up)',gear:'Peso corporal',muscle:'Abdomen y flexores de cadera',reps:8},
  widepush:{name:'Flexiones con manos abiertas',gear:'Peso corporal',muscle:'Pecho y tríceps',reps:10},
  diamond:{name:'Flexiones diamante',gear:'Peso corporal',muscle:'Tríceps y pecho',reps:8},
  declinepush:{name:'Flexiones declinadas',gear:'Banco · peso corporal',muscle:'Pecho, tríceps y hombros',reps:8},
  jumpsquat:{name:'Sentadilla con salto',gear:'Peso corporal',muscle:'Cuádriceps, glúteos y pantorrillas',reps:8},
  burpee:{name:'Burpee',gear:'Peso corporal',muscle:'Cuerpo completo',reps:8},
  burpeepull:{name:'Burpee con dominada',gear:'Barra fija · peso corporal',muscle:'Cuerpo completo y dorsales',reps:5},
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
export const illustrated=new Set([...Object.keys(newLifts),'bench','pushup','pulldown','curl','lateral']);
export const technique={
  lateral:'Eleva las mancuernas hacia los lados hasta la altura de los hombros, con los codos ligeramente flexionados. Baja con control.',
  dips:'Sostente sobre las paralelas y flexiona los codos hasta un recorrido cómodo. Empuja las barras para volver arriba.',
  pushdown:'Sujeta la cuerda y mantén los codos junto al tronco. Extiende los brazos hacia abajo y controla la vuelta.',
  frontdb:'Apoya una mancuerna en cada hombro. Flexiona caderas y rodillas manteniendo los pies apoyados y vuelve a levantarte.',
  dbbench:'Túmbate en un banco plano, con los pies firmes. Empuja ambas mancuernas desde los lados del pecho y baja con control.',
  curl:'De pie, flexiona los codos llevando las palmas hacia arriba. Mantén el tronco quieto al subir y bajar las mancuernas.',
  twist:'Siéntate con las rodillas flexionadas y los pies apoyados. Gira el pecho y la carga juntos en un recorrido cómodo. Cuenta un giro a cada lado como un ciclo.',
  crunch:'Con los pies apoyados, acerca las costillas a la pelvis hasta despegar los omóplatos. Evita tirar del cuello.',
  legraise:'Túmbate boca arriba y eleva ambas piernas. Al bajar, limita el recorrido al que puedas controlar sin arquear la espalda.',
  plank:'Apoya antebrazos y puntas de los pies, con los codos debajo de los hombros. Mantén alineados cabeza, cadera y talones mientras respiras.',
  vup:'Eleva el tronco y las piernas a la vez y acerca las manos a las espinillas. Desciende de forma controlada.',
  widepush:'Apoya las manos algo más abiertas que los hombros. Flexiona los codos y empuja manteniendo el tronco alineado.',
  diamond:'Coloca las manos juntas bajo el pecho, con pulgares e índices próximos. Desciende con los codos cerca del cuerpo y empuja.',
  declinepush:'Apoya los pies en un banco estable y las manos en el suelo. Mantén alineado el cuerpo al bajar y subir.',
  jumpsquat:'Desde la sentadilla, impulsa el cuerpo hacia arriba. Aterriza suavemente y recupera el equilibrio antes de repetir.',
  burpee:'Apoya las manos, lleva los pies atrás hasta la plancha, recógelos y salta hacia arriba. Cuenta la secuencia completa como una repetición.',
  burpeepull:'Haz el burpee bajo una barra fija. Al incorporarte, agarra la barra, completa la dominada y regresa al suelo con control.',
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
  if(['goblet','rdl','hipthrust','lunge','row','shoulder','calf'].includes(code))return 3.5;
  if(!illustrated.has(code))return null;
  if(['backsquat','frontdb'].includes(code))return 5;
  if(['pushup','bodylunge','pullup','widepush','diamond','declinepush','dips'].includes(code))return 3.8;
  if(['plank','crunch'].includes(code))return 2.8;
  if(['legraise','vup'].includes(code))return 3;
  if(code==='jumpsquat')return 6.5;
  if(['burpee','burpeepull'].includes(code))return 7.5;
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
