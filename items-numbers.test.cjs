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

test('somas respeitam decimais em strings e valores formatados em reais',()=>{
  const parser=vm.runInNewContext(source.slice(source.indexOf('function toNumber('),source.indexOf('function isLikelyUrl('))+'\n({toNumber,parseBrazilianAmount});');
  assert.equal(parser.toNumber('151.23'),151.23);
  assert.equal(parser.toNumber('R$ 1.234,56'),1234.56);
  assert.equal(parser.toNumber('1.234.567'),1234567);
  assert.equal(parser.toNumber(''), '');
  assert.equal(parser.parseBrazilianAmount('1.234'),1234);
  const total=vm.runInNewContext(source.slice(source.indexOf('function totalOf('),source.indexOf('function isPending('))+'\ntotalOf;', {toNumber:parser.toNumber});
  assert.equal(total({valor:'10.50',quantidade:'2.5'}),26.25);
});

test('barras e percentuais refletem os totais calculados por categoria',()=>{
  const html={innerHTML:'',bars:[],querySelectorAll(){this.bars=[{style:{}},{style:{}},{style:{}}];return this.bars;}};
  const context={dashboardScopedItems:()=>[{item:{categoria:'Obra',valor:1000,quantidade:2}},{item:{categoria:'Móveis',valor:1000,quantidade:1}},{item:{categoria:'Diversos',valor:0,quantidade:1}}],
    groupBy:(rows,fn)=>rows.reduce((acc,row)=>{const k=fn(row);(acc[k]??=[]).push(row);return acc;},{}),
    totalOf:item=>item.valor*item.quantidade,sum:(rows,fn)=>rows.reduce((a,r)=>a+fn(r),0),
    document:{getElementById:id=>id==='categorySort'?{value:'total'}:html},money:new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}),
    escapeHtml:String,isPendingForUnit:()=>false,Intl};
  const begin=source.indexOf('function renderCategoryBars() {'), end=source.indexOf('function renderStatusDonut()',begin);
  vm.runInNewContext(source.slice(begin,end)+'\nrenderCategoryBars();',context);
  assert.deepEqual(html.bars.map(b=>b.style.width),['100%','50%','0%']);
  assert.match(html.innerHTML,/66,7% do total/);
  assert.match(html.innerHTML,/33,3% do total/);
});
