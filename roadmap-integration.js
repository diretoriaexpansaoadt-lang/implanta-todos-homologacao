// Connect the roadmap widget to the authenticated, unit-scoped server API.
let roadmapSelectedUnitId = '';
let roadmapLoadedKey = '';
let roadmapLoadGeneration = 0;

function invalidateImplementationRoadmap() {
  roadmapLoadedKey = '';
  roadmapLoadGeneration++;
}

async function renderImplementationRoadmap() {
  const container = document.getElementById('implementationRoadmapRoot');
  if (!container || !window.ImplementationRoadmap) return;
  const choices = can('viewAllUnits') ? units.filter(unit => unit.active) : [currentUnit()].filter(Boolean);
  if (!choices.some(unit => unit.id === roadmapSelectedUnitId)) {
    roadmapSelectedUnitId = choices.find(unit => unit.id === selectedUnitId)?.id || choices[0]?.id || '';
  }
  const unit = choices.find(candidate => candidate.id === roadmapSelectedUnitId) || null;
  const key = `${authenticatedUserId}::${activeUserId}::${unit?.id || ''}`;
  if (roadmapLoadedKey === key) return;
  roadmapLoadedKey = key;
  const generation = ++roadmapLoadGeneration;
  if (!unit) {
    window.ImplementationRoadmap.render(container, { unit: null, units: choices, steps: [], canEdit: false });
    return;
  }
  container.textContent = 'Carregando passo a passo…';
  try {
    let data;
    if (API_ENABLED) {
      const response = await apiFetch(`/api/implementation-roadmaps?unitId=${encodeURIComponent(unit.id)}`, { cache: 'no-store' });
      data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível carregar o passo a passo.');
    } else {
      const stored = JSON.parse(localStorage.getItem(`implementation-roadmap::${unit.id}`) || 'null');
      data = stored || { version: 0, steps: null, archived: isImplementationArchived(unit) };
    }
    if (generation !== roadmapLoadGeneration || currentView !== 'implementationRoadmap') return;
    let version = data.version;
    const steps = data.steps === null ? window.DEFAULT_IMPLEMENTATION_STEPS.map(step => ({ ...step, dependencies: [...step.dependencies] })) : data.steps;
    window.ImplementationRoadmap.render(container, {
      unit,
      units: choices,
      steps,
      canEdit: !data.archived && !isImplementationArchived(unit),
      onSelectUnit(id) {
        roadmapSelectedUnitId = id;
        invalidateImplementationRoadmap();
        renderImplementationRoadmap();
      },
      async onSave(nextSteps) {
        if (generation !== roadmapLoadGeneration) throw new Error('A unidade foi alterada. Atualize a página e tente novamente.');
        if (!API_ENABLED) {
          version++;
          localStorage.setItem(`implementation-roadmap::${unit.id}`, JSON.stringify({ version, steps: nextSteps, archived: false }));
          return;
        }
        const response = await apiFetch(`/api/implementation-roadmaps?unitId=${encodeURIComponent(unit.id)}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ expectedVersion: version, steps: nextSteps }),
        });
        const saved = await response.json();
        if (!response.ok) {
          if (response.status === 409) {
            invalidateImplementationRoadmap();
            renderImplementationRoadmap();
          }
          throw new Error(saved.error || 'Não foi possível salvar o passo a passo.');
        }
        version = saved.version;
        if (lastRemoteSync === saved.previousExportedAt) lastRemoteSync = saved.exportedAt || lastRemoteSync;
      },
    });
  } catch (error) {
    if (generation !== roadmapLoadGeneration) return;
    roadmapLoadedKey = '';
    container.textContent = error.message || 'Não foi possível carregar o passo a passo.';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'ghost-button';
    retry.textContent = 'Tentar novamente';
    retry.addEventListener('click', () => renderImplementationRoadmap());
    container.append(' ', retry);
  }
}
