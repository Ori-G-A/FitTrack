// Estimacion de macros para recetas escritas como texto.
//
// Lee una linea de ingredientes ("32 g de harina de trigo (4 cucharadas)"),
// separa cantidad, unidad y nombre, busca el alimento en el catalogo de la app
// o en una tabla de referencia corta, y lo convierte a gramos. Todo lo que sale
// de aqui es una estimacion y queda marcado como tal: los macros exactos son
// los de los alimentos que la persona arma en su biblioteca.
//
// Sin React, DOM ni Supabase.

import { CATALOG } from "./nutrition-config.js";
import { round1 } from "./nutrition-numbers.js";
import { normalizeName } from "./recipe-book.js";

// Alimentos frecuentes en recetas que el catalogo no trae, o que trae cocidos
// cuando la receta los usa crudos. Valores por 100 g/ml de referencia general.
export const REFERENCE_FOODS = [
  ["Azúcar blanca", 387, 0, 100, 0], ["Azúcar morena", 380, 0.1, 98, 0], ["Panela", 380, 0.4, 95, 0.1],
  ["Miel", 304, 0.3, 82, 0], ["Chocolate amargo (70%)", 598, 7.8, 46, 43], ["Chocolate de leche", 535, 7.6, 59, 30],
  ["Cacao en polvo", 228, 20, 58, 14], ["Leche condensada", 321, 7.9, 54, 8.7], ["Arequipe", 315, 6.8, 55, 7.4],
  ["Crema agria", 198, 2.4, 4.6, 19], ["Queso crema", 342, 6, 4.1, 34], ["Fécula de maíz (maicena)", 381, 0.3, 91, 0.1],
  ["Croissant", 406, 8.2, 46, 21], ["Arroz blanco (crudo)", 365, 7.1, 80, 0.7], ["Arroz integral (crudo)", 370, 7.9, 77, 2.9],
  ["Pasta (seca)", 371, 13, 75, 1.5], ["Lentejas (secas)", 352, 25, 63, 1.1], ["Frijoles (secos)", 333, 21, 60, 1.2],
  ["Garbanzos (secos)", 364, 19, 61, 6], ["Quinoa (cruda)", 368, 14, 64, 6], ["Plátano maduro o verde", 122, 1.3, 32, 0.4],
  ["Mayonesa", 680, 1, 0.6, 75], ["Salsa de tomate", 101, 1, 27, 0.1], ["Coco rallado", 660, 6.9, 24, 64],
  ["Leche de coco", 230, 2.3, 6, 24, "ml"], ["Yuca", 160, 1.4, 38, 0.3], ["Gelatina sin sabor", 335, 86, 0, 0],
  ["Salsa de soya", 53, 8.1, 4.9, 0.6, "ml"], ["Mostaza", 66, 4.4, 5.8, 4], ["Pan rallado (panko)", 395, 13, 72, 5],
  ["Vino blanco", 82, 0.1, 2.6, 0, "ml"], ["Cerveza", 43, 0.5, 3.6, 0, "ml"], ["Mirin", 240, 0.2, 43, 0, "ml"],
  ["Semillas de sésamo", 573, 18, 23, 50], ["Skyr", 63, 11, 4, 0.2], ["Proteína en polvo (whey)", 380, 78, 8, 5],
  ["Sriracha", 93, 2, 19, 0.9], ["Jengibre fresco", 80, 1.8, 18, 0.8], ["Espárragos", 20, 2.2, 3.9, 0.1],
  ["Leche en polvo", 496, 26, 38, 27],
].map(([name, kcal, protein, carbs, fat, unit = "g"]) => ({ name, kcal, protein, carbs, fat, unit, source: "tabla de referencia" }));

const ALL_FOODS = [
  ...CATALOG.map((food) => ({ ...food, source: "catálogo FitTrack" })),
  ...REFERENCE_FOODS,
];
const FOOD = new Map(ALL_FOODS.map((food) => [food.name, food]));

