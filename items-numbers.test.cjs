const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(__dirname + '/app.js', 'utf8');
const begin = source.indexOf('function handleItemsTableEdit(event) {');
const end = source.indexOf('\ndocument.getElementById("itemsTable").addEventListener', begin);
assert.ok(begin >= 0 && end > begin);

function scenario(field, value, valueAsNumber, badInput = false, type = 'input') {
  const writes = [];
  const row = {dataset:{id:'item-1'},querySelector:()=>({textContent:''})};
  const control = {dataset:{field}, value, valueAsNumber, validity:{badInput}};
  const context = {updateItem:(...args)=>writes.push(args),items:[{id:'item-1'}],itemsContextUnit:()=>null,
    itemForUnit:item=>item,totalOf:()=>0,money:{format:()=>''},renderItemsTable:()=>{}};
  const handler=vm.runInNewContext(source.slice(begin,end)+'\nhandleItemsTableEdit;',context);
  handler({type,target:{closest:selector=>selector==='tr'?row:control}});
  return writes;
}

test('valores decimais do campo numérico são enviados como números sem perda de casas',()=>{
  const calls=scenario('valor','151.23',151.23);
  assert.equal(calls[0][2],151.23);
  assert.equal(calls[0][3].render,false);
  assert.equal(scenario('quantidade','1.5',1.5)[0][2],1.5);
});
test('campo numérico vazio pode ser limpo e entrada incompleta não sobrescreve o valor',()=>{
  assert.equal(scenario('valor','',NaN)[0][2],'');
  assert.equal(scenario('valor','',NaN,true).length,0);
});
