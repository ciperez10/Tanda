import {execFile} from 'node:child_process';
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

// Free Exercise DB, Unlicense, f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5.
const source = resolve(process.argv[2] || '');
const dist = join(dirname(fileURLToPath(import.meta.url)), 'dist');
const photoDir = join(dist, 'assets', 'exercises', 'open');
const rows = JSON.parse(await readFile(join(source, 'dist', 'exercises.json'), 'utf8'));
const imagemagick = promisify(execFile);

// These motions already have a Tanda identifier used by saved routines and sessions.
const equivalents = {
  Machine_Preacher_Curls: 'scottmachine',
  Machine_Bench_Press: 'chestpressmachine',
  Bent_Over_Barbell_Row: 'barbellrow',
  Hack_Squat: 'hacksquat',
  Leverage_Iso_Row: 'machinerow',
  'Front_Two-Dumbbell_Raise': 'frontdumbbellraise',
  Bicycling_Stationary: 'stationarybike',
  Standing_Dumbbell_Triceps_Extension: 'overheadtricepsdb',
  Romanian_Deadlift: 'barbellrdl',
  Triceps_Pushdown: 'pushdownbar',
  Machine_Shoulder_Military_Press: 'machineshoulderpress',
  Seated_Leg_Curl: 'seatedlegcurl',
  Dumbbell_Alternate_Bicep_Curl: 'altcurl',
  Plie_Dumbbell_Squat: 'sumosquatdb',
  Incline_Dumbbell_Press: 'inclinedbbench',
  Thigh_Adductor: 'adductormachine',
  Split_Squat_with_Dumbbells: 'bulgariansquat',
  Thigh_Abductor: 'abductormachine',
  Walking_Treadmill: 'treadmill',
  Butterfly: 'pecdeck',
  'Dips_-_Triceps_Version': 'dips',
  'Triceps_Pushdown_-_Rope_Attachment': 'pushdown',
  Dumbbell_Bench_Press: 'dbbench',
  Crunches: 'crunch',
  Plank: 'plank',
  'Jackknife_Sit-Up': 'vup',
  'Push-Up_Wide': 'widepush',
  'Decline_Push-Up': 'declinepush',
  Freehand_Jump_Squat: 'jumpsquat',
  Barbell_Curl: 'barcurl',
  Hammer_Curls: 'hammer',
  Standing_Biceps_Cable_Curl: 'cablecurl',
  Pullups: 'pullup',
  Seated_Cable_Rows: 'seatedrow',
  Barbell_Squat: 'backsquat',
  Leg_Press: 'legpress',
  Leg_Extensions: 'legextension',
  Lying_Leg_Curls: 'legcurl',
  Barbell_Hip_Thrust: 'hipthrust',
  Dumbbell_Lunges: 'lunge',
  'Barbell_Bench_Press_-_Medium_Grip': 'bench',
  'One-Arm_Dumbbell_Row': 'row',
  Dumbbell_Shoulder_Press: 'shoulder',
  Dumbbell_Bicep_Curl: 'curl',
  Pushups: 'pushup',
  'Wide-Grip_Lat_Pulldown': 'pulldown',
  Side_Lateral_Raise: 'lateral',
  Standing_Dumbbell_Calf_Raise: 'calf'
};

const equipment = {
  bands:'Bandas elásticas', barbell:'Barra', 'body only':'Peso corporal', cable:'Polea',
  dumbbell:'Mancuernas', 'e-z curl bar':'Barra Z', 'exercise ball':'Balón suizo',
  'foam roll':'Rodillo de espuma', kettlebells:'Pesas rusas', machine:'Máquina',
  'medicine ball':'Balón medicinal', other:'Otro equipo'
};
const muscles = {
  abdominals:'Abdomen', abductors:'Abductores de cadera', adductors:'Aductores de cadera',
  biceps:'Bíceps', calves:'Pantorrillas', chest:'Pecho', forearms:'Antebrazos',
  glutes:'Glúteos', hamstrings:'Isquiotibiales', lats:'Dorsales', 'lower back':'Espalda baja',
  'middle back':'Espalda media', neck:'Cuello', quadriceps:'Cuádriceps',
  shoulders:'Hombros', traps:'Trapecios', triceps:'Tríceps'
};
const categories = {
  strength:'Fuerza', stretching:'Estiramientos', plyometrics:'Pliometría',
  strongman:'Strongman', powerlifting:'Levantamiento de potencia', cardio:'Cardio',
  'olympic weightlifting':'Halterofilia'
};

