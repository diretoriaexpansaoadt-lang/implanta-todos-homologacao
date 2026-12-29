(function () {
  'use strict';
  var CATEGORIES = ['Documentos e viabilidade', 'Imóvel e projeto', 'Obras', 'Equipe e treinamento', 'Equipamentos e sistemas', 'Financeiro e fiscal', 'Marketing', 'Inauguração e acompanhamento'];
  var PHASES = ['Pré-inauguração', 'Pós-inauguração'];
  var STATUSES = ['A fazer', 'Em andamento', 'Concluído'];
  var e = function (value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  var copy = function (value) { return JSON.parse(JSON.stringify(value)); };
  function label(unit) { return unit && (unit.name || unit.nome || unit.label || unit.city || unit.cidade || unit.id) || 'Unidade a definir'; }
  function option(value, text, selected) { return '<option value="' + e(value) + '"' + (String(value) === String(selected) ? ' selected' : '') + '>' + e(text) + '</option>'; }
  function metrics(steps) {
    var applicable = steps;
    var done = applicable.filter(function (step) { return step.status === 'Concluído'; }).length;
    return { total: applicable.length, done: done, percent: applicable.length ? Math.round(done / applicable.length * 100) : 0,
      essential: applicable.filter(function (step) { return step.essential && step.status !== 'Concluído'; }).length };
  }
  function uid() { return 'passo-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); }
  function render(container, opts) {
    if (!container) throw new Error('Informe o elemento que receberá o módulo de implantação.');
    opts = opts || {};
    var renderToken = {}; container.__implementationRoadmapToken = renderToken;
    var state = { steps: copy(opts.steps || []), screen: 'roadmap', phase: PHASES[0], query: '', category: '', filterPhase: '', status: '', expanded: '', pending: false, error: '' };
    var editable = opts.canEdit !== false;
    var dragId = '';
    var categories = function () { return Array.from(new Set(CATEGORIES.concat(state.steps.map(function (s) { return s.category; }).filter(Boolean)))); };
    var getStep = function (id) { return state.steps.find(function (s) { return String(s.id) === String(id); }); };
    function depPending(step) { return (step.dependencies || []).filter(function (id) { var dep = getStep(id); return dep && dep.status !== 'Concluído'; }).length; }
    function controlsDisabled() { return !editable || state.pending; }
    function statCard(category, list) {
      var m = metrics(list);
      return '<article class="ir-card"><div class="ir-card-heading"><span class="ir-card-symbol" aria-hidden="true">◇</span><strong>' + m.percent + '%</strong></div><h4>' + e(category) + '</h4><div class="ir-progress" role="progressbar" aria-label="Progresso de ' + e(category) + '" aria-valuenow="' + m.percent + '" aria-valuemin="0" aria-valuemax="100"><span data-progress="' + m.percent + '"></span></div><div class="ir-card-foot"><span>' + m.done + ' de ' + m.total + ' concluídos</span><span>' + m.essential + ' essenciais pendentes</span></div></article>';
    }
    function roadmap() {
      var steps = state.steps.filter(function (s) { return (s.phase || PHASES[0]) === state.phase; });
      var m = metrics(steps), cats = categories();
      function cards(list) { return list.map(function (c) { return statCard(c, steps.filter(function (s) { return s.category === c; })); }).join(''); }
      return '<div class="ir-phase-tabs" aria-label="Fase">' + PHASES.map(function (phase) { return '<button type="button" data-action="phase" data-value="' + e(phase) + '" aria-pressed="' + (phase === state.phase) + '" class="' + (phase === state.phase ? 'is-active' : '') + '">' + e(phase) + '</button>'; }).join('') + '</div><p class="ir-caption">Concluídos sobre todos os passos</p><div class="ir-roadmap"><div class="ir-card-column">' + cards(cats.slice(0, Math.ceil(cats.length / 2))) + '</div><article class="ir-center"><div class="ir-center-icon" aria-hidden="true">▦</div><small>UNIDADE EM IMPLANTAÇÃO</small><h3>' + e(label(opts.unit)) + '</h3><strong>' + m.percent + '%</strong><div class="ir-progress" role="progressbar" aria-label="Progresso total da unidade" aria-valuenow="' + m.percent + '" aria-valuemin="0" aria-valuemax="100"><span data-progress="' + m.percent + '"></span></div><p>' + m.done + ' de ' + m.total + ' passos concluídos</p><hr><p>' + m.essential + ' essenciais pendentes</p></article><div class="ir-card-column">' + cards(cats.slice(Math.ceil(cats.length / 2))) + '</div></div><p class="ir-hint">As frentes podem avançar em paralelo. As dependências de cada passo orientam a sequência dentro da unidade.</p>';
    }
    function editor(step) {
      var id = String(step.id), catOpts = categories().map(function (c) { return option(c,c,step.category); }).join('');
      var deps = state.steps.filter(function (s) { return String(s.id) !== id; }).map(function (s) { return '<label class="ir-dep"><input type="checkbox" name="dependency" value="' + e(s.id) + '"' + ((step.dependencies || []).map(String).includes(String(s.id)) ? ' checked' : '') + '> ' + e(s.title) + '</label>'; }).join('');
      var disabled = controlsDisabled() ? ' disabled' : '';
      return '<form class="ir-editor" data-id="' + e(id) + '"><div class="ir-editor-grid"><label class="ir-wide">Passo<input name="title" required maxlength="300" value="' + e(step.title) + '"' + disabled + '></label><label>Frente<select name="category"' + disabled + '>' + catOpts + '</select></label><label>Fase<select name="phase"' + disabled + '>' + PHASES.map(function (p) { return option(p,p,step.phase); }).join('') + '</select></label><label class="ir-wide">Observações<textarea name="notes" rows="3"' + disabled + '>' + e(step.notes || '') + '</textarea></label><label class="ir-check-label"><input type="checkbox" name="essential"' + (step.essential ? ' checked' : '') + disabled + '> Passo essencial</label></div><details><summary>Dependências (' + (step.dependencies || []).length + ')</summary><div class="ir-deps">' + deps + '</div></details>' + (editable ? '<div class="ir-editor-actions"><button type="submit" class="ir-primary"' + disabled + '>Salvar detalhes</button><button type="button" data-action="delete" data-id="' + e(id) + '" class="ir-text-danger"' + disabled + '>Excluir passo</button></div>' : '') + '</form>';
    }
    function row(step, index) {
      var id = String(step.id), pendingDeps = depPending(step), done = step.status === 'Concluído', disabled = controlsDisabled() ? ' disabled' : '';
      return '<div class="ir-row-wrap"><article class="ir-row" data-row-id="' + e(id) + '"' + (editable && !state.pending ? ' draggable="true"' : '') + '><div class="ir-order"><span class="ir-grip" title="Arraste para reordenar" aria-hidden="true">⠿</span><button type="button" aria-label="Mover ' + e(step.title) + ' para cima" data-action="up" data-id="' + e(id) + '"' + (controlsDisabled() || index === 0 ? ' disabled' : '') + '>⌃</button><span>' + String(index + 1).padStart(2, '0') + '</span><button type="button" aria-label="Mover ' + e(step.title) + ' para baixo" data-action="down" data-id="' + e(id) + '"' + (controlsDisabled() || index === state.steps.length - 1 ? ' disabled' : '') + '>⌄</button></div><label class="ir-row-check"><input type="checkbox" data-action="complete" data-id="' + e(id) + '" aria-label="Concluir ' + e(step.title) + '"' + (done ? ' checked' : '') + disabled + '></label><div class="ir-row-text"><strong class="' + (done ? 'ir-done' : '') + '">' + e(step.title) + '</strong><div class="ir-tags"><span>' + e(step.category || '') + '</span><span class="ir-tag">' + e(step.phase || PHASES[0]) + '</span>' + (step.essential ? '<span>Essencial</span>' : '') + '</div>' + (pendingDeps ? '<div class="ir-dependency">' + pendingDeps + ' dependência(s) pendente(s)</div>' : '') + '</div><div class="ir-row-actions"><label><span class="ir-sr">Situação de ' + e(step.title) + '</span><select data-action="status" data-id="' + e(id) + '"' + disabled + '>' + STATUSES.map(function (s) { return option(s,s,step.status || STATUSES[0]); }).join('') + '</select></label><button type="button" class="ir-icon-button" data-action="expand" data-id="' + e(id) + '" aria-label="' + (state.expanded === id ? 'Fechar detalhes de ' : 'Abrir detalhes de ') + e(step.title) + '" aria-expanded="' + (state.expanded === id) + '">›</button>' + (editable ? '<button type="button" class="ir-add-small" data-action="add-after" data-id="' + e(id) + '" aria-label="Adicionar passo abaixo de ' + e(step.title) + '"' + disabled + '>+</button>' : '') + '</div></article>' + (state.expanded === id ? editor(step) : '') + '</div>';
    }
    function stepsView() {
      var query = state.query.toLocaleLowerCase('pt-BR');
      var filtered = state.steps.filter(function (s) { return (!query || [s.title,s.category,s.notes].join(' ').toLocaleLowerCase('pt-BR').includes(query)) && (!state.category || s.category === state.category) && (!state.filterPhase || s.phase === state.filterPhase) && (!state.status || (s.status || STATUSES[0]) === state.status); });
      var noUnit = !opts.unit;
      return '<div class="ir-list-head"><p>Siga a sequência, registre o andamento e adapte os passos da unidade.</p>' + (editable ? '<button class="ir-primary" type="button" data-action="add"' + (state.pending || noUnit ? ' disabled' : '') + '>＋ Adicionar passo</button>' : '') + '</div><div class="ir-list"><div class="ir-filters"><label class="ir-search"><span class="ir-sr">Buscar passo, detalhe ou contato</span><input type="search" data-action="search" placeholder="Buscar passo ou detalhe" value="' + e(state.query) + '"></label><label><span class="ir-sr">Filtrar por frente</span><select data-action="category">' + option('', 'Todas as frentes', state.category) + categories().map(function(c) { return option(c,c,state.category); }).join('') + '</select></label><label><span class="ir-sr">Filtrar por fase</span><select data-action="filter-phase">' + option('', 'Todas as fases', state.filterPhase) + PHASES.map(function(p){ return option(p,p,state.filterPhase); }).join('') + '</select></label><label><span class="ir-sr">Filtrar por situação</span><select data-action="filter-status">' + option('', 'Todas as situações', state.status) + STATUSES.map(function(s){ return option(s,s,state.status); }).join('') + '</select></label></div><div class="ir-result"><span>' + filtered.length + ' passos encontrados</span><span>Sequência de execução</span></div><p class="ir-instructions">Arraste pelo ícone de pontos para mudar a ordem. Use o botão + para adicionar um passo abaixo.</p>' + (filtered.length ? filtered.map(function(s){ return row(s,state.steps.indexOf(s)); }).join('') : '<p class="ir-empty">Nenhum passo encontrado.</p>') + '</div>';
    }
    function openingStatus() {
      var date = opts.unit && opts.unit.actualOpeningDate || '';
      var formatted = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split('-').reverse().join('/') : '';
      var status = formatted ? 'Inaugurada em ' + e(formatted) : 'Inauguração ainda não registrada';
      var form = opts.canMarkOpened ? '<form class="ir-opening-form"><label>Data da inauguração <input type="date" name="actualOpeningDate" value="' + e(date) + '" max="' + e(opts.today || '') + '" required' + (state.pending ? ' disabled' : '') + '></label><button class="ir-primary" type="submit"' + (state.pending ? ' disabled' : '') + '>' + (date ? 'Atualizar data' : 'Registrar inauguração') + '</button>' + (date ? '<button class="ir-opening-clear" type="button" data-action="opening-clear"' + (state.pending ? ' disabled' : '') + '>Desfazer registro</button>' : '') + '</form>' : '';
      return '<section class="ir-opening-status"><div><strong>' + status + '</strong><p>O acompanhamento das etapas continua após a inauguração.</p></div>' + form + '</section>';
    }
    async function saveOpening(date) {
      if (!opts.canMarkOpened || state.pending || typeof opts.onOpeningSave !== 'function') return;
      state.pending = true; state.error = ''; draw();
      try { await opts.onOpeningSave(date); opts.unit.actualOpeningDate = date; }
      catch (err) { state.error = 'Não foi possível registrar a inauguração. ' + (err && err.message ? err.message : 'Tente novamente.'); }
      state.pending = false; draw();
    }
    function draw(focusSearch) {
      if (container.__implementationRoadmapToken !== renderToken) return;
      var unitSelect = (opts.units || []).length ? '<label class="ir-unit-select">Unidade <select data-action="unit"' + (state.pending ? ' disabled' : '') + '>' + option('', 'Selecione uma unidade', opts.unit && opts.unit.id) + opts.units.map(function (u) { return option(u.id,label(u),opts.unit && opts.unit.id); }).join('') + '</select></label>' : '<span class="ir-current-unit">' + e(label(opts.unit)) + '</span>';
      container.innerHTML = '<div class="ir-module"><div class="ir-header"><div><p class="ir-eyebrow">IMPLANTAÇÃO DE UNIDADES</p><h2>' + (state.screen === 'roadmap' ? 'Roadmap da unidade' : 'Passo a passo') + '</h2><p>' + (state.screen === 'roadmap' ? 'Veja como cada frente se conecta à abertura da unidade.' : 'Acompanhe a implantação da unidade.') + '</p></div>' + unitSelect + '</div><nav class="ir-view-tabs" aria-label="Visualização da implantação"><button type="button" data-action="screen" data-value="roadmap" aria-pressed="' + (state.screen === 'roadmap') + '" class="' + (state.screen === 'roadmap' ? 'is-active' : '') + '">Roadmap</button><button type="button" data-action="screen" data-value="steps" aria-pressed="' + (state.screen === 'steps') + '" class="' + (state.screen === 'steps' ? 'is-active' : '') + '">Passo a passo</button></nav><div class="ir-notice" role="status" aria-live="polite">' + e(state.pending ? 'Salvando alterações…' : state.error) + '</div>' + (!opts.unit ? '<p class="ir-empty">Selecione uma unidade para acompanhar sua implantação.</p>' : openingStatus() + (state.screen === 'roadmap' ? roadmap() : stepsView())) + '</div>';
      container.querySelectorAll('[data-progress]').forEach(function (bar) {
        var percent = Math.max(0, Math.min(100, Number(bar.dataset.progress) || 0));
        bar.style.width = percent + '%';
      });
      if (focusSearch) { var search = container.querySelector('[data-action="search"]'); if (search) { search.focus(); var len=search.value.length; search.setSelectionRange(len,len); } }
    }
    async function save(next) {
      if (controlsDisabled() || !opts.unit || typeof opts.onSave !== 'function') return;
      next = next.map(function (step, index) { return Object.assign({}, step, { order: index }); });
      state.pending = true; state.error = ''; draw();
      try { await opts.onSave(copy(next)); state.steps = copy(next); }
      catch (err) { state.error = 'Não foi possível salvar. ' + (err && err.message ? err.message : 'Tente novamente.'); }
      state.pending = false; draw();
    }
    function changeStatus(id, status) { var next=copy(state.steps), step=next.find(function(s){ return String(s.id)===String(id); }); if (step) { step.status=status; save(next); } }
    function addAfter(id) {
      if (controlsDisabled()) return;
      var next=copy(state.steps), index = id == null ? next.length : next.findIndex(function(s){return String(s.id) === String(id);}) + 1;
      var step={ id:uid(), title:'Novo passo', category:CATEGORIES[0], phase:PHASES[0], status:STATUSES[0], essential:false, dependencies:[], notes:'' };
      next.splice(Math.max(0,index),0,step); state.expanded=step.id; save(next);
    }
    function move(id, direction, targetId) {
      var next=copy(state.steps), from=next.findIndex(function(s){ return String(s.id)===String(id); });
      if (from < 0) return;
      var to = targetId ? next.findIndex(function(s){ return String(s.id)===String(targetId); }) : from + direction;
      if (to < 0 || to >= next.length || from === to) return;
      var item=next.splice(from,1)[0]; next.splice(to,0,item); save(next);
    }
    container.onclick = function (event) {
      var button=event.target.closest('button[data-action]'); if (!button || !container.contains(button)) return;
      var action=button.dataset.action, id=button.dataset.id;
      if (action==='screen') { state.screen=button.dataset.value; state.error=''; draw(); }
      else if (action==='phase') { state.phase=button.dataset.value; draw(); }
      else if (action==='opening-clear' && opts.canMarkOpened && window.confirm('Desfazer o registro de inauguração desta unidade?')) saveOpening('');
      else if (action==='expand') { state.expanded=state.expanded===id?'':id; draw(); }
      else if (action==='add') addAfter(null);
      else if (action==='add-after') addAfter(id);
      else if (action==='up') move(id,-1);
      else if (action==='down') move(id,1);
      else if (action==='delete' && editable && window.confirm('Excluir este passo da unidade?')) {
        var next=copy(state.steps).filter(function(s){return String(s.id)!==id;}); next.forEach(function(s){s.dependencies=(s.dependencies || []).filter(function(d){return String(d)!==id;});}); state.expanded=''; save(next);
      }
    };
    container.onchange = function(event) {
      var el=event.target, action=el.dataset.action;
      if (action==='unit') { if (typeof opts.onSelectUnit === 'function') opts.onSelectUnit(el.value); }
      else if (action==='complete') changeStatus(el.dataset.id,el.checked?'Concluído':'A fazer');
      else if (action==='status') changeStatus(el.dataset.id,el.value);
      else if (action==='category') {state.category=el.value; draw();}
      else if (action==='filter-phase') {state.filterPhase=el.value; draw();}
      else if (action==='filter-status') {state.status=el.value; draw();}
    };
    container.oninput = function(event) { if (event.target.dataset.action==='search') {state.query=event.target.value; draw(true);} };
    container.onsubmit = function(event) {
      var openingForm=event.target.closest('.ir-opening-form');
      if (openingForm) { event.preventDefault(); var openingDate=String(new FormData(openingForm).get('actualOpeningDate') || ''); if (openingDate) saveOpening(openingDate); return; }
      var form=event.target.closest('.ir-editor'); if (!form) return; event.preventDefault(); if (controlsDisabled()) return;
      var data=new FormData(form), next=copy(state.steps), step=next.find(function(s){return String(s.id)===form.dataset.id;}); if (!step) return;
      step.title=String(data.get('title') || '').trim(); if (!step.title) return;
      step.category=String(data.get('category') || CATEGORIES[0]); step.phase=String(data.get('phase') || PHASES[0]); step.notes=String(data.get('notes') || ''); step.essential=data.has('essential'); step.dependencies=data.getAll('dependency').map(String); save(next);
    };
    container.ondragstart = function(event) { var row=event.target.closest('.ir-row'); if (!row || controlsDisabled()) {event.preventDefault(); return;} dragId=row.dataset.rowId; event.dataTransfer.effectAllowed='move'; event.dataTransfer.setData('text/plain',dragId); };
    container.ondragover = function(event) { if (dragId && event.target.closest('.ir-row')) {event.preventDefault(); event.dataTransfer.dropEffect='move';} };
    container.ondrop = function(event) { var row=event.target.closest('.ir-row'); if (row && dragId) {event.preventDefault(); move(dragId,0,row.dataset.rowId);} dragId=''; };
    container.ondragend = function() {dragId='';};
    draw();
  }
  window.ImplementationRoadmap = { render: render };
}());


