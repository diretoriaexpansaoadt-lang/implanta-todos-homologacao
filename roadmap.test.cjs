const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

global.window = {};
require('./roadmap.js');

// Exercise the same validator used by the HTTP endpoint without starting a server.
const server = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
const start = server.indexOf('function roadmapError(');
const end = server.indexOf('function synchronizeUsers(', start);
assert.ok(start >= 0 && end > start, 'Backend validator must be available for the contract test');
const validate = vm.runInNewContext(server.slice(start, end) + '\nvalidateRoadmapSteps;');
const tick = () => new Promise((resolve) => setImmediate(resolve));
function makeStep(id, title, order) {
  return { id, title, category: 'Obras', phase: 'Pré-inauguração', status: 'A fazer', essential: false, dependencies: [], notes: '', order };
}
function setup(steps, onSave, options = {}) {
  const root = {
    innerHTML: '', contains: () => true, querySelector: () => null, bars: [],
    querySelectorAll(selector) {
      assert.equal(selector, '[data-progress]');
      this.bars = Array.from(this.innerHTML.matchAll(/data-progress="(\d+)"/g), (match) => ({ dataset: { progress: match[1] }, style: {} }));
      return this.bars;
    },
  };
  window.ImplementationRoadmap.render(root, {
    unit: { id: 'unidade-1', name: 'Unidade & Centro' },
    units: [{ id: 'unidade-1', name: 'Unidade & Centro' }],
    steps, onSave, onSelectUnit() {}, canEdit: true, ...options,
  });
  function click(action, id, value) {
    root.onclick({ target: { closest: () => ({ dataset: { action, id, value } }) } });
  }
  function change(action, id, value, checked) {
    root.onchange({ target: { dataset: { action, id }, value, checked } });
  }
  return { root, click, change };
}

test('adding and moving steps sends consecutive orders accepted by the backend', async () => {
  const writes = [];
  const ui = setup([makeStep('one', 'Primeiro', 0), makeStep('two', 'Segundo', 1)], async (steps) => {
    validate(steps); // The real endpoint rejects missing or invalid order and dependencies.
    writes.push(steps);
  });
  ui.click('screen', undefined, 'steps');
  ui.click('add-after', 'one');
  await tick();
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].map((step) => step.order), [0, 1, 2]);
  assert.equal(writes[0][0].id, 'one');
  assert.equal(writes[0][2].id, 'two');
  const newId = writes[0][1].id;
  assert.match(newId, /^[a-zA-Z0-9_-]+$/);
  assert.equal(writes[0][1].title, 'Novo passo');
  assert.deepEqual(writes[0][1].dependencies, []);
  ui.click('down', newId);
  await tick();
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[1].map((step) => step.id), ['one', 'two', newId]);
  assert.deepEqual(writes[1].map((step) => step.order), [0, 1, 2]);
  ui.click('up', newId);
  await tick();
  assert.deepEqual(writes[2].map((step) => step.id), ['one', newId, 'two']);
  assert.deepEqual(writes[2].map((step) => step.order), [0, 1, 2]);
});

test('escapes unit and step content and saves completed state through the backend contract', async () => {
  let saved;
  const ui = setup([makeStep('one', '<img src=x onerror=alert(1)>', 0)], async (steps) => {
    validate(steps);
    saved = steps;
  });
  assert.match(ui.root.innerHTML, /Unidade &amp; Centro/);
  ui.click('screen', undefined, 'steps');
  assert.ok(ui.root.innerHTML.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!ui.root.innerHTML.includes('<img src=x'));
  ui.change('complete', 'one', '', true);
  await tick();
  assert.equal(saved[0].status, 'Concluído');
  assert.equal(saved[0].order, 0);
  ui.click('screen', undefined, 'roadmap');
  assert.match(ui.root.innerHTML, /1 de 1 passos concluídos/);
  assert.ok(!ui.root.innerHTML.includes('style="width:'));
  assert.ok(ui.root.bars.some((bar) => bar.dataset.progress === '100' && bar.style.width === '100%'));
});

test('a failed save leaves the original step unchanged and displays an error', async () => {
  const ui = setup([makeStep('one', 'Primeiro', 0)], async () => { throw new Error('Conexão indisponível'); });
  ui.click('screen', undefined, 'steps');
  ui.change('complete', 'one', '', true);
  await tick();
  assert.match(ui.root.innerHTML, /Não foi possível salvar/);
  assert.match(ui.root.innerHTML, /Conexão indisponível/);
  assert.match(ui.root.innerHTML, /value="A fazer" selected/);
  ui.click('screen', undefined, 'roadmap');
  assert.match(ui.root.innerHTML, /0 de 1 passos concluídos/);
});

test('exibe a inauguração por unidade e permite corrigir ou desfazer o registro', async () => {
  let saved;
  const unit={id:'unidade-1',name:'Unidade A',actualOpeningDate:'2025-01-02'};
  const ui=setup([makeStep('one','Primeiro',0)],async()=>{}, {unit,canMarkOpened:true,today:'2026-12-31',onOpeningSave:async date=>{saved=date;}});
  assert.match(ui.root.innerHTML,/Inaugurada em 02\/01\/2025/);
  assert.match(ui.root.innerHTML,/Atualizar data/);
  ui.click('screen',undefined,'steps');
  assert.match(ui.root.innerHTML,/Inaugurada em 02\/01\/2025/);
  window.confirm=()=>true;
  ui.click('opening-clear'); await tick();
  assert.equal(saved,'');
  assert.match(ui.root.innerHTML,/Inauguração ainda não registrada/);
  assert.match(ui.root.innerHTML,/Registrar inauguração/);
});