const movementTerms = [
  [/\bdeadlifts?\b/, 'peso muerto'],
  [/\bsquats?\b/, 'sentadilla'],
  [/\blunges?\b/, 'zancada desplante'],
  [/\brows?\b|\browing\b/, 'remo'],
  [/\bpull ups?\b|\bpullups?\b|\bchin ups?\b/, 'dominada'],
  [/\bpulldowns?\b|\bpull downs?\b/, 'jalón'],
  [/\bpush ups?\b|\bpushups?\b/, 'flexiones lagartijas'],
  [/\bbench press\b/, 'press banca pecho'],
  [/\bshoulder press\b|\bmilitary press\b|\boverhead press\b/, 'press militar hombros'],
  [/\bdips?\b/, 'fondos paralelas'],
  [/\bcurls?\b/, 'curl flexión'],
  [/\bleg curls?\b/, 'curl femoral flexión de piernas'],
  [/\braises?\b/, 'elevación'],
  [/\bfly(es|s)?\b/, 'aperturas cristos'],
  [/\bextensions?\b/, 'extensión'],
  [/\bplanks?\b/, 'plancha'],
  [/\bcrunches\b|\bcrunch\b|\bsit ups?\b/, 'abdominales'],
  [/\bbridges?\b|\bhip thrusts?\b/, 'puente elevación cadera'],
  [/\bcalf\b|\bcalves\b/, 'gemelos pantorrillas'],
  [/\bstretch(es|ing)?\b/, 'estiramiento movilidad'],
  [/\bwalking\b|\bwalks?\b/, 'caminar caminata'],
  [/\brunning\b|\bjogging\b/, 'correr trotar'],
  [/\bbicycling\b|\bbike\b/, 'bicicleta'],
  [/\btreadmill\b/, 'cinta caminadora'],
  [/\belliptical\b/, 'elíptica'],
  [/\bstairmaster\b|\bstairs\b/, 'escaleras escaladora'],
  [/\bhip\b/, 'cadera'],
  [/\bknee\b/, 'rodilla'],
  [/\bhanging\b/, 'colgado'],
  [/\bincline\b|\binclined\b/, 'inclinado'],
  [/\bdecline\b|\bdeclined\b/, 'declinado'],
  [/\bseated\b/, 'sentado'],
  [/\bstanding\b/, 'de pie'],
  [/\blying\b|\bprone\b/, 'tumbado acostado'],
  [/\bone arm\b|\bsingle arm\b|\bsingle leg\b/, 'unilateral'],
  [/\balternat(e|ing)\b/, 'alterno'],
  [/\breverse\b/, 'invertido reverso'],
  [/\bfront\b/, 'frontal anterior'],
  [/\blateral\b|\bside\b/, 'lateral'],
  [/\bwide\b/, 'amplio'],
  [/\bclose grip\b|\bnarrow\b/, 'agarre cerrado'],
  [/\bsnatch\b/, 'arrancada'],
  [/\bclean\b/, 'cargada'],
  [/\bjerk\b/, 'envión'],
  [/\bswings?\b/, 'balanceo'],
  [/\bjumps?\b/, 'salto'],
  [/\bball\b/, 'balón pelota']
];

const definitions = {}, instructions = {}, aliases = {}, secondaryMuscles = {}, pictures = [];
const ids = new Set(rows.map(row => row.id));
for (const id of Object.keys(equivalents)) {
  if (!ids.has(id)) throw new Error('Falta una ficha equivalente en la fuente: ' + id);
}
for (const row of rows) {
  if (!row.name || !Array.isArray(row.primaryMuscles) || !Array.isArray(row.images)) {
    throw new Error('Ficha incompleta: ' + row.id);
  }
  const code = equivalents[row.id] || 'open-' + row.id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+$/,'');
  if(row.secondaryMuscles?.length)secondaryMuscles[code]=row.secondaryMuscles.map(key=>muscles[key]||key);
  if (Object.hasOwn(equivalents, row.id)) {
    aliases[code] = [aliases[code], row.name].filter(Boolean).join(' ');
    continue;
  }
  if (Object.hasOwn(definitions, code)) throw new Error('Identificador duplicado: ' + code);
  const name = row.name.toLowerCase().replace(/[-_]/g,' ');
  const tags = movementTerms.filter(([pattern]) => pattern.test(name)).map(([, terms]) => terms);
  if (/\bpress\b/.test(name)) {
    if (row.primaryMuscles.includes('chest')) tags.push('press banca pecho');
    if (row.primaryMuscles.includes('shoulders')) tags.push('press militar hombros');
  }
  const target = row.primaryMuscles.map(key => muscles[key] || key);
  const timed = row.category === 'cardio' || row.category === 'stretching';
  definitions[code] = {
    name:row.name, gear:equipment[row.equipment] || 'Equipo sin especificar',
    muscle:target.join(', '), category:categories[row.category], reps:timed ? 1 : 10,
    aliases:[...tags, ...(row.secondaryMuscles || []).map(key => muscles[key] || key)].join(' '),
    openCatalog:true, photoCount:row.images.length,
    ...(timed ? {timed:true} : {})
  };
  instructions[code] = row.instructions || [];
  for (const [index, file] of row.images.entries()) {
    if (!/^[A-Za-z0-9_&()'., -]+\/[0-9]+\.jpg$/.test(file)) {
      throw new Error('Ruta de foto no válida: ' + file);
    }
    pictures.push([join(source,'exercises',file),join(photoDir,`${code}-${index + 1}.webp`)]);
  }
}

if(!process.argv.includes('--metadata-only')){
  await mkdir(photoDir, {recursive:true});
  let nextPhoto = 0;
  await Promise.all(Array.from({length:4}, async () => {
    while (nextPhoto < pictures.length) {
      const [input, output] = pictures[nextPhoto++];
      await imagemagick('magick',[input,'-auto-orient','-resize','420x420>','-strip','-quality','68',output]);
    }
  }));
  await copyFile(join(source,'LICENSE.md'), join(photoDir,'LICENSE.txt'));
}
const constant = (key, value) => `export const ${key} = {\n${Object.entries(value)
  .map(([code, data]) => `  ${JSON.stringify(code)}:${JSON.stringify(data)}`).join(',\n')}\n};\n`;
await writeFile(join(dist, 'open-exercises.js'), '// Generated by preparar-catalogo.mjs from Free Exercise DB.\n'
  + constant('openExercises', definitions) + constant('openAliases', aliases)
  + constant('openInstructions', instructions));
await writeFile(join(dist,'open-muscles.js'),'// Generated by preparar-catalogo.mjs from Free Exercise DB.\n'
  +constant('openSecondaryMuscles',secondaryMuscles));
console.log(`${rows.length} fichas de origen · ${Object.keys(definitions).length} nuevas · ${Object.keys(aliases).length} equivalencias · ${pictures.length} fotos`);
