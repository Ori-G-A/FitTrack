// Recetario: clasificacion, macros por porcion, escalado y fusion aditiva.
//
// Una receta sigue siendo { id, name, servings, items } para Nutricion: `items`
// son los ingredientes con macros (gramos y macros absolutos). Lo nuevo es
// opcional y descriptivo: pestaña, grupo, plan, si es tuya, los ingredientes
// como texto, la preparacion y el horno. Una receta vieja sin esos campos se lee
// igual que antes.
//
// Sin React, DOM ni Supabase: calculos puros.

import { round1 } from "./nutrition-numbers.js";

export const RECIPE_TABS = [
  { name: "Panes y masas", groups: [] },
  { name: "Horneado dulce", groups: [] },
  { name: "Postres", groups: ["Postres de horno y sartén", "Postres fríos y sin horno", "Helados, paletas y sorbetes"] },
  { name: "Desayunos", groups: [] },
  { name: "Snacks, entradas y pasabocas", groups: [] },
  { name: "Comidas", groups: [
    "Pollo", "Cerdo", "Res", "Pescados y mariscos", "Arroces y bowls", "Pastas y fideos",
    "Sopas, cremas y guisos", "Tacos, arepas, empanadas y pizzas", "Sándwiches, wraps y hamburguesas",
    "Verduras y acompañamientos", "Ensaladas", "Menús y recopilaciones",
  ] },
  { name: "Salsas, aliños, especias y conservas", groups: [] },
  { name: "Bebidas", groups: [] },
  { name: "Guías y básicos", groups: [] },
];
export const TAB_NAMES = RECIPE_TABS.map((tab) => tab.name);
export const groupsOf = (tabName) => RECIPE_TABS.find((tab) => tab.name === tabName)?.groups || [];

// Las tres etiquetas de plan. Describen cuándo encaja una receta, no la prohiben.
export const PLAN_LABELS = ["Día a día", "Con ajustes", "Para darse un gusto"];

const MACROS = ["kcal", "protein", "carbs", "fat"];
const zero = () => ({ kcal: 0, protein: 0, carbs: 0, fat: 0 });
const finite = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;

export const normalizeName = (text) => String(text || "")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9ñ]+/g, " ").trim();

/* ------------------------------ macros ------------------------------ */

// Macros por 100 g/ml de un ingrediente. Los nuevos los traen; los viejos se
// deducen de sus gramos, que es lo que permite cambiarles la cantidad.
export function itemPer100(item) {
  if (item?.per100) return Object.fromEntries(MACROS.map((key) => [key, finite(item.per100[key])]));
  const grams = finite(item?.grams);
  if (grams <= 0) return null;
  return Object.fromEntries(MACROS.map((key) => [key, finite(item[key]) * 100 / grams]));
}

// Cambia la cantidad de un ingrediente y recalcula sus macros.
export function setItemAmount(item, grams) {
  const per100 = itemPer100(item);
  const amount = Math.max(0, finite(grams));
  if (!per100) return { ...item, grams: amount };
  const factor = amount / 100;
  return {
    ...item,
    grams: round1(amount),
    per100,
    ...Object.fromEntries(MACROS.map((key) => [key, round1(per100[key] * factor)])),
  };
}

// Estado de los macros: completos cuando cada ingrediente de texto tiene su
// ingrediente con macros, parciales si falta alguno, y ninguno si no hay.
export function recipeMacros(recipe) {
  const items = Array.isArray(recipe?.items) ? recipe.items : [];
  const servings = finite(recipe?.servings) > 0 ? finite(recipe.servings) : 1;
  const total = items.reduce((sum, item) => {
    MACROS.forEach((key) => { sum[key] += finite(item[key]); });
    return sum;
  }, zero());
  MACROS.forEach((key) => { total[key] = round1(total[key]); });
  const perServing = Object.fromEntries(MACROS.map((key) => [key, round1(total[key] / servings)]));
  const texts = Array.isArray(recipe?.ingredients) ? recipe.ingredients : [];
  // Si ningun ingrediente de texto esta enlazado, los macros vienen de
  // ingredientes que armaste tu en la app y no se comparan con el texto.
  const linked = texts.some((ingredient) => ingredient.itemId);
  const counted = linked ? texts.filter((ingredient) => !ingredient.free) : [];
  const missing = counted.filter((ingredient) => !ingredient.itemId || !items.some((item) => item.id === ingredient.itemId)).length;
  const status = items.length === 0 ? "sin_macros" : missing > 0 ? "parcial" : "completo";
  return { total, perServing, servings, status, missing, estimated: items.some((item) => item.estimated) };
}

export const MACRO_STATUS_LABEL = { completo: "macros completos", parcial: "macros parciales", sin_macros: "sin macros aún" };

/* ------------------------------ escalado ------------------------------ */

const qtyFmt = (value) => {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded).replace(".", ",");
};

