// Entrada de recetas: pegar texto o subir un archivo, revisar y confirmar.
//
// 012 FR-008 a FR-013. Tres pasos puros:
// 1. parseRecipeText lee texto con la forma del recetario (o una sola receta
//    suelta) y lo convierte en recetas, o dice en que linea no pudo.
// 2. planRecipeIntake compara lo que entra con lo que ya tienes y clasifica cada
//    receta (nueva, igual, distinta, repetida) sin cambiar nada.
// 3. applyRecipeIntake aplica el plan una sola vez: aplicarlo de nuevo no cambia
//    nada mas.
//
// Sin React, DOM ni Supabase.

import { TAB_NAMES, RECIPE_TABS, PLAN_LABELS, normalizeName, validateRecipeBook } from "./recipe-book.js";
import { estimateLine } from "./recipe-estimate.js";

/* ------------------------------ leer texto ------------------------------ */

const BULLET = /^\s*(?:[-*•·]|\u2022)\s+/;
const NUMBERED = /^\s*\d+\s*[.)-]\s+/;
const KEY = /^(plan|rinde|porciones|fuente|pendiente|notas?)\s*:\s*(.*)$/i;

function headingPlace(title) {
  const key = normalizeName(title);
  const tab = TAB_NAMES.find((name) => normalizeName(name) === key);
  if (tab) return { tab, group: undefined };
  const owner = RECIPE_TABS.find((entry) => entry.groups.some((group) => normalizeName(group) === key));
  if (owner) return { tab: owner.name, group: owner.groups.find((group) => normalizeName(group) === key) };
  return { tab: undefined, group: undefined };
}

function sectionMode(title) {
  const key = normalizeName(title);
  if (/^ingrediente/.test(key)) return "ing";
  if (/^(preparacion|pasos|procedimiento|instrucciones|elaboracion)/.test(key)) return "steps";
  if (/^(coccion|horno|horneado)/.test(key)) return "cook";
  return "notes";
}

const firstNumber = (value) => {
  const match = String(value || "").match(/\d+(?:[.,]\d+)?/);
  return match ? Number(match[0].replace(",", ".")) : undefined;
};

// Las lineas de ingredientes pasan a la lista unica: texto y, donde se pudo,
// macros estimados enlazados (primero tus alimentos, luego el catalogo).
function buildIngredients(lines, foods) {
  const ingredients = [];
  const items = [];
  let section = "";
  lines.forEach((raw, index) => {
    const lineText = String(raw || "").trim();
    if (!lineText) return;
    if (lineText.endsWith(":")) { section = lineText.slice(0, -1).trim(); return; }
    const line = estimateLine(lineText, foods, `t${index}`);
    const ingredient = { id: line.id, text: line.text };
    if (line.qty != null) Object.assign(ingredient, { qty: line.qty, unit: line.unit, name: line.name });
    if (section) ingredient.section = section;
    if (line.free) ingredient.free = true;
    if (line.item) { items.push(line.item); ingredient.itemId = line.item.id; }
    ingredients.push(ingredient);
  });
  return { ingredients, items };
}

function finishRecipe(draft, foods) {
  const ingLines = [...draft.ing];
  const steps = [...draft.steps];
  const notes = [...draft.notes];
  if (draft.sectioned) {
    notes.unshift(...draft.loose.map((entry) => entry.text));
  } else {
    // Sin secciones: las lineas numeradas son pasos y el resto ingredientes.
    draft.loose.forEach((entry) => (entry.numbered ? steps.push(entry.text) : ingLines.push(entry.text)));
  }
  const { ingredients, items } = buildIngredients(ingLines, foods);
  const recipe = { name: draft.name, items, ingredients, steps };
  if (draft.servings !== undefined) recipe.servings = draft.servings;
  if (draft.tab) recipe.tab = draft.tab;
  if (draft.group) recipe.group = draft.group;
  if (draft.plan) recipe.plan = draft.plan;
  if (draft.source) recipe.source = draft.source;
  if (draft.pending) recipe.pending = draft.pending;
  if (draft.cook.length) recipe.cook = draft.cook.join("\n");
  if (notes.length) recipe.notes = notes.join("\n");
  return recipe;
}

