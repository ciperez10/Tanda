import test from 'node:test';
import assert from 'node:assert/strict';
import {readBasis,readPortion,portionLabel,gramsPerServing,portionFields,ingredientFields,readIngredient} from './dist/food-units.js';

const form=rows=>new Map(Object.entries(rows));
test('ingredientes convierten cantidades a referencias y se pueden editar sin perder la medida',()=>{
  const milk={id:'leche',name:'Leche',serving:'200 ml'};
  assert.match(ingredientFields(milk,1.5),/value="300"/);
  assert.equal(readIngredient(form({'part-leche':'300','unit-leche':'ml'}),milk),1.5);
  assert.equal(readIngredient(form({'part-leche':'1,5','unit-leche':'servings'}),milk),1.5);
  assert.equal(readIngredient(form({'part-leche':'0','unit-leche':'ml'}),milk),0);
  assert.equal(readIngredient(form({}),milk),0);
  assert.ok(Number.isNaN(readIngredient(form({'part-leche':'300','unit-leche':'grams'}),milk)));
});
for(const [unit,amount,consumed] of [['grams','40','65'],['ml','200','300'],['units','2','3'],['servings','1','0,5']]){
  test('referencia y diario en '+unit,()=>{
    const food=readBasis(form({baseUnit:unit,baseAmount:amount}));
    const entry=readPortion(form({portionUnit:unit,qty:consumed}),food);
    assert.equal(entry.qty,Number(consumed.replace(',','.'))/Number(amount));
    assert.equal(entry.amountUnit,unit);
    assert.ok(portionLabel(entry));
    assert.match(portionFields({...food,nutrients:{kcal:100}},entry),new RegExp('value="'+unit+'"'));
  });
}
test('los ml y unidades solo tienen equivalencia de masa si está declarada',()=>{
  const liquid=readBasis(form({baseUnit:'ml',baseAmount:'250'}));
  assert.equal(gramsPerServing(liquid),null);
  assert.equal(readPortion(form({portionUnit:'grams',qty:'200'}),liquid),null);
  const units=readBasis(form({baseUnit:'units',baseAmount:'2',equivalentGrams:'80'}));
  assert.equal(readPortion(form({portionUnit:'grams',qty:'60'}),units).qty,.75);
});
test('edita comidas antiguas con su propia referencia y evita perder el descriptor original',()=>{
  const old={serving:'1 taza',grams:40};
  assert.equal(readBasis(form({baseUnit:'servings',baseAmount:'1',equivalentGrams:'40'}),old).serving,'1 taza');
  const logged={serving:'1 taza',qty:.5,grams:20};
  assert.equal(gramsPerServing(logged),40);
  assert.equal(readPortion(form({portionUnit:'grams',qty:'60'}),logged).qty,1.5);
  assert.equal(readPortion(form({portionUnit:'ml',qty:'60'}),logged),null);
  assert.equal(readPortion(form({portionUnit:'grams',qty:'0'}),old),null);
  assert.equal(readPortion(form({portionUnit:'grams',qty:'65'}),{serving:'1 ración de la preparación',grams:130}).qty,.5);
});