// Nombres de uso diario que no coinciden con el del catalogo. El orden no
// importa: gana el alias mas largo que aparezca en la linea.
const ALIASES = {
  "harina de trigo": "Harina de trigo (todo uso)", "harina": "Harina de trigo (todo uso)", "harina integral": "Harina integral",
  "harina de avena": "Harina de avena", "harina de almendras": "Harina de almendra", "harina pan": "Harina de maíz precocida (arepa)",
  "harina de maiz": "Harina de maíz precocida (arepa)", "huevo": "Huevo entero", "huevos": "Huevo entero",
  "clara": "Clara de huevo", "claras": "Clara de huevo", "leche": "Leche entera", "leche descremada": "Leche desnatada",
  "leche deslactosada": "Leche entera", "crema de leche": "Nata / crema de leche", "queso": "Queso fresco",
  "queso campesino": "Queso fresco", "queso costeno": "Queso fresco", "queso mozzarella": "Queso mozzarella",
  "queso parmesano": "Queso parmesano", "queso cheddar": "Queso cheddar", "yogur griego": "Yogur griego (entero)",
  "yogur": "Yogur natural", "mantequilla de mani": "Mantequilla de maní", "aceite": "Aceite de girasol",
  "aceite vegetal": "Aceite de girasol", "aceite de maiz": "Aceite de girasol", "aceite de oliva": "Aceite de oliva",
  "aceite de coco": "Aceite de coco", "pollo": "Pechuga de pollo (sin piel)", "pechuga": "Pechuga de pollo (sin piel)",
  "muslos": "Muslo de pollo (sin piel)", "muslo": "Muslo de pollo (sin piel)", "alas": "Ala de pollo (con piel)",
  "carne molida": "Carne molida 80/20", "carne de res": "Lomo / sirloin", "res": "Lomo / sirloin",
  "cerdo": "Lomo de cerdo", "tocineta": "Panceta / tocino", "tocino": "Panceta / tocino", "jamon": "Jamón cocido (magro)",
  "atun": "Atún en lata (en agua)", "camarones": "Camarón / gamba", "camaron": "Camarón / gamba",
  "arroz": "Arroz blanco (crudo)", "arroz integral": "Arroz integral (crudo)", "arroz cocido": "Arroz blanco (cocido)",
  "pasta": "Pasta (seca)", "espagueti": "Pasta (seca)", "spaghetti": "Pasta (seca)", "fideos": "Pasta (seca)",
  "lentejas": "Lentejas (secas)", "frijoles": "Frijoles (secos)", "frijol": "Frijoles (secos)", "garbanzos": "Garbanzos (secos)",
  "quinoa": "Quinoa (cruda)", "quinua": "Quinoa (cruda)", "avena": "Avena (seca)", "avena en hojuelas": "Avena (seca)",
  "papa": "Patata / papa", "papas": "Patata / papa", "papa criolla": "Patata / papa", "platano": "Plátano maduro o verde",
  "banano": "Plátano / banana", "banana": "Plátano / banana", "aguacate": "Aguacate", "aguacates": "Aguacate",
  "pimenton": "Pimiento rojo", "pimiento": "Pimiento rojo", "habichuela": "Judía verde / habichuela", "arveja": "Guisantes / arvejas (cocidos)",
  "arvejas": "Guisantes / arvejas (cocidos)", "mazorca": "Maíz dulce", "maiz": "Maíz dulce", "champinones": "Champiñones",
  "zucchini": "Calabacín", "calabacin": "Calabacín", "ahuyama": "Batata / boniato", "batata": "Batata / boniato",
  "azucar": "Azúcar blanca", "azucar morena": "Azúcar morena", "panela": "Panela", "miel": "Miel",
  "chocolate": "Chocolate amargo (70%)", "chocolate amargo": "Chocolate amargo (70%)", "chocolate de leche": "Chocolate de leche",
  "cacao": "Cacao en polvo", "cacao en polvo": "Cacao en polvo", "leche condensada": "Leche condensada", "arequipe": "Arequipe",
  "dulce de leche": "Arequipe", "crema agria": "Crema agria", "queso crema": "Queso crema", "maicena": "Fécula de maíz (maicena)",
  "fecula de maiz": "Fécula de maíz (maicena)", "croissant": "Croissant", "croissants": "Croissant", "mayonesa": "Mayonesa",
  "salsa de tomate": "Salsa de tomate", "coco rallado": "Coco rallado", "leche de coco": "Leche de coco", "yuca": "Yuca",
  "gelatina sin sabor": "Gelatina sin sabor", "tortilla de maiz": "Tortilla de maíz", "tortillas de maiz": "Tortilla de maíz",
  "tortilla de harina": "Tortilla de harina", "tortillas": "Tortilla de harina", "pan integral": "Pan integral", "pan": "Pan blanco",
  "mani": "Cacahuetes / maní", "parmesano": "Queso parmesano", "crema": "Nata / crema de leche",
  "crema para batir": "Nata / crema de leche", "crema de batir": "Nata / crema de leche", "salsa de soja": "Salsa de soya",
  "tamari": "Salsa de soya", "panko": "Pan rallado (panko)", "pan rallado": "Pan rallado (panko)", "ajonjoli": "Semillas de sésamo",
  "sesamo": "Semillas de sésamo", "jengibre": "Jengibre fresco", "proteina en polvo": "Proteína en polvo (whey)", "vino": "Vino blanco",
  "cerveza negra": "Cerveza", "leche en polvo": "Leche en polvo", "nueces": "Nueces", "almendras": "Almendras", "chia": "Semillas de chía", "linaza": "Semillas de lino / linaza",
};

