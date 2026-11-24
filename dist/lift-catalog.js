import {openExercises} from './open-exercises.js';
import {hasBlocks} from './series-blocks.js';

// 2024 Adult Compendium, Conditioning Exercise: 02054, 02052 and 02022.
// Category estimates, not measurements of individual lifts.
export const newLifts={
  dips:{name:'Fondos de tríceps en paralelas',gear:'Paralelas · peso corporal',muscle:'Tríceps y pecho',reps:8},
  pushdown:{name:'Extensión de tríceps en polea alta',gear:'Polea con cuerda',muscle:'Tríceps',reps:10,aliases:'Extensión de tríceps con cuerda'},
  frontdb:{name:'Sentadilla frontal con dos mancuernas',gear:'Mancuernas',muscle:'Cuádriceps y glúteos',reps:8},
  dbbench:{name:'Press de pecho con mancuernas',gear:'Banco plano y mancuernas',muscle:'Pecho y tríceps',reps:10,aliases:'Press de banca con mancuernas'},
  twist:{name:'Giro ruso con mancuerna',gear:'Mancuerna',muscle:'Oblicuos',reps:10},
  crunch:{name:'Crunch abdominal',gear:'Peso corporal',muscle:'Recto abdominal',reps:10},
  legraise:{name:'Elevación de piernas tumbado',gear:'Peso corporal',muscle:'Flexores de cadera y abdomen',reps:10},
  plank:{name:'Plancha de antebrazos',gear:'Peso corporal',muscle:'Abdomen y estabilizadores del tronco',reps:1,aliases:'Plancha abdominal'},
  vup:{name:'Abdominal en V (V-up)',gear:'Peso corporal',muscle:'Abdomen y flexores de cadera',reps:8},
  widepush:{name:'Flexiones con manos abiertas',gear:'Peso corporal',muscle:'Pecho y tríceps',reps:10},
  diamond:{name:'Flexiones diamante',gear:'Peso corporal',muscle:'Tríceps y pecho',reps:8},
  declinepush:{name:'Flexiones declinadas',gear:'Banco · peso corporal',muscle:'Pecho, tríceps y hombros',reps:8},
  jumpsquat:{name:'Sentadilla con salto',gear:'Peso corporal',muscle:'Cuádriceps, glúteos y pantorrillas',reps:8},
  burpee:{name:'Burpee',gear:'Peso corporal',muscle:'Cuerpo completo',reps:8},
  burpeepull:{name:'Burpee con dominada',gear:'Barra fija · peso corporal',muscle:'Cuerpo completo y dorsales',reps:5},
  barcurl:{name:'Curl de bíceps con barra',gear:'Barra',muscle:'Bíceps',reps:10},
  hammer:{name:'Curl martillo de pie',gear:'Mancuernas',muscle:'Braquial y bíceps',reps:10,aliases:'Curl de bíceps de martillo'},
  cablecurl:{name:'Curl de bíceps en polea baja',gear:'Polea baja',muscle:'Bíceps',reps:10},
  pullup:{name:'Dominadas pronas',gear:'Barra fija · peso corporal',muscle:'Dorsales',reps:6},
  seatedrow:{name:'Remo sentado en polea',gear:'Polea baja',muscle:'Dorsales y espalda media',reps:10},
  backsquat:{name:'Sentadilla trasera con barra',gear:'Barra',muscle:'Cuádriceps y glúteos',reps:8},
  legpress:{name:'Prensa de piernas inclinada',gear:'Prensa de 45°',muscle:'Cuádriceps y glúteos',reps:10},
  bodylunge:{name:'Zancada al frente sin peso',gear:'Peso corporal',muscle:'Cuádriceps y glúteos',reps:10},
  legextension:{name:'Extensión de rodilla en máquina',gear:'Máquina de extensión',muscle:'Cuádriceps',reps:10,aliases:'Extensión de piernas'},
  legcurl:{name:'Curl femoral tumbado',gear:'Máquina de curl femoral',muscle:'Isquiotibiales',reps:10,aliases:'Curl de piernas acostado'}
};

