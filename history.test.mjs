import assert from 'node:assert/strict';
import test from 'node:test';
import {dayOverview,historyPage,historyRange,periodOverview,recordedDates} from './dist/daily-history.js';
import {foodPage} from './dist/food.js';
import {initialState} from './dist/model.js';
import {weightComparison,weightOverview,weightPhotoPair} from './dist/weight.js';
import {advanceToday,calendarState,navigateCalendar} from './dist/week-calendar.js';

test('historial sombrea los siete días de Semana y muestra el mes que se consulta',()=>{
  const s=initialState(),ui={historyPeriod:'week',historyDay:'2025-01-31'};
  assert.equal((historyPage(s,ui).match(/class="fd-date [^"]*\bin-week\b/g)||[]).length,7);
  ui.historyPeriod='month';
  const january=historyPage(s,ui);
  assert.doesNotMatch(january,/class="fd-date [^"]*\bin-week\b/);
  assert.match(january,/calendar-month[\s\S]*?<span>Enero de 2025<\/span>/);
  assert.match(january,/aria-label="Mes siguiente"/);
  assert.equal(navigateCalendar(ui,'history-next'),'historial');
  assert.equal(ui.historyDay,'2025-02-28');
  assert.match(historyPage(s,ui),/calendar-month[\s\S]*?<span>Febrero de 2025<\/span>/);
  ui.historyPeriod='week';
  assert.equal(navigateCalendar(ui,'history-next'),'historial');
  assert.equal(ui.historyDay,'2025-03-07');
});

test('al cambiar el día los calendarios que siguen Hoy avanzan y conservan las otras fechas',()=>{
  const previous='2026-11-29',today='2026-11-30';
  const ui={day:previous,habitStart:'2026-11-24',todoDay:previous,todoStart:'2026-11-23',
    foodDay:'2026-11-21',foodStart:'2026-11-16',historyDay:previous,historyStart:'2026-11-23',historyPage:4};
  advanceToday(ui,previous,today);
  for(const view of ['entrenar','habitos','pendientes','historial'])assert.equal(calendarState(ui,view,today).key,today);
  assert.equal(ui.todoStart,undefined);
  assert.equal(ui.historyPage,0);
  assert.equal(calendarState(ui,'comida',today).key,'2026-11-21');
  assert.equal(ui.foodStart,'2026-11-16');
});

test('historial une fechas reales y distingue cantidades pendientes y registros cero',()=>{
  const s=initialState(),key='2025-03-04';
  s.habits=[];s.weights={'2025-03-03':80};
  s.steps={manual:{'2025-03-02':0}};
  s.food={days:{[key]:{entries:[{qty:1.5,nutrients:{kcal:150}}]},'2025-03-05':{entries:[],water:0},'2025-03-06':{entries:[],water:null}}};
  s.history=[{day:key,id:'first',name:'Caminata',kind:'cardio',ms:420000,activeKcal:45,cardio:{km:.7},hasPhoto:true},{day:key,id:'second',name:'Fuerza',ms:180000,activeKcal:null}];
  assert.deepEqual(recordedDates(s),['2025-03-05',key,'2025-03-03','2025-03-02']);
  const d=dayOverview(s,key);
  assert.equal(d.ms,600000);assert.equal(d.intake,225);assert.equal(d.total,null);assert.equal(d.burned,null);
  const html=historyPage(s,{historyTab:'sessions',historyPeriod:'all'});
  assert.match(html,/data-act="history-photo" data-id="first"/);assert.match(html,/data-act="record" data-id="second"/);
  assert.match(html,/data-act="history-food-day"/);assert.match(html,/225 kcal/);
});
test('metas diarias cuentan tareas completadas ese día y excluyen rastreos y tareas antiguas',()=>{
  const s=initialState(),key='2025-03-04',start='2025-03-01';
  const habit=(type,days)=>({type,start,days,rules:[{from:start,mode:'daily'}]});
  s.habits=[habit('good',[key]),habit('bad',[key]),habit('track',[key]),habit('task',[key]),habit('task',[start])];
  const d=dayOverview(s,key);assert.equal(d.goalCount,3);assert.equal(d.achieved,2);
});