// Sin aporte que valga la pena contar: no deja una receta como "parcial".
const FREE = ["sal", "pimienta", "agua", "hielo", "polvo de hornear", "bicarbonato", "levadura", "esencia", "vainilla",
  "canela", "comino", "oregano", "laurel", "paprika", "pimenton en polvo", "ajo en polvo", "cebolla en polvo", "especias",
  "tomillo", "romero", "cilantro", "perejil", "albahaca", "nuez moscada", "clavos", "jengibre en polvo", "curcuma", "color",
  "colorante", "vinagre", "zumo de limon", "jugo de limon", "ralladura", "aceite en spray", "al gusto", "cayena", "chile en polvo",
  "hojuelas de aji", "aji en hojuelas"];

// Peso aproximado de una unidad, por alimento.
const UNIT_WEIGHT = {
  "Huevo entero": 50, "Clara de huevo": 33, "Aguacate": 170, "Plátano / banana": 120, "Plátano maduro o verde": 250,
  "Cebolla": 110, "Tomate": 120, "Zanahoria": 70, "Patata / papa": 170, "Ajo": 5, "Limón": 60, "Manzana": 180,
  "Tortilla de maíz": 30, "Tortilla de harina": 45, "Pan blanco": 30, "Pan integral": 30, "Panceta / tocino": 12,
  "Jamón cocido (magro)": 20, "Queso fresco": 20, "Queso mozzarella": 20, "Croissant": 60, "Pimiento rojo": 150,
  "Pechuga de pollo (sin piel)": 200, "Muslo de pollo (sin piel)": 100, "Pepino": 200, "Calabacín": 200, "Mango": 300,
  "Fresa": 12, "Naranja": 130, "Pera": 180, "Kiwi": 75, "Maíz dulce": 150, "Yuca": 300,
};
// Peso aproximado de una cucharada y de una taza (en g) para lo que no es agua.
const SPOON_WEIGHT = { "Harina de trigo (todo uso)": 8, "Harina integral": 8, "Azúcar blanca": 12.5, "Azúcar morena": 12.5,
  "Mantequilla": 14, "Cacao en polvo": 7.5, "Miel": 21, "Fécula de maíz (maicena)": 8, "Avena (seca)": 6, "Semillas de chía": 12, "Leche en polvo": 8 };
const CUP_WEIGHT = { "Harina de trigo (todo uso)": 125, "Harina integral": 120, "Azúcar blanca": 200, "Azúcar morena": 200,
  "Avena (seca)": 90, "Arroz blanco (crudo)": 185, "Arroz integral (crudo)": 190, "Cacao en polvo": 85, "Harina de avena": 90,
  "Harina de almendra": 100, "Harina de maíz precocida (arepa)": 140, "Coco rallado": 80, "Queso mozzarella": 110, "Queso fresco": 120,
  "Lentejas (secas)": 190, "Frijoles (secos)": 190, "Garbanzos (secos)": 200, "Quinoa (cruda)": 170, "Mantequilla": 225,
  "Queso parmesano": 100, "Pan rallado (panko)": 60, "Leche en polvo": 128 };
// Contenido aproximado de una lata.
const CAN_WEIGHT = { "Leche condensada": 395, "Leche de coco": 400, "Atún en lata (en agua)": 120 };

const UNITS = [
  ["kg", ["kg", "kilo", "kilos", "kilogramo", "kilogramos"]], ["g", ["g", "gr", "grs", "gramo", "gramos"]],
  ["l", ["l", "lt", "litro", "litros"]], ["ml", ["ml", "mililitro", "mililitros", "cc"]],
  ["cda", ["cda", "cdas", "cucharada", "cucharadas"]], ["cdta", ["cdta", "cdtas", "cucharadita", "cucharaditas"]],
  ["taza", ["taza", "tazas"]], ["unidad", ["unidad", "unidades", "diente", "dientes", "lonja", "lonjas", "rebanada", "rebanadas", "tajada", "tajadas"]],
  ["pizca", ["pizca", "pizcas"]], ["lb", ["lb", "lbs", "libra", "libras"]], ["oz", ["oz", "onza", "onzas"]],
  ["lata", ["lata", "latas"]],
];
const UNIT_OF = new Map(UNITS.flatMap(([unit, words]) => words.map((word) => [word, unit])));

