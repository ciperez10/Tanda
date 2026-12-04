import test from 'node:test';
import assert from 'node:assert/strict';
import {orderedSlots,dropOrder} from './dist/todo-drag.js';
test('arrastra al principio y al final sin alterar los datos',()=>{
  const ids=['a','b','c','d'];
  assert.deepEqual(dropOrder(ids,0,3),['b','c','d','a']);
  assert.deepEqual(dropOrder(ids,3,0),['d','a','b','c']);
  assert.deepEqual(dropOrder(ids,1,1),ids);
  assert.equal(ids[0],'a');
});
test('el orden visible se conserva aunque existan filtros, otra ordenación o cambios simultáneos',()=>{
  const rows=['c','oculta','a','b','nueva'].map(id=>({id}));
  const moved=orderedSlots(rows,['b','eliminada','a','c']);
  assert.deepEqual(moved.map(x=>x.id),['b','oculta','a','c','nueva']);
  assert.equal(moved[1],rows[1]);
  assert.equal(moved[0],rows[3]);
});