test('el balance del periodo empareja comida completa y gasto del mismo día',()=>{
  const s=initialState(),partial='2025-03-03',full='2025-03-04',unknown='2025-03-05',pending='2025-03-06';
  const entry=kcal=>({qty:1,nutrients:{kcal}});
  s.profile={from:partial,weightKg:80,age:30,heightCm:180,sex:'male',activity:'1.4',overrides:{kcal:1804}};
  s.history=[{id:'cardio',kind:'cardio',day:partial,activeKcal:373},{id:'gasto-pendiente',day:pending,activeKcal:null}];
  s.food={days:{
    [partial]:{entries:[entry(1220)]},
    [full]:{complete:true,entries:[entry(2600)]},
    [unknown]:{complete:true,entries:[entry(250),entry(null)]},
    [pending]:{complete:true,entries:[entry(2000)]}
  }};
  assert.equal(Math.round(dayOverview(s,partial).balance),-1645);
  const daily=historyPage(s,{historyPeriod:'day',historyDay:partial});
  assert.match(daily,/Déficit del día<\/h3>[\s\S]*?<strong>1,645 kcal<\/strong><small>Provisional<\/small>/);
  assert.doesNotMatch(daily,/Diario parcial/);
  assert.match(daily,/Gasto total estimado<\/span><b>2,865 kcal<\/b>/);
  assert.equal(daily.match(/1,220 kcal/g)?.length,1);
  const food=foodPage(s,{foodDay:partial});
  assert.match(food,/<details class="fd-energy-balance"><summary><span>Déficit del día<small>Provisional<\/small><\/span>\s*<strong>1,645 kcal<\/strong>/);
  assert.match(food,/Gasto total estimado<\/dt><dd>2,865 kcal<\/dd>/);
  assert.match(food,/Ejercicio incluido<\/dt><dd>373 kcal<\/dd>/);
  assert.doesNotMatch(food,/De los cuales, en reposo|Gasto sin ejercicio/);
  assert.match(historyPage(s,{historyPeriod:'day',historyDay:full}),/Superávit del día<\/h3>[\s\S]*?<strong>108 kcal<\/strong><small>Estimado<\/small>/);
  assert.match(historyPage(s,{historyPeriod:'day',historyDay:unknown}),/Faltan calorías en una o más comidas[\s\S]*data-complete="kcal"/);
  s.history[1].name='Sesión de fuerza';
  assert.match(historyPage(s,{historyPeriod:'day',historyDay:pending}),/Faltan las calorías activas de Sesión de fuerza[\s\S]*data-act="workout-energy" data-id="gasto-pendiente"/);
  const range=historyRange('week',full,partial,'2025-03-07');
  assert.deepEqual(range,{start:partial,end:'2025-03-07'});
  const result=periodOverview(s,range);
  assert.equal(result.intake,6070);
  assert.equal(result.fullCalorieDays,3);
  assert.equal(result.matchedDays,1);
  assert.equal(result.matchedIntake,2600);
  assert.equal(Math.round(result.balance),108);
  const weekly=historyPage(s,{historyPeriod:'week',historyDay:full});
  assert.match(weekly,/<details class="history-calculation"><summary><span>Cálculo · 1 de 4 días con comida<\/span>/);
  assert.match(weekly,/Comida incluida<\/dt><dd>2,600 kcal<\/dd>/);
  assert.match(weekly,/Gasto de esos días<\/dt><dd>2,492 kcal<\/dd>/);
  assert.match(weekly,/Comida del periodo<\/span><b>6,070 kcal<\/b>/);
  assert.match(weekly,/<details class="history-plan-review">/);
  assert.doesNotMatch(weekly,/Calorías completas en |Sin registro comparable la semana anterior|reserva sin registrar/);
});

test('la variación de un pesaje usa el anterior y excluye pesajes de después del periodo',()=>{
  const s=initialState();
  s.weights={'2025-03-01':84,'2025-03-04':82.5,'2025-04-01':83};
  s.weightPhotos={'2025-03-04':'weight-progress'};
  const one=weightOverview(s,'2025-03-04','2025-03-04');
  assert.equal(one.change,-1.5);
  assert.deepEqual(one.latest,{day:'2025-03-04',kg:82.5,photo:'weight-progress'});
  const none=weightOverview(s,'2025-03-05','2025-03-31');
  assert.equal(none.change,null);
  assert.equal(none.latestKnown.kg,82.5);
  assert.equal(weightOverview(s,'2025-04-01','2025-04-30').change,.5);
});

test('Peso compara dos tramos consecutivos de siete días al cierre de la fecha consultada',()=>{
  const s=initialState();
  s.settings.unit='kg';
  s.weights={
    '2025-02-28':145,'2025-03-01':82,'2025-03-07':81,
    '2025-03-08':79.5,'2025-03-13':0,'2025-03-14':80.5,'2025-03-15':124
  };
  const ui={historyPeriod:'day',historyDay:'2025-03-14',historyTab:'weight'};
  const view=historyPage(s,ui);
  assert.match(view,/Último pesaje<\/p><p class="weight-reading"><strong>80\.5<\/strong>/);
  assert.match(view,/Promedio de 7 días<\/p>\s*<p class="weight-reading"><strong>80<\/strong>/);
  assert.match(view,/−1\.5 kg<\/strong>\s*<span>Frente a los 7 días anteriores/);
  assert.match(view,/2 pesajes recientes · 2 anteriores/);
  assert.doesNotMatch(view,/IMC y promedio semanal/);
  s.weights={'2025-03-14':80.5};
  const first=historyPage(s,ui);
  assert.match(first,/Por comparar/);
  assert.match(first,/1 pesaje reciente · 0 anteriores/);
});

test('comparar fotos usa dos pesajes distintos del periodo si están disponibles',()=>{
  const s=initialState();
  s.settings.unit='kg';
  s.weights={'2025-03-01':84,'2025-03-04':82.5,'2025-04-01':83,'2025-04-05':82};
  s.weightPhotos={'2025-03-01':'first'};
  assert.equal(weightPhotoPair(s,'2025-03-01','2025-03-31'),null);
  Object.assign(s.weightPhotos,{'2025-03-04':'second','2025-04-01':'third'});
  const march=weightPhotoPair(s,'2025-03-01','2025-03-31');
  assert.deepEqual(march,{before:'2025-03-01',after:'2025-03-04'});
  assert.deepEqual(weightPhotoPair(s,'2025-04-01','2025-04-30'),{before:'2025-03-01',after:'2025-04-01'});
  const compared=weightComparison(s,march);
  assert.match(compared,/Bajaste 1.5 kg/);
  assert.match(compared,/data-photo="first"/);
  assert.match(compared,/data-photo="second"/);
  assert.doesNotMatch(compared,/data-photo="third"/);
});