const FRACTIONS = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };
const NUMBER = String.raw`(\d+(?:[.,]\d+)?(?:\s*/\s*\d+)?|[½¼¾⅓⅔⅛])`;
const LEAD = new RegExp(String.raw`^${NUMBER}(?:\s*([½¼¾⅓⅔⅛]))?(?:\s*(?:-|a|o)\s*${NUMBER})?\s*`, "i");

const toNumber = (token) => {
  if (token == null) return null;
  if (FRACTIONS[token] != null) return FRACTIONS[token];
  if (token.includes("/")) { const [a, b] = token.split("/").map((part) => Number(part.trim())); return b ? a / b : null; }
  return Number(token.replace(",", "."));
};

// "32 g de harina de trigo (4 cucharadas)" → { qty: 32, unit: "g", name: "harina de trigo (4 cucharadas)" }
export function parseIngredientLine(line) {
  const textLine = String(line || "").trim();
  const match = textLine.match(LEAD);
  if (!match) {
    // "Queso crema 200 g": la cantidad al final, solo en gramos o mililitros.
    const tail = textLine.match(/^(.*?)[\s,:]+(\d+(?:[.,]\d+)?)\s*(g|gr|grs|gramos|ml|kg|l)\.?$/i);
    if (tail && tail[1]) {
      const unit = UNIT_OF.get(tail[3].toLowerCase());
      return { text: textLine, qty: Number(tail[2].replace(",", ".")), unit, name: tail[1].trim() };
    }
    return { text: textLine, qty: null, unit: "", name: textLine };
  }
  let qty = toNumber(match[1]);
  if (match[2]) qty += FRACTIONS[match[2]];
  let rest = textLine.slice(match[0].length);
  let unit = "";
  const word = rest.match(/^([a-záéíóúñ]+)\.?\b\s*/i);
  if (word && UNIT_OF.has(word[1].toLowerCase())) {
    unit = UNIT_OF.get(word[1].toLowerCase());
    rest = rest.slice(word[0].length);
  }
  rest = rest.replace(/^de\s+/i, "");
  if (!Number.isFinite(qty)) return { text: textLine, qty: null, unit: "", name: textLine };
  return { text: textLine, qty, unit, name: rest.trim() };
}

const words = (value) => normalizeName(value).split(" ").filter(Boolean);
// Singular y plural cuentan como la misma palabra: tomate/tomates, limon/limones.
const sameWord = (a, b) => a === b || a === `${b}s` || b === `${a}s` || a === `${b}es` || b === `${a}es`;

function containsPhrase(haystack, phrase) {
  for (let start = 0; start + phrase.length <= haystack.length; start += 1) {
    if (phrase.every((word, index) => sameWord(haystack[start + index], word))) return true;
  }
  return false;
}

const ALIAS_LIST = [
  ...Object.entries(ALIASES).map(([alias, food]) => [words(alias), food]),
  ...ALL_FOODS.flatMap((food) => food.name.replace(/\([^)]*\)/g, "").split("/").map((part) => [words(part), food.name])),
].filter(([phrase]) => phrase.length > 0)
  .sort((a, b) => b[0].length - a[0].length);

export function isFreeIngredient(name) {
  const hay = words(name.replace(/\([^)]*\)/g, ""));
  return FREE.some((entry) => containsPhrase(hay, words(entry))) && !ALIAS_LIST.some(([phrase]) => phrase.length > 1 && containsPhrase(hay, phrase));
}

export function matchFood(name) {
  const hay = words(String(name || "").replace(/\([^)]*\)/g, "").split(/\b(?:para|al gusto|opcional)\b/i)[0]);
  const found = ALIAS_LIST.find(([phrase]) => containsPhrase(hay, phrase));
  return found ? FOOD.get(found[1]) || null : null;
}