// Un ingrediente de texto con cantidad conocida se reescribe con la cantidad
// escalada, cambiando solo el numero para no perder como lo escribiste; sin
// cantidad se deja tal cual, porque "sal al gusto" no se escala.
const LEADING_QTY = /^(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?|[½¼¾⅓⅔⅛])(?:\s*[½¼¾⅓⅔⅛])?(?=\s|[a-záéíóúñ]|$)/i;
const RANGE = /^(\d+(?:[.,]\d+)?)(\s*(?:-|a|o)\s*)(\d+(?:[.,]\d+)?)/i;
const TRAILING_QTY = /(\d+(?:[.,]\d+)?)(\s*(?:g|gr|ml|kg|l)\.?\s*)$/i;
export function scaledIngredientText(ingredient, factor) {
  const text = String(ingredient.text || "");
  if (ingredient.qty == null || !Number.isFinite(Number(ingredient.qty)) || factor === 1) return text;
  const amount = qtyFmt(Number(ingredient.qty) * factor);
  if (RANGE.test(text)) {
    return text.replace(RANGE, (_, low, joiner, high) => `${qtyFmt(Number(low.replace(",", ".")) * factor)}${joiner}${qtyFmt(Number(high.replace(",", ".")) * factor)}`);
  }
  if (LEADING_QTY.test(text)) return text.replace(LEADING_QTY, amount);
  if (!LEADING_QTY.test(text) && TRAILING_QTY.test(text)) return text.replace(TRAILING_QTY, (_, __, unit) => `${amount}${unit}`);
  return [amount, ingredient.unit, ingredient.name].filter(Boolean).join(" ");
}

// Guarda la receta con otro numero de porciones: gramos, macros y cantidades
// de texto se multiplican por el mismo factor.
export function rescaleRecipe(recipe, servings) {
  const current = finite(recipe.servings) > 0 ? finite(recipe.servings) : 1;
  const next = finite(servings);
  if (next <= 0) throw new Error("Las porciones deben ser mayores que cero");
  const factor = next / current;
  return {
    ...recipe,
    servings: next,
    items: (recipe.items || []).map((item) => setItemAmount(item, finite(item.grams) * factor)),
    ingredients: recipe.ingredients
      ? recipe.ingredients.map((ingredient) => (ingredient.qty == null ? ingredient : {
        ...ingredient,
        qty: Math.round(Number(ingredient.qty) * factor * 100) / 100,
        text: scaledIngredientText(ingredient, factor),
      }))
      : recipe.ingredients,
  };
}

/* ------------------------------ filtros ------------------------------ */

export function recipeMatches(recipe, query) {
  const needle = normalizeName(query);
  if (!needle) return true;
  const haystack = [recipe.name, ...(recipe.ingredients || []).map((ingredient) => ingredient.text), ...(recipe.items || []).map((item) => item.name)]
    .map(normalizeName).join(" ");
  return needle.split(" ").every((word) => haystack.includes(word));
}

export function filterRecipes(recipes, { tab = "todas", group = "todos", plan = "todos", mine = false, query = "" } = {}) {
  return recipes
    .filter((recipe) => tab === "todas" || (tab === "sin" ? !recipe.tab : recipe.tab === tab))
    .filter((recipe) => group === "todos" || recipe.group === group)
    .filter((recipe) => plan === "todos" || recipe.plan === plan)
    .filter((recipe) => !mine || recipe.mine === true)
    .filter((recipe) => recipeMatches(recipe, query));
}