// 012 FR-009 y FR-013.
export function parseRecipeText(text, foods = []) {
  const rows = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  const hasNames = rows.some((row) => /^\s*##(?!#)\s*\S/.test(row));
  const recipes = [];
  const errors = [];
  let place = { tab: undefined, group: undefined };
  let draft = null;

  const close = () => {
    if (!draft) return;
    const recipe = finishRecipe(draft, foods);
    if (recipe.ingredients.length === 0 && recipe.steps.length === 0) {
      errors.push(`Línea ${draft.line}: «${draft.name}» no tiene ingredientes ni preparación`);
    } else {
      try {
        recipes.push(validateRecipeBook([recipe])[0]);
      } catch (error) {
        errors.push(`Línea ${draft.line}: ${error.message}`);
      }
    }
    draft = null;
  };
  const open = (name, line) => {
    close();
    draft = { name: name.trim().slice(0, 160), line, ...place, mode: null, sectioned: false, loose: [], ing: [], steps: [], cook: [], notes: [] };
  };

  rows.forEach((row, index) => {
    const lineNumber = index + 1;
    const line = row.trim();
    if (!line) return;
    const heading = line.match(/^(#{1,6})\s*(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const title = heading[2].trim();
      if (level === 1) { close(); place = headingPlace(title); return; }
      if (level === 2) { if (title) open(title, lineNumber); return; }
      if (draft) { draft.mode = sectionMode(title); draft.sectioned = true; }
      return;
    }
    if (!draft) {
      if (hasNames) return; // texto suelto antes de la primera receta
      open(line.replace(BULLET, ""), lineNumber);
      return;
    }
    const key = line.match(KEY);
    if (key) {
      const field = normalizeName(key[1]);
      const value = key[2].trim();
      if (field === "plan") {
        const plan = PLAN_LABELS.find((label) => normalizeName(label) === normalizeName(value));
        if (plan) draft.plan = plan;
      } else if (field === "rinde" || field === "porciones") {
        const servings = firstNumber(value);
        if (servings > 0) draft.servings = servings;
      } else if (field === "fuente") {
        if (value) draft.source = value;
      } else if (field === "pendiente") {
        if (value) draft.pending = value;
      } else if (value) {
        draft.notes.push(value);
      }
      return;
    }
    const numbered = NUMBERED.test(line);
    const clean = line.replace(BULLET, "").replace(NUMBERED, "").trim();
    if (!clean) return;
    if (draft.mode === "ing") draft.ing.push(clean);
    else if (draft.mode === "steps") draft.steps.push(clean);
    else if (draft.mode === "cook") draft.cook.push(clean);
    else if (draft.mode === "notes") draft.notes.push(clean);
    else draft.loose.push({ text: clean, numbered });
  });
  close();

  if (recipes.length === 0 && errors.length === 0) errors.push("No encontré recetas en el texto. Empieza cada una con su nombre.");
  return { recipes, errors };
}

/* ------------------------------ revisar ------------------------------ */

const texts = (recipe) => (recipe.ingredients || []).map((ingredient) => (typeof ingredient === "string" ? ingredient : ingredient.text));
const fingerprint = (recipe) => JSON.stringify([
  recipe.servings ?? null, recipe.tab ?? null, recipe.group ?? null, recipe.plan ?? null,
  recipe.steps || [], recipe.cook ?? "", recipe.source ?? "", recipe.pending ?? "", recipe.notes ?? "",
  texts(recipe), (recipe.items || []).map((item) => [item.name, item.grams]),
]);
export const sameRecipeContent = (a, b) => fingerprint(a) === fingerprint(b);

// 012 FR-011: clasifica sin tocar nada. Una receta que se llama igual que una
// tuya y trae otro contenido se marca distinta y, por defecto, se conserva la
// tuya. `replaces` nombra recetas tuyas que la nueva sustituye.
export function planRecipeIntake(current, incoming) {
  const byName = new Map();
  current.forEach((recipe) => { const key = normalizeName(recipe.name); if (!byName.has(key)) byName.set(key, recipe); });
  const seen = new Set();
  const entries = incoming.map((recipe) => {
    const key = normalizeName(recipe.name);
    if (seen.has(key)) return { incoming: recipe, status: "repetida", replaces: [] };
    seen.add(key);
    const existing = byName.get(key);
    if (!existing) return { incoming: recipe, status: "nueva", replaces: [] };
    if (sameRecipeContent(existing, recipe)) return { incoming: recipe, status: "igual", existing, replaces: [] };
    return { incoming: recipe, status: "distinta", existing, choice: "mia", replaces: [] };
  });
  const kept = new Set(entries.map((entry) => entry.existing?.id).filter(Boolean));
  entries.forEach((entry) => {
    if (entry.status === "repetida") return;
    const ids = new Set();
    (entry.incoming.replaces || []).forEach((name) => {
      const target = byName.get(normalizeName(name));
      if (!target || kept.has(target.id) || ids.has(target.id)) return;
      ids.add(target.id);
      entry.replaces.push({ id: target.id, name: target.name });
    });
  });
  const count = (status) => entries.filter((entry) => entry.status === status).length;
  const retiradas = new Set(entries.flatMap((entry) => entry.replaces.map((target) => target.id))).size;
  return {
    entries,
    counts: { nueva: count("nueva"), igual: count("igual"), distinta: count("distinta"), repetida: count("repetida"), retiradas },
  };
}

/* ------------------------------ confirmar ------------------------------ */

const withoutReplaces = ({ replaces, id, ...recipe }) => recipe;

// 012 FR-012: aplica el plan. Es idempotente: lo que ya esta no se vuelve a
// añadir y lo ya retirado no cuenta otra vez.
export function applyRecipeIntake(current, plan, uid) {
  const names = new Set(current.map((recipe) => normalizeName(recipe.name)));
  const removeIds = new Set(plan.entries.flatMap((entry) => (entry.status === "repetida" ? [] : entry.replaces.map((target) => target.id))));
  const updates = new Map();
  const fresh = [];
  let added = 0; let updated = 0; let skipped = 0;

  plan.entries.forEach((entry) => {
    if (entry.status === "nueva") {
      const key = normalizeName(entry.incoming.name);
      if (names.has(key)) { skipped += 1; return; }
      names.add(key);
      fresh.push({ ...withoutReplaces(entry.incoming), id: uid() });
      added += 1;
      return;
    }
    if (entry.status === "distinta" && entry.choice === "nueva") {
      const existing = current.find((recipe) => recipe.id === entry.existing.id);
      if (!existing || sameRecipeContent(existing, entry.incoming)) { skipped += 1; return; }
      updates.set(existing.id, { ...withoutReplaces(entry.incoming), id: existing.id });
      updated += 1;
      return;
    }
    skipped += 1;
  });

  const removed = current.filter((recipe) => removeIds.has(recipe.id)).length;
  const recipes = [
    ...current.filter((recipe) => !removeIds.has(recipe.id)).map((recipe) => updates.get(recipe.id) || recipe),
    ...fresh,
  ];
  return { recipes, added, updated, skipped, removed };
}