// Cada ficha tiene dos fotos locales de Free Exercise DB.
export const photographedExercises = {
  scottmachine: {
    name:'Curl de bíceps Scott en máquina', gear:'Máquina Scott', muscle:'Bíceps', reps:10,
    technique:'Ajusta el asiento para apoyar los brazos en el cojín. Flexiona los codos y baja las asas despacio.'
  },
  chestpressmachine: {
    name:'Press de banca en máquina', gear:'Máquina de press de pecho', muscle:'Pecho, tríceps y hombros', reps:10,
    technique:'Ajusta el asiento para que las asas queden a la altura del pecho. Apoya la espalda, empuja al frente y vuelve con control.'
  },
  barbellrow: {
    name:'Remo con barra', gear:'Barra', muscle:'Espalda y bíceps', reps:10,
    technique:'Inclina el torso desde la cadera, con las rodillas ligeramente flexionadas. Lleva la barra hacia el abdomen sin balancearte.'
  },
  hacksquat: {
    name:'Sentadilla en la máquina Hack', gear:'Máquina Hack', muscle:'Cuádriceps y glúteos', reps:10,
    technique:'Apoya hombros y espalda en la máquina. Flexiona las rodillas en un recorrido cómodo y empuja con los pies bien apoyados.'
  },
  machinerow: {
    name:'Remo en máquina', gear:'Máquina de remo sentado', muscle:'Espalda y bíceps', reps:10,
    technique:'Ajusta el asiento y apoya el pecho en el cojín. Lleva las asas hacia las costillas y extiende los brazos con control.'
  },
  frontdumbbellraise: {
    name:'Elevación frontal con mancuernas', gear:'Mancuernas', muscle:'Hombros', reps:12,
    technique:'De pie, eleva ambas mancuernas al frente hasta la altura de los hombros y bájalas sin balancear el tronco.'
  },
  stationarybike: {
    name:'Bicicleta ergométrica', gear:'Bicicleta estática', muscle:'Cuádriceps, glúteos y pantorrillas', reps:1,
    cardio:true, aliases:'Cardio bicicleta fija bicicleta estacionaria',
    technique:'Ajusta el sillín para que la rodilla quede levemente flexionada en el punto bajo del pedal. Pedalea a un ritmo que puedas sostener.'
  },
  overheadtricepsdb: {
    name:'Extensión de tríceps de pie con mancuerna', gear:'Mancuerna', muscle:'Tríceps', reps:10,
    aliases:'Extensión de tríceps en pie mancuernas por encima de la cabeza',
    technique:'Sujeta la mancuerna con ambas manos. Flexiona los codos para bajarla detrás de la cabeza y vuelve a subirla con control.'
  },
  barbellrdl: {
    name:'Peso muerto rumano con barra', gear:'Barra', muscle:'Isquiotibiales, glúteos y espalda baja', reps:8,
    aliases:'Peso muerto rumano stiff barra',
    technique:'Lleva la cadera hacia atrás con las rodillas ligeramente flexionadas. Mantén la barra cerca de las piernas y vuelve a erguirte.'
  },
  pushdownbar: {
    name:'Extensión de tríceps en polea con barra', gear:'Polea alta y barra recta', muscle:'Tríceps', reps:10,
    technique:'Mantén los codos junto al tronco. Baja la barra extendiendo los codos y controla la vuelta.'
  },
  machineshoulderpress: {
    name:'Press militar sentado en máquina', gear:'Máquina de press de hombros', muscle:'Hombros y tríceps', reps:10,
    technique:'Ajusta el asiento para comenzar con las asas cerca de los hombros. Empuja hacia arriba con la espalda apoyada.'
  },
  seatedlegcurl: {
    name:'Curl de piernas sentado en máquina', gear:'Máquina de curl femoral sentado', muscle:'Isquiotibiales', reps:10,
    aliases:'Curl femoral sentado',
    technique:'Alinea la rodilla con el eje de la máquina y ajusta los rodillos. Flexiona las rodillas y vuelve con control.'
  },
  altcurl: {
    name:'Curl de bíceps alterno con mancuernas', gear:'Mancuernas', muscle:'Bíceps', reps:10,
    technique:'Flexiona un codo mientras giras la palma hacia arriba. Baja esa mancuerna y repite con el otro brazo.'
  },
  sumosquatdb: {
    name:'Sentadilla sumo con mancuerna', gear:'Mancuerna', muscle:'Cuádriceps, aductores y glúteos', reps:10,
    aliases:'Sentadilla sumo mancuernas',
    technique:'Separa los pies y orienta las puntas ligeramente hacia fuera. Baja con la mancuerna entre las piernas y empuja el suelo para subir.'
  },
  inclinedbbench: {
    name:'Press de banca inclinado con mancuernas', gear:'Banco inclinado y mancuernas', muscle:'Pecho, hombros y tríceps', reps:10,
    technique:'Apoya la espalda en el banco inclinado. Baja las mancuernas a los lados del pecho y empújalas hacia arriba con control.'
  },
  adductormachine: {
    name:'Aductores en máquina', gear:'Máquina de aductores de cadera', muscle:'Aductores de cadera', reps:12,
    technique:'Coloca las almohadillas en la cara interna de los muslos. Junta las piernas y vuelve a abrirlas despacio.'
  },
  bulgariansquat: {
    name:'Sentadilla búlgara con mancuernas', gear:'Banco y mancuernas', muscle:'Cuádriceps y glúteos', reps:8,
    technique:'Apoya el pie trasero sobre un banco bajo y estable. Baja flexionando la pierna delantera y empuja con ese pie para subir.'
  },
  abductormachine: {
    name:'Abductores en máquina', gear:'Máquina de abductores de cadera', muscle:'Glúteo medio y abductores de cadera', reps:12,
    technique:'Apoya la parte externa de los muslos en las almohadillas. Abre las rodillas con control y vuelve a juntarlas.'
  },
  treadmill: {
    name:'Cinta de correr', gear:'Cinta de correr', muscle:'Cuádriceps, glúteos y pantorrillas', reps:1,
    cardio:true, aliases:'Cardio caminadora banda caminata carrera',
    technique:'Arranca a baja velocidad y aumenta el ritmo gradualmente. Reduce la velocidad antes de detenerte.'
  },
  pecdeck: {
    name:'Aperturas en máquina (mariposa)', gear:'Máquina de mariposa', muscle:'Pecho', reps:12,
    aliases:'Cristos mariposa máquina pec deck',
    technique:'Ajusta el asiento para que los brazos queden a la altura del pecho. Acerca las asas entre sí y vuelve a abrir con control.'
  }
};

export const illustrated=new Set([...Object.keys(newLifts),'bench','pushup','pulldown','curl','lateral']);
export const technique={
  ...Object.fromEntries(Object.entries(photographedExercises).map(([code, exercise]) => [code, exercise.technique])),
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
  if(code==='stationarybike')return 6.8; // 2024 Adult Compendium 01200.
  if(Object.hasOwn(openExercises,code))return openExercises[code].category==='Fuerza'?3.5:null;
  if(Object.hasOwn(photographedExercises,code))return photographedExercises[code].cardio?null:3.5;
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
export function recordedActiveMs(set){
  if(set.recordedSeconds>0)return set.recordedSeconds*1000;
  if(hasBlocks(set))return set.blockMs;
  return Number.isFinite(set.began)&&Number.isFinite(set.finished)?set.finished-set.began:null;
}
export function activeMinutes(item){
  if('estimatedMinutes' in item)return item.estimatedMinutes;
  if(item.minutes>0)return item.minutes;
  const times=item.sets.filter(set=>set.done).map(recordedActiveMs);
  return times.length&&times.every(ms=>Number.isFinite(ms)&&ms>0)?times.reduce((sum,ms)=>sum+ms,0)/60000:null;
}
