"use strict";

// Updates the existing identifier so completion and proof records stay attached.
function editItem(state, { itemId, unitId, scope, changes }) {
  if (!state || !Array.isArray(state.items) || !Array.isArray(state.units)) throw new Error("Estado inválido.");
  const item = state.items.find(row => row.id === itemId);
  if (!item) throw new Error("Item não encontrado.");
  if (!["unit", "future"].includes(scope)) throw new Error("Alcance inválido.");
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) throw new Error("Alteração inválida.");
  const permitted = ["item", "descricao", "categoria"];
  const patch = {};
  for (const key of permitted) if (Object.prototype.hasOwnProperty.call(changes, key)) {
    if (typeof changes[key] !== "string" || changes[key].length > 2000) throw new Error("Campo inválido.");
    patch[key] = changes[key].trim();
  }
  if (!Object.keys(patch).length || ("item" in patch && !patch.item) || ("categoria" in patch && !patch.categoria)) throw new Error("Preencha nome e categoria.");
  const checklist = state.checklist || (state.checklist = {});
  if (scope === "unit") {
    if (!state.units.some(unit => unit.id === unitId && unit.active !== false && !unit.implementationArchivedAt)) throw new Error("Unidade indisponível.");
    const key = `${unitId}::${itemId}`;
    checklist[key] = { ...checklist[key], ...patch, updatedAt: new Date().toISOString() };
  } else {
    for (const unit of state.units) {
      const key = `${unit.id}::${itemId}`;
      const entry = { ...checklist[key] };
      const aliases = { item: "Item", descricao: "Descrição", categoria: "Categoria" };
      for (const field of Object.keys(patch)) if (entry[field] == null) entry[field] = item[field] ?? item[aliases[field]] ?? "";
      checklist[key] = entry;
    }
    Object.assign(item, patch);
    const aliases = { item: "Item", descricao: "Descrição", categoria: "Categoria" };
    for (const field of Object.keys(patch)) if (Object.prototype.hasOwnProperty.call(item, aliases[field])) item[aliases[field]] = patch[field];
  }
  return state;
}
module.exports = { editItem };
