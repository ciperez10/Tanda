import assert from 'node:assert/strict';
import test from 'node:test';
import {dayOverview,historyPage,recordedDates} from './dist/daily-history.js';
import {initialState} from './dist/model.js';

test('historial une fechas reales y distingue cantidades pendientes y registros cero',()=>{
  const s=initialState(),key='2025-03-04';
  s.habits=[];s.weights={'2025-03-03':80};
  s.steps={manual:{'2025-03-02':0}};
  s.food={days:{[key]:{entries:[{qty:1.5,nutrients:{kcal:150}}]},'2025-03-05':{entries:[],water:0},'2025-03-06':{entries:[],water:null}}};
  s.history=[{day:key,id:'first',name:'Caminata',kind:'cardio',ms:420000,activeKcal:45,cardio:{km:.7},hasPhoto:true},{day:key,id:'second',name:'Fuerza',ms:180000,activeKcal:null}];
  assert.deepEqual(recordedDates(s),['2025-03-05',key,'2025-03-03','2025-03-02']);
  const d=dayOverview(s,key);
  assert.equal(d.ms,600000);assert.equal(d.intake,225);assert.equal(d.total,null);assert.equal(d.burned,null);
  const html=historyPage(s,{historyTab:'sessions'});
  assert.match(html,/data-act="history-photo" data-id="first"/);assert.match(html,/data-act="record" data-id="second"/);
  assert.match(html,/data-act="history-food-day"/);assert.match(html,/225 kcal/);
});
test('metas diarias cuentan tareas completadas ese día y excluyen rastreos y tareas antiguas',()=>{
  const s=initialState(),key='2025-03-04',start='2025-03-01';
  const habit=(type,days)=>({type,start,days,rules:[{from:start,mode:'daily'}]});
  s.habits=[habit('good',[key]),habit('bad',[key]),habit('track',[key]),habit('task',[key]),habit('task',[start])];
  const d=dayOverview(s,key);assert.equal(d.goalCount,3);assert.equal(d.achieved,2);
});