// Gramos (o ml) de una cantidad en la unidad de la receta, o null si no se sabe.
export function toBaseAmount(qty, unit, food) {
  if (qty == null || !food) return null;
  switch (unit) {
    case "g": case "ml": return qty;
    case "kg": case "l": return qty * 1000;
    case "cda": return qty * (SPOON_WEIGHT[food.name] || 15);
    case "cdta": return qty * (SPOON_WEIGHT[food.name] || 15) / 3;
    case "taza": return qty * (CUP_WEIGHT[food.name] || 240);
    case "pizca": return 0;
    case "lb": return qty * 453.6;
    case "oz": return qty * 28.35;
    case "lata": return CAN_WEIGHT[food.name] ? qty * CAN_WEIGHT[food.name] : null;
    case "unidad": case "": return UNIT_WEIGHT[food.name] ? qty * UNIT_WEIGHT[food.name] : null;
    default: return null;
  }
}

// Macros estimados de una linea ya separada, contra un alimento dado.
function itemFor(food, parsed, id, source) {
  const amount = toBaseAmount(parsed.qty, parsed.unit, food);
  if (!food || amount == null || !(amount > 0)) return null;
  const factor = amount / 100;
  const per = (key) => (Number.isFinite(Number(food[key])) ? Number(food[key]) : 0);
  return {
    id, name: food.name, grams: round1(amount), unit: food.unit === "ml" ? "ml" : "g",
    kcal: round1(per("kcal") * factor), protein: round1(per("protein") * factor), carbs: round1(per("carbs") * factor), fat: round1(per("fat") * factor),
    per100: { kcal: per("kcal"), protein: per("protein"), carbs: per("carbs"), fat: per("fat") },
    estimated: true, source,
  };
}

// Tu alimento de la biblioteca cuyo nombre aparece en la linea, el mas largo.
function matchOwnFood(name, foods) {
  const hay = words(String(name || "").replace(/\([^)]*\)/g, ""));
  return (foods || [])
    .filter((food) => food && food.name)
    .map((food) => [words(food.name.replace(/\([^)]*\)/g, "")), food])
    .filter(([phrase]) => phrase.length > 0 && containsPhrase(hay, phrase))
    .sort((a, b) => b[0].length - a[0].length)[0]?.[1] || null;
}

// 012 FR-003: una linea escrita se convierte en linea de la lista con su
// propuesta de macros: primero tus alimentos, luego el catalogo y la tabla de
// referencia. Lo que no se reconoce queda sin macros, nunca se inventa.
export function estimateLine(text, foods = [], id = "l") {
  const raw = String(text || "").trim();
  const parsed = parseIngredientLine(raw);
  const line = { id, text: raw, qty: parsed.qty, unit: parsed.unit, name: parsed.name };
  if (isFreeIngredient(parsed.name)) return { ...line, free: true, item: null };
  const own = matchOwnFood(parsed.name, foods);
  const item = (own && itemFor(own, parsed, `e-${id}`, "mis alimentos"))
    || (() => { const food = matchFood(parsed.name); return food ? itemFor(food, parsed, `e-${id}`, food.source) : null; })();
  return { ...line, item };
}

// Convierte las lineas de una receta en ingredientes de texto y, donde se pudo
// estimar, en ingredientes con macros enlazados a ellos.
export function estimateIngredients(lines) {
  const ingredients = [];
  const items = [];
  let section = "";
  lines.forEach((raw, index) => {
    const line = String(raw || "").trim();
    if (!line) return;
    if (line.endsWith(":")) { section = line.slice(0, -1); return; }
    const parsed = parseIngredientLine(line);
    const ingredient = { id: `t${index}`, text: line };
    if (parsed.qty != null) Object.assign(ingredient, { qty: parsed.qty, unit: parsed.unit, name: parsed.name });
    if (section) ingredient.section = section;
    if (isFreeIngredient(parsed.name)) {
      ingredient.free = true;
      ingredients.push(ingredient);
      return;
    }
    const food = matchFood(parsed.name);
    const amount = toBaseAmount(parsed.qty, parsed.unit, food);
    if (food && amount != null && amount > 0) {
      const factor = amount / 100;
      const item = {
        id: `e${index}`, name: food.name, grams: round1(amount), unit: food.unit || "g",
        kcal: round1(food.kcal * factor), protein: round1(food.protein * factor), carbs: round1(food.carbs * factor), fat: round1(food.fat * factor),
        per100: { kcal: food.kcal, protein: food.protein, carbs: food.carbs, fat: food.fat },
        estimated: true, source: food.source,
      };
      items.push(item);
      ingredient.itemId = item.id;
    }
    ingredients.push(ingredient);
  });
  return { ingredients, items };
}