export function tabCounts(recipes) {
  const counts = new Map();
  recipes.forEach((recipe) => {
    const key = recipe.tab || "sin";
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return counts;
}

/* -------------------------- importar recetario -------------------------- */

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const list = (value, max, maxItems) => (Array.isArray(value) ? value.map((entry) => text(entry, max)).filter(Boolean).slice(0, maxItems) : []);
const amountOrNull = (value) => (value == null || value === "" ? null : Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null);

function cleanItem(item, index) {
  if (!item || typeof item !== "object") throw new Error(`Ingrediente ${index + 1} no valido`);
  const name = text(item.name, 120);
  const grams = Number(item.grams);
  if (!name || !Number.isFinite(grams) || grams < 0) throw new Error(`Ingrediente «${name || index + 1}» sin cantidad valida`);
  const clean = { id: text(item.id, 60) || `i${index}`, name, grams: round1(grams), unit: item.unit === "ml" ? "ml" : "g" };
  MACROS.forEach((key) => {
    const value = Number(item[key]);
    if (!Number.isFinite(value) || value < 0) throw new Error(`Ingrediente «${name}» con macros no validos`);
    clean[key] = round1(value);
  });
  if (item.per100 && typeof item.per100 === "object") clean.per100 = Object.fromEntries(MACROS.map((key) => [key, Math.max(0, finite(item.per100[key]))]));
  if (item.estimated) clean.estimated = true;
  if (item.source) clean.source = text(item.source, 80);
  return clean;
}

function cleanIngredient(ingredient, index) {
  if (typeof ingredient === "string") return { id: `t${index}`, text: text(ingredient, 300) };
  if (!ingredient || typeof ingredient !== "object") throw new Error("Ingrediente de texto no valido");
  const clean = { id: text(ingredient.id, 60) || `t${index}`, text: text(ingredient.text, 300) };
  if (!clean.text) throw new Error("Hay un ingrediente de texto vacio");
  const qty = amountOrNull(ingredient.qty);
  if (qty != null) { clean.qty = qty; clean.unit = text(ingredient.unit, 30); clean.name = text(ingredient.name, 200); }
  if (ingredient.itemId) clean.itemId = text(ingredient.itemId, 60);
  if (ingredient.section) clean.section = text(ingredient.section, 80);
  if (ingredient.free) clean.free = true;
  return clean;
}

// Frontera de confianza: un archivo importado se valida antes de tocar nada.
export function validateRecipeBook(value) {
  const recipes = Array.isArray(value) ? value : value?.recipes;
  if (!Array.isArray(recipes)) throw new Error("El archivo debe traer una lista de recetas");
  if (recipes.length > 2000) throw new Error("El archivo trae demasiadas recetas");
  return recipes.map((recipe, index) => {
    if (!recipe || typeof recipe !== "object") throw new Error(`La receta ${index + 1} no es valida`);
    const name = text(recipe.name, 160);
    if (!name) throw new Error(`La receta ${index + 1} no tiene nombre`);
    const servings = recipe.servings == null ? 1 : Number(recipe.servings);
    if (!Number.isFinite(servings) || servings <= 0) throw new Error(`«${name}»: porciones no validas`);
    const tab = TAB_NAMES.includes(recipe.tab) ? recipe.tab : undefined;
    const group = tab && groupsOf(tab).includes(recipe.group) ? recipe.group : undefined;
    const clean = {
      name,
      servings,
      items: Array.isArray(recipe.items) ? recipe.items.slice(0, 200).map(cleanItem) : [],
      ingredients: Array.isArray(recipe.ingredients) ? recipe.ingredients.slice(0, 200).map(cleanIngredient) : [],
      steps: list(recipe.steps, 1200, 80),
    };
    if (tab) clean.tab = tab;
    if (group) clean.group = group;
    if (PLAN_LABELS.includes(recipe.plan)) clean.plan = recipe.plan;
    if (recipe.mine === true) clean.mine = true;
    ["cook", "source", "pending", "notes"].forEach((key) => { const value = text(recipe[key], 1500); if (value) clean[key] = value; });
    return clean;
  });
}

const hasText = (recipe) => (recipe.ingredients || []).length > 0 || (recipe.steps || []).length > 0;

// Suma recetas sin borrar ni reemplazar las que ya tienes. Si una receta del
// archivo se llama igual que una tuya, se completan sus datos descriptivos y se
// conservan tus ingredientes con macros, que son exactos.
export function mergeRecipeBook(current, incoming, uid) {
  const byName = new Map(current.map((recipe) => [normalizeName(recipe.name), recipe]));
  const seen = new Set();
  let added = 0; let completed = 0; let skipped = 0;
  const updates = new Map();
  const fresh = [];

  incoming.forEach((recipe) => {
    const key = normalizeName(recipe.name);
    if (seen.has(key)) { skipped += 1; return; }
    seen.add(key);
    const existing = byName.get(key);
    if (!existing) {
      fresh.push({ ...recipe, id: uid() });
      added += 1;
      return;
    }
    const patch = {};
    ["tab", "group", "plan", "cook", "source", "pending", "notes"].forEach((field) => {
      if (existing[field] == null && recipe[field] != null) patch[field] = recipe[field];
    });
    if (existing.mine !== true && recipe.mine === true) patch.mine = true;
    if (!hasText(existing) && hasText(recipe)) {
      patch.ingredients = (existing.items || []).length > 0
        ? recipe.ingredients.map(({ itemId, ...rest }) => rest) // tus macros no se enlazan a ciegas
        : recipe.ingredients;
      patch.steps = recipe.steps;
    }
    if ((existing.items || []).length === 0 && recipe.items.length > 0) {
      patch.items = recipe.items;
      patch.servings = recipe.servings;
      if (patch.ingredients === undefined && !hasText(existing)) patch.ingredients = recipe.ingredients;
    }
    if (Object.keys(patch).length === 0) { skipped += 1; return; }
    updates.set(existing.id, patch);
    completed += 1;
  });

  const recipes = [
    ...current.map((recipe) => (updates.has(recipe.id) ? { ...recipe, ...updates.get(recipe.id) } : recipe)),
    ...fresh,
  ];
  return { recipes, added, completed, skipped };
}
