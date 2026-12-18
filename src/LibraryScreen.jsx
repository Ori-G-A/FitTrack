import { saveTrainingRoutine, appendRoutineTemplates } from "./training-routines.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { CATALOG, CATALOG_CATS } from "./nutrition-config.js";
import { EXERCISE_PRESETS, MUSCLES } from "./training-config.js";
import { scaleFood } from "./nutrition-numbers.js";
import { uid } from "./id-utils.js";
import { recipeTotals } from "./nutrition-model.js";
import { estimateLine } from "./recipe-estimate.js";
import { TAB_NAMES, PLAN_LABELS, MACRO_STATUS_LABEL, groupsOf, recipeMacros, rescaleRecipe, setItemAmount, filterRecipes, tabCounts, validateRecipeBook, hasYield, recipeLines, linesToRecipe, setLineAmount } from "./recipe-book.js";
import { parseRecipeText, planRecipeIntake, applyRecipeIntake } from "./recipe-intake.js";
import { foodData, saveFoodRecord, appendCatalogFood, saveRecipeRecord, appendRecipeIngredient, removeRecordById } from "./nutrition-records.js";
import { PLACES, ROUTINE_TEMPLATES, WARMUP, routinePlace, templateToAppRoutine } from "./fase1Config.js";
import { toast } from "./toast.jsx";

// Biblioteca: lista a la izquierda, ficha a la derecha.
//
// Antes abria con el formulario de alta y las listas quedaban debajo, asi que lo
// primero que veias al entrar a consultar era un formulario vacio. Ahora entras a
// la lista y el alta es un boton; la ficha ocupa el panel derecho, que en movil
// pasa a ser la pantalla entera.

const num = (value) => String(Math.round(Number(value) * 10) / 10).replace(".", ",");
const TABS = [["mis", "ALIMENTOS"], ["catalogo", "CATÁLOGO"], ["recetas", "RECETAS"], ["rutinas", "RUTINAS"]];
const EMPTY_FOOD = { name: "", kcal: "", protein: "", carbs: "", fat: "", unit: "g" };
// El boton y el subtitulo concuerdan en genero y numero: "Nuevo rutina" y
// "1 recetas" se leen como texto sin terminar.
const NEW_LABEL = { mis: "Nuevo alimento", recetas: "Nueva receta", rutinas: "Nueva rutina" };
const plural = (count, singular, plural_) => `${count} ${count === 1 ? singular : plural_}`;

const macroLine = (item) => `${Math.round(item.kcal)} kcal · P ${num(item.protein)} · C ${num(item.carbs)} · G ${num(item.fat)}`;


function Rows({ rows }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {rows.map((row, index) => (
        <div key={row.k} style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: index < rows.length - 1 ? "1px solid var(--hair)" : "none" }}>
          <span style={{ fontFamily: "'IBM Plex Mono'", fontSize: 10.5, color: "var(--muted)" }}>{row.k}</span>
          <span style={{ fontFamily: "'IBM Plex Mono'", fontSize: 12.5, fontWeight: 600, textAlign: "right" }}>{row.v}</span>
        </div>
      ))}
    </div>
  );
}

function Item({ title, meta, selected, onClick }) {
  return (
    <button className={selected ? "ft-dc-row sel" : "ft-dc-row"} onClick={onClick}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="nm" style={{ display: "block" }}>{title}</span>
        <span className="mt" style={{ display: "block" }}>{meta}</span>
      </span>
      <span className="go">›</span>
    </button>
  );
}

/* ---------------------------- fichas ---------------------------- */

function FoodDetail({ food, onSave, onDelete, onClose }) {
  const [draft, setDraft] = useState(food ? { ...food } : EMPTY_FOOD);
  useEffect(() => setDraft(food ? { ...food } : EMPTY_FOOD), [food?.id]); // eslint-disable-line
  const fields = [["kcal", "Kcal"], ["protein", "Proteína"], ["carbs", "Carbos"], ["fat", "Grasa"]];
  const valid = draft.name.trim().length > 0;

  return (
    <div className="ft-dc-card" style={{ marginTop: 0 }}>
      <div className="h">
        <span>{food ? "Editar alimento" : "Nuevo alimento"}</span>
        <span>por 100 {draft.unit}</span>
      </div>
      <label className="ft-lib-field">
        <span>Nombre</span>
        <input className="ft-input" placeholder="Ej. Pechuga de pollo (cruda)" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
      </label>
      <label className="ft-lib-field">
        <span>Se mide en</span>
        <select className="ft-select" value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })}>
          <option value="g">Sólido (g)</option>
          <option value="ml">Líquido (ml)</option>
        </select>
      </label>
      <div className="ft-lib-nums">
        {fields.map(([key, label]) => (
          <label key={key} className="ft-lib-field">
            <span>{label}</span>
            <input className="ft-input ft-mono" type="number" inputMode="decimal" placeholder="0" value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
          </label>
        ))}
      </div>
      <div className="ft-dc-acts">
        <button className="ft-dc-btn" disabled={!valid} onClick={() => onSave(draft)}>{food ? "Guardar cambios" : "Añadir a mi biblioteca"}</button>
        {food && <button className="ft-dc-btn ghost" onClick={() => onDelete(food.id)}>Eliminar</button>}
        <button className="ft-dc-btn ghost" onClick={onClose}>Cerrar</button>
      </div>
    </div>
  );
}

// Texto de varias lineas <-> lista: un paso por linea.
const linesOf = (value) => String(value || "").split("\n").map((line) => line.trim()).filter(Boolean);
const macroRow = (macros) => `${Math.round(macros.kcal)} kcal · P ${num(macros.protein)} · C ${num(macros.carbs)} · G ${num(macros.fat)}`;
const parseAmount = (value) => Number(String(value).trim().replace(",", "."));
const dropEmpty = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined && value !== null && value !== false));

// 012 FR-014: la ficha se edita por partes. Una receta nueva abre todo para
// escribir; una armada solo con tus alimentos (sin pasos y con cada linea con
// macros) abre su lista para editar; el resto abre para leer.
const PARTS = ["datos", "ingredientes", "preparacion", "notas"];
function initialEditing(recipe) {
  if (!recipe) return PARTS;
  const onlyFoods = (recipe.steps || []).length === 0 && (recipe.ingredients || []).every((ingredient) => ingredient.itemId);
  return onlyFoods ? ["ingredientes"] : [];
}
// Lo que la ficha guarda, con los mismos campos para el borrador y para lo
// guardado: asi "hay cambios" es una comparacion y no una bandera.
function draftOf(recipe) {
  return {
    name: recipe?.name || "",
    servings: hasYield(recipe) ? String(recipe.servings) : "",
    lines: recipe ? recipeLines(recipe) : [],
    meta: { tab: recipe?.tab || "", group: recipe?.group || "", plan: recipe?.plan || "", mine: recipe?.mine === true },
    stepsText: (recipe?.steps || []).join("\n"),
    cook: recipe?.cook || "", source: recipe?.source || "", pending: recipe?.pending || "", notes: recipe?.notes || "",
  };
}
function dataOf(draft, recipe) {
  const { ingredients, items } = linesToRecipe(draft.lines);
  const steps = linesOf(draft.stepsText);
  const data = { name: draft.name.trim(), items };
  // 012 FR-005: vacio es "falta el rinde"; lo escrito se guarda como antes.
  const servings = String(draft.servings).trim() === "" ? undefined : Number(draft.servings) || 1;
  if (servings !== undefined || (recipe && "servings" in recipe)) data.servings = servings;
  const optional = {
    tab: draft.meta.tab || undefined, group: draft.meta.tab && draft.meta.group ? draft.meta.group : undefined,
    plan: draft.meta.plan || undefined, mine: draft.meta.mine || undefined,
    ingredients: ingredients.length ? ingredients : undefined, steps: steps.length ? steps : undefined,
    cook: draft.cook.trim() || undefined, source: draft.source.trim() || undefined,
    pending: draft.pending.trim() || undefined, notes: draft.notes.trim() || undefined,
  };
  Object.entries(optional).forEach(([key, value]) => { if (value !== undefined || (recipe && key in recipe)) data[key] = value; });
  return data;
}

function MacroNote({ macros }) {
  if (macros.status === "sin_macros") return <div className="n">Sin macros aún: escribe la cantidad de sus ingredientes o elige uno de tus alimentos para poder registrarla en Nutrición.</div>;
  return (
    <div className="n">
      {macros.status === "parcial" && <>Macros parciales: {plural(macros.missing, "ingrediente no tiene", "ingredientes no tienen")} cantidad o alimento reconocido. </>}
      {macros.estimated && <>Algunos macros son estimados; puedes cambiar cada cantidad o elegir uno de tus alimentos en la lista.</>}
    </div>
  );
}

function PartHead({ title, part, editing, onEdit, aside }) {
  return (
    <div className="h" style={{ marginTop: 6, alignItems: "center" }}>
      <span>{title}</span>
      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {aside}
        {!editing && <button className="ft-dc-chip" aria-label={`Editar ${title.toLowerCase()}`} onClick={() => onEdit(part)}>EDITAR</button>}
      </span>
    </div>
  );
}

// Una linea de la lista en modo edicion: el texto, la cantidad y de donde
// salen sus macros. Cambiar la cantidad cambia el texto y los macros a la vez.
function LineRow({ line, foods, onChange, onRemove }) {
  const amount = line.qty != null ? line.qty : line.item ? line.item.grams : "";
  const pickFood = (id) => {
    if (!id) return onChange({ ...line, item: null });
    const food = foods.find((entry) => entry.id === id);
    if (!food) return;
    const grams = line.item ? Number(line.item.grams) : ["g", "ml"].includes(line.unit) && line.qty > 0 ? line.qty : 100;
    const [item] = appendRecipeIngredient([], food, grams, scaleFood(food, grams), uid);
    onChange({ ...line, item });
  };
  const source = line.item ? (line.item.estimated ? `estimado · ${line.item.source || "catálogo"}` : "exacto") : line.free ? "no cuenta" : "sin macros";
  return (
    <div className="ft-dc-row" style={{ cursor: "default", flexWrap: "wrap", gap: 6 }}>
      <input key={`${line.id}-t-${line.text}`} className="ft-input" style={{ flex: "1 1 220px", minWidth: 0 }} type="text" aria-label="Ingrediente" defaultValue={line.text}
        onBlur={(e) => onChange(e.target.value, true)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
      <input key={`${line.id}-q-${amount}`} className="ft-input ft-mono" style={{ width: 72 }} type="text" inputMode="decimal"
        aria-label={`Cantidad de ${line.text}`} defaultValue={amount === "" ? "" : num(amount)}
        onBlur={(e) => { const value = parseAmount(e.target.value); if (e.target.value.trim() !== "" && Number.isFinite(value) && value !== Number(amount)) onChange(setLineAmount(line, value)); }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
      <span className="mt">{line.qty != null ? line.unit || "" : line.item ? line.item.unit || "g" : ""}</span>
      <button className="ft-dc-chip" onClick={onRemove}>QUITAR</button>
      <span className="mt" style={{ flexBasis: "100%", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <span>{line.item ? `${line.item.name} · ${num(line.item.grams)} ${line.item.unit || "g"} · ${Math.round(line.item.kcal)} kcal · P ${num(line.item.protein)}` : "—"} · {source}</span>
        {foods.length > 0 && (
          <select className="ft-select" style={{ maxWidth: 200 }} aria-label={`Alimento de ${line.text}`} value={line.item && foods.some((food) => food.name === line.item.name && !line.item.estimated) ? foods.find((food) => food.name === line.item.name).id : ""}
            onChange={(e) => pickFood(e.target.value)}>
            <option value="">{line.item ? "Usar uno de mis alimentos…" : "Elegir de mis alimentos…"}</option>
            {foods.map((food) => <option key={food.id} value={food.id}>{food.name}</option>)}
          </select>
        )}
      </span>
    </div>
  );
}

function RecipeDetail({ recipe, foods, onSave, onDelete, onClose }) {
  const start = draftOf(recipe);
  const [name, setName] = useState(start.name);
  const [servings, setServings] = useState(start.servings);
  const [lines, setLines] = useState(start.lines);
  const [pickId, setPickId] = useState("");
  const [grams, setGrams] = useState("");
  const [lineText, setLineText] = useState("");
  const [section, setSection] = useState("");
  const [meta, setMeta] = useState(start.meta);
  const [stepsText, setStepsText] = useState(start.stepsText);
  const [cook, setCook] = useState(start.cook);
  const [source, setSource] = useState(start.source);
  const [pending, setPending] = useState(start.pending);
  const [notes, setNotes] = useState(start.notes);
  const [editing, setEditing] = useState(initialEditing(recipe));
  const base = hasYield(recipe) && Number(recipe.servings) > 0 ? Number(recipe.servings) : 1;
  const [shown, setShown] = useState(base);
  // Al abrir otra receta, o al guardar esta, la ficha vuelve a lo guardado.
  useEffect(() => {
    const next = draftOf(recipe);
    setName(next.name); setServings(next.servings); setLines(next.lines); setMeta(next.meta);
    setStepsText(next.stepsText); setCook(next.cook); setSource(next.source); setPending(next.pending); setNotes(next.notes);
    setPickId(""); setGrams(""); setLineText(""); setSection("");
    setEditing(initialEditing(recipe)); setShown(base);
  }, [recipe]); // eslint-disable-line

  // Los ingredientes con macros son las lineas que los tienen: una sola lista.
  const items = lines.filter((line) => line.item).map((line) => line.item);
  const setItems = (next) => {
    const list = typeof next === "function" ? next(items) : next;
    const keep = new Set(list.map((item) => item.id));
    setLines((current) => [
      ...current.filter((line) => !line.item || keep.has(line.item.id)).map((line) => (line.item ? { ...line, item: list.find((item) => item.id === line.item.id) } : line)),
      ...list.filter((item) => !current.some((line) => line.item?.id === item.id))
        .map((item) => ({ id: `l-${item.id}`, text: `${item.name}: ${num(item.grams)} ${item.unit || "g"}`, qty: item.grams, unit: item.unit || "g", name: item.name, item })),
    ]);
  };
  const picked = foods.find((food) => food.id === pickId) || null;
  const addItem = () => {
    if (!picked || !grams) return;
    const scaled = scaleFood(picked, grams);
    const [item] = appendRecipeIngredient([], picked, grams, scaled, uid);
    setLines((current) => [...current, dropEmpty({ id: `l-${item.id}`, text: `${item.name}: ${num(item.grams)} ${item.unit || "g"}`, qty: item.grams, unit: item.unit || "g", name: item.name, section: section || undefined, item })]);
    setPickId(""); setGrams("");
  };
  const total = recipeTotals({ items });
  // 012 FR-003: una linea escrita trae su propuesta de macros.
  const addLine = () => {
    const text = lineText.trim();
    if (!text) return;
    if (text.endsWith(":")) { setSection(text.slice(0, -1).trim()); setLineText(""); return; }
    const line = estimateLine(text, foods, uid());
    setLines((current) => [...current, { ...line, ...(section ? { section } : {}) }]);
    setLineText("");
  };
  const updateLine = (line, next, isText) => {
    if (!isText) { setLines((current) => current.map((entry) => (entry.id === line.id ? next : entry))); return; }
    const text = String(next || "").trim();
    if (!text || text === line.text) return;
    const parsed = estimateLine(text, foods, line.id);
    let item = line.item;
    if (item && line.qty > 0 && parsed.qty > 0 && parsed.qty !== line.qty) item = setItemAmount(item, Number(item.grams) * parsed.qty / line.qty);
    if (!item) item = parsed.item;
    const { qty, unit, name: food, free, ...rest } = line;
    const updated = { ...rest, text: parsed.text, item };
    if (parsed.qty != null) Object.assign(updated, { qty: parsed.qty, unit: parsed.unit, name: parsed.name });
    if (parsed.free) updated.free = true;
    setLines((current) => current.map((entry) => (entry.id === line.id ? updated : entry)));
  };

  const draft = { name, servings, lines, meta, stepsText, cook, source, pending, notes };
  const data = dataOf(draft, recipe);
  const changed = !recipe || JSON.stringify(data) !== JSON.stringify(dataOf(draftOf(recipe), recipe));
  const canSave = name.trim().length > 0 && (lines.length > 0 || linesOf(stepsText).length > 0) && changed;
  const save = () => onSave(data);
  const edit = (part) => setEditing((current) => (current.includes(part) ? current : [...current, part]));
  const isEditing = (part) => editing.includes(part);

  // Lo que se ve: el borrador, o la receta escalada si cambiaste las porciones
  // para leerla. Escalar no cambia nada hasta que lo guardas.
  const scaling = recipe && hasYield(recipe) && shown !== base && !isEditing("ingredientes");
  const shownRecipe = scaling ? rescaleRecipe(recipe, shown) : { ...data, servings: data.servings };
  const macros = recipeMacros(shownRecipe);
  const shownLines = scaling ? recipeLines(shownRecipe) : lines;
  const step = shown <= 1 ? 0.5 : 1;
  const blocks = [];
  shownLines.forEach((line) => {
    const last = blocks[blocks.length - 1];
    if (last && last.section === (line.section || "")) last.lines.push(line);
    else blocks.push({ section: line.section || "", lines: [line] });
  });
  const tags = [meta.tab, meta.tab && meta.group, meta.plan, meta.mine ? "Receta propia" : null].filter(Boolean);

  return (
    <div className="ft-dc-card" style={{ marginTop: 0 }}>
      <div className="h">
        <span>{recipe ? name.trim() || recipe.name : "Nueva receta"}</span>
        <span>{MACRO_STATUS_LABEL[macros.status]}</span>
      </div>

      {/* Datos: nombre, rinde y clasificacion. */}
      {isEditing("datos") ? (
        <>
          <label className="ft-lib-field">
            <span>Nombre</span>
            <input className="ft-input" placeholder="Ej. Bowl de yogur griego" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="ft-lib-field">
            <span>Rinde (porciones). Déjalo vacío si no lo sabes.</span>
            <input className="ft-input ft-mono" type="number" inputMode="decimal" placeholder="Falta el rinde" value={servings} onChange={(e) => setServings(e.target.value)} />
          </label>
          <div className="ft-lib-nums">
            <label className="ft-lib-field">
              <span>Pestaña</span>
              <select className="ft-select" value={meta.tab} onChange={(e) => setMeta({ ...meta, tab: e.target.value, group: "" })}>
                <option value="">Sin pestaña</option>
                {TAB_NAMES.map((tabName) => <option key={tabName}>{tabName}</option>)}
              </select>
            </label>
            {groupsOf(meta.tab).length > 0 && (
              <label className="ft-lib-field">
                <span>Grupo</span>
                <select className="ft-select" value={meta.group} onChange={(e) => setMeta({ ...meta, group: e.target.value })}>
                  <option value="">Sin grupo</option>
                  {groupsOf(meta.tab).map((groupName) => <option key={groupName}>{groupName}</option>)}
                </select>
              </label>
            )}
            <label className="ft-lib-field">
              <span>Plan</span>
              <select className="ft-select" value={meta.plan} onChange={(e) => setMeta({ ...meta, plan: e.target.value })}>
                <option value="">Sin etiqueta</option>
                {PLAN_LABELS.map((label) => <option key={label}>{label}</option>)}
              </select>
            </label>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input type="checkbox" checked={meta.mine} onChange={(e) => setMeta({ ...meta, mine: e.target.checked })} />
            Receta propia
          </label>
        </>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {tags.map((tag) => <span key={tag} className="ft-dc-tag">{tag.toUpperCase()}</span>)}
            <span style={{ flex: 1 }} />
            <button className="ft-dc-chip" aria-label="Editar datos" onClick={() => edit("datos")}>EDITAR</button>
          </div>
          {hasYield(data) ? (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontFamily: "'IBM Plex Mono'", fontSize: 10.5, color: "var(--muted)", flex: 1 }}>PORCIONES · RINDE {num(data.servings)}</span>
              {recipe && hasYield(recipe) && !isEditing("ingredientes") && (
                <>
                  <button className="ft-dc-step sm" aria-label="Menos porciones" disabled={shown <= 0.5} onClick={() => setShown((value) => Math.max(0.5, value - step))}>−</button>
                  <span className="ft-mono" style={{ minWidth: 34, textAlign: "center", fontWeight: 600 }}>{num(shown)}</span>
                  <button className="ft-dc-step sm" aria-label="Más porciones" onClick={() => setShown((value) => value + (value < 1 ? 0.5 : 1))}>+</button>
                </>
              )}
            </div>
          ) : (
            <button className="ft-dc-quiet" onClick={() => edit("datos")} style={{ cursor: "pointer", marginTop: 0 }}>
              <span style={{ flex: 1 }}>Falta el rinde. Sin él ves los macros de la receta entera; pon cuántas porciones salen para ver cada porción.</span>
              <span style={{ fontFamily: "'IBM Plex Mono'", fontSize: 13 }}>›</span>
            </button>
          )}
          {scaling && (
            <button className="ft-dc-quiet" onClick={() => onSave((({ servings: s, items: i, ingredients }) => ({ servings: s, items: i, ...(ingredients ? { ingredients } : {}) }))(rescaleRecipe(recipe, shown)))} style={{ cursor: "pointer", marginTop: 0 }}>
              <span style={{ flex: 1 }}>Guardar la receta con {num(shown)} porciones (cambia cantidades y macros).</span>
              <span style={{ fontFamily: "'IBM Plex Mono'", fontSize: 13 }}>›</span>
            </button>
          )}
        </>
      )}

      {/* 012 FR-006: sin rinde solo hay total; con rinde, total y porcion. */}
      {macros.status !== "sin_macros" && (
        <Rows rows={[
          { k: hasYield(shownRecipe) ? "TOTAL" : "TOTAL · RECETA ENTERA", v: macroRow(macros.total) },
          ...(macros.perServing ? [{ k: "POR PORCIÓN", v: macroRow(macros.perServing) }] : []),
        ]} />
      )}
      {(macros.status !== "completo" || macros.estimated) && <MacroNote macros={macros} />}

      {/* Ingredientes: una sola lista. */}
      <PartHead title="Ingredientes" part="ingredientes" editing={isEditing("ingredientes")} onEdit={edit} aside={<span>{plural(lines.length, "línea", "líneas")}</span>} />
      {isEditing("ingredientes") ? (
        <>
          {lines.length > 0 && (
            <div className="ft-dc-list" style={{ marginTop: 2 }}>
              {lines.map((line, index) => (
                <React.Fragment key={line.id}>
                  {(line.section || "") !== (lines[index - 1]?.section || "") && line.section && <div className="mt" style={{ fontWeight: 600, marginTop: 6 }}>{line.section}</div>}
                  <LineRow line={line} foods={foods} onChange={(next, isText) => updateLine(line, next, isText)} onRemove={() => setLines((current) => current.filter((entry) => entry.id !== line.id))} />
                </React.Fragment>
              ))}
            </div>
          )}
          <div className="ft-lib-line" style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input className="ft-input" style={{ flex: 1, minWidth: 0 }} type="text" aria-label="Nueva línea de ingrediente"
              placeholder={section ? `En «${section}»: 2 huevos` : "Escribe un ingrediente: 250 g de harina de trigo"} value={lineText}
              onChange={(e) => setLineText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addLine()} />
            <button className="ft-dc-btn ghost" disabled={!lineText.trim()} onClick={addLine}>Añadir línea</button>
          </div>
          <div className="mt">Una línea que termina en dos puntos («Masa:») abre un subtítulo para las siguientes.</div>
          {foods.length > 0 && (
            <div className="ft-lib-add">
              <select className="ft-select" value={pickId} onChange={(e) => setPickId(e.target.value)}>
                <option value="">O elige uno de tus alimentos…</option>
                {foods.map((food) => <option key={food.id} value={food.id}>{food.name}</option>)}
              </select>
              <input className="ft-input ft-mono" type="number" inputMode="decimal" placeholder={picked ? picked.unit || "g" : "g"} value={grams}
                onChange={(e) => setGrams(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addItem()} />
              <button className="ft-dc-btn ghost" disabled={!picked || !grams} onClick={addItem}>Añadir</button>
            </div>
          )}
        </>
      ) : blocks.length > 0 ? (
        blocks.map((block, index) => (
          <div key={index}>
            {block.section && <div className="mt" style={{ fontWeight: 600, marginTop: 6 }}>{block.section}</div>}
            <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
              {block.lines.map((line) => <li key={line.id}>{line.text}{!line.item && !line.free ? <span className="mt"> · sin macros</span> : null}</li>)}
            </ul>
          </div>
        ))
      ) : <div className="ft-dc-empty" style={{ padding: "6px 0" }}>Sin ingredientes.</div>}

      {/* Preparacion. */}
      <PartHead title="Preparación" part="preparacion" editing={isEditing("preparacion")} onEdit={edit} />
      {isEditing("preparacion") ? (
        <label className="ft-lib-field">
          <span>Un paso por línea</span>
          <textarea className="ft-input" rows={5} value={stepsText} onChange={(e) => setStepsText(e.target.value)} />
        </label>
      ) : linesOf(stepsText).length > 0 ? (
        <ol style={{ margin: "4px 0 0", paddingLeft: 20 }}>
          {linesOf(stepsText).map((text, index) => <li key={index} style={{ marginBottom: 4 }}>{text}</li>)}
        </ol>
      ) : <div className="ft-dc-empty" style={{ padding: "6px 0" }}>Sin preparación.</div>}

      {/* Coccion, fuente, pendientes y notas. */}
      <PartHead title="Cocción y notas" part="notas" editing={isEditing("notas")} onEdit={edit} />
      {isEditing("notas") ? (
        <>
          <label className="ft-lib-field">
            <span>Horno o cocción</span>
            <input className="ft-input" placeholder="Ej. 180 °C, 35 min" value={cook} onChange={(e) => setCook(e.target.value)} />
          </label>
          <label className="ft-lib-field">
            <span>Fuente</span>
            <input className="ft-input" value={source} onChange={(e) => setSource(e.target.value)} />
          </label>
          <label className="ft-lib-field">
            <span>Pendiente</span>
            <input className="ft-input" value={pending} onChange={(e) => setPending(e.target.value)} />
          </label>
          <label className="ft-lib-field">
            <span>Notas</span>
            <textarea className="ft-input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </>
      ) : (cook || source || pending || notes) ? (
        <>
          {cook && <div className="n"><b style={{ color: "var(--text)" }}>Horno o cocción.</b> {cook}</div>}
          {source && <div className="n"><b style={{ color: "var(--text)" }}>Fuente.</b> {source}</div>}
          {pending && <div className="n"><b style={{ color: "var(--text)" }}>Pendiente.</b> {pending}</div>}
          {notes && <div className="n" style={{ whiteSpace: "pre-line" }}><b style={{ color: "var(--text)" }}>Notas.</b> {notes}</div>}
        </>
      ) : <div className="ft-dc-empty" style={{ padding: "6px 0" }}>Sin notas.</div>}

      <div className="ft-dc-acts">
        <button className="ft-dc-btn" disabled={!canSave} onClick={save}>
          {recipe ? "Guardar cambios" : "Guardar receta"}
        </button>
        {recipe && <button className="ft-dc-btn ghost" onClick={() => onDelete(recipe.id)}>Eliminar</button>}
        <button className="ft-dc-btn ghost" onClick={onClose}>Cerrar</button>
      </div>
    </div>
  );
}

// 012 FR-008 y FR-009: pegar una o varias recetas. Nada cambia hasta revisar
// y confirmar.
function PastePanel({ foods, onReview, onClose }) {
  const [text, setText] = useState("");
  const [errors, setErrors] = useState([]);
  const review = () => {
    const result = parseRecipeText(text, foods);
    setErrors(result.errors);
    if (result.errors.length === 0) onReview(result.recipes);
  };
  return (
    <div className="ft-dc-card" style={{ marginTop: 0 }}>
      <div className="h"><span>Pegar recetas</span><span>se revisan antes de guardar</span></div>
      <div className="n">Pega una receta o varias. Para varias, empieza cada una con «## Nombre»; «# Pestaña» o «# Grupo» las clasifica, y «### Ingredientes», «### Preparación» y «### Cocción» separan sus partes. También lee «Plan:», «Rinde:», «Fuente:» y «Pendiente:».</div>
      <label className="ft-lib-field">
        <span>Texto de las recetas</span>
        <textarea className="ft-input" rows={12} aria-label="Texto de las recetas" placeholder={"## Arepas de queso\nRinde: 4\n### Ingredientes\n- 200 g de harina de maíz\n- Queso al gusto\n### Preparación\n1. Amasar\n2. Asar"}
          value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {errors.length > 0 && (
        <div className="n" role="alert">
          <b style={{ color: "var(--text)" }}>No guardé nada.</b>
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{errors.map((error) => <li key={error}>{error}</li>)}</ul>
        </div>
      )}
      <div className="ft-dc-acts">
        <button className="ft-dc-btn" disabled={!text.trim()} onClick={review}>Revisar</button>
        <button className="ft-dc-btn ghost" onClick={onClose}>Cerrar</button>
      </div>
    </div>
  );
}

const INTAKE_LABEL = { nueva: "NUEVA", igual: "YA LA TIENES", distinta: "DISTINTA", repetida: "REPETIDA" };

// 012 FR-011 y FR-012: la revision muestra que pasara con cada receta. Solo al
// confirmar se añade, se reemplaza o se retira algo.
function ReviewPanel({ plan, onChoose, onConfirm, onClose }) {
  const { counts } = plan;
  const removed = [...new Map(plan.entries.flatMap((entry) => entry.replaces.map((target) => [target.id, { ...target, by: entry.incoming.name }]))).values()];
  const different = plan.entries.filter((entry) => entry.status === "distinta");
  const allNew = different.length > 0 && different.every((entry) => entry.choice === "nueva");
  return (
    <div className="ft-dc-card" style={{ marginTop: 0 }}>
      <div className="h"><span>Revisar recetas</span><span>{plural(plan.entries.length, "receta", "recetas")}</span></div>
      <Rows rows={[
        { k: "NUEVAS", v: String(counts.nueva) },
        { k: "YA LAS TIENES", v: String(counts.igual) },
        { k: "DISTINTAS A LAS TUYAS", v: String(counts.distinta) },
        { k: "REPETIDAS EN LO QUE ENTRA", v: String(counts.repetida) },
        { k: "TUYAS QUE SE RETIRAN", v: String(counts.retiradas) },
      ]} />
      {different.length > 1 && (
        <label className="ft-lib-field">
          <span>Para todas las distintas</span>
          <select className="ft-select" value={allNew ? "nueva" : "mia"} onChange={(e) => different.forEach((entry) => onChoose(plan.entries.indexOf(entry), e.target.value))}>
            <option value="mia">Conservar las mías</option>
            <option value="nueva">Usar las nuevas</option>
          </select>
        </label>
      )}
      {removed.length > 0 && (
        <div className="n">
          <b style={{ color: "var(--text)" }}>Se retiran al confirmar.</b>
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{removed.map((target) => <li key={target.id}>{target.name} (la reemplaza «{target.by}» y las demás de su grupo)</li>)}</ul>
        </div>
      )}
      <div className="ft-dc-list" style={{ maxHeight: 380, overflow: "auto" }}>
        {plan.entries.map((entry, index) => (
          <div key={index} className="ft-dc-row" style={{ cursor: "default" }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="nm" style={{ display: "block" }}>{entry.incoming.name}</span>
              <span className="mt" style={{ display: "block" }}>{[INTAKE_LABEL[entry.status], entry.incoming.group || entry.incoming.tab, hasYield(entry.incoming) ? `rinde ${num(entry.incoming.servings)}` : "falta el rinde"].filter(Boolean).join(" · ")}</span>
            </span>
            {entry.status === "distinta" && (
              <select className="ft-select" style={{ maxWidth: 170 }} aria-label={`Qué hacer con ${entry.incoming.name}`} value={entry.choice} onChange={(e) => onChoose(index, e.target.value)}>
                <option value="mia">Conservar la mía</option>
                <option value="nueva">Usar la nueva</option>
              </select>
            )}
          </div>
        ))}
      </div>
      <div className="ft-dc-acts">
        <button className="ft-dc-btn" disabled={counts.nueva + counts.retiradas + different.filter((entry) => entry.choice === "nueva").length === 0} onClick={onConfirm}>Confirmar</button>
        <button className="ft-dc-btn ghost" onClick={onClose}>Cancelar</button>
      </div>
    </div>
  );
}

function RoutineDetail({ routine, onSave, onDelete, onClose }) {
  const [name, setName] = useState(routine?.name || "");
  const [items, setItems] = useState(routine ? routine.exercises.map((e) => ({ ...e })) : []);
  const [exName, setExName] = useState("");
  const [primary, setPrimary] = useState(MUSCLES[0]);
  const [sets, setSets] = useState("3");
  const [reps, setReps] = useState("8");
  useEffect(() => {
    setName(routine?.name || "");
    setItems(routine ? routine.exercises.map((e) => ({ ...e })) : []);
  }, [routine?.id]); // eslint-disable-line

  const minimal = routine?.minimal?.exercises || null;
  const addItem = () => {
    if (!exName.trim()) return;
    setItems((current) => [...current, { id: uid(), name: exName.trim(), primary, targetSets: Number(sets) || 3, targetReps: reps }]);
    setExName("");
  };

  return (
    <div className="ft-dc-card" style={{ marginTop: 0 }}>
      <div className="h">
        <span>{routine ? routine.name : "Nueva rutina"}</span>
        <span>{routine ? [routinePlace(routine), routine.estimatedMin ? `~${routine.estimatedMin} min` : null].filter(Boolean).join(" · ") : `${items.length} ejercicios`}</span>
      </div>

      <label className="ft-lib-field">
        <span>Nombre</span>
        <input className="ft-input" placeholder="Ej. Día A · Empuje" value={name} onChange={(e) => setName(e.target.value)} />
      </label>

      {routine?.hasWarmup && (
        <div className="n">
          <b style={{ color: "var(--text)" }}>Bloque 0 · Calentamiento ({WARMUP.durationMin} min, obligatorio).</b> {WARMUP.exercises.map((w) => w.name).join(" · ")}
        </div>
      )}

      <div className="ft-dc-list" style={{ marginTop: 2 }}>
        {items.length === 0
          ? <div className="ft-dc-empty">Sin ejercicios todavía.</div>
          : items.map((exercise, index) => (
            <div key={exercise.id || index} className="ft-dc-row" style={{ cursor: "default" }}>
              <span className="kind">{String(index + 1).padStart(2, "0")}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="nm" style={{ display: "block" }}>
                  {exercise.name}
                  {exercise.isOptional && <span className="ft-dc-tag late" style={{ marginLeft: 8 }}>OPCIONAL</span>}
                </span>
                <span className="mt" style={{ display: "block" }}>
                  {[exercise.primary, `${exercise.targetSets || 3}×${exercise.targetReps || "8"}`, exercise.targetRpe ? `RPE ${exercise.targetRpe}` : null].filter(Boolean).join(" · ")}
                </span>
              </span>
              <button className="ft-dc-chip" onClick={() => setItems((current) => current.filter((x) => x.id !== exercise.id))}>QUITAR</button>
            </div>
          ))}
      </div>

      {minimal && (
        <div className="n">
          <b style={{ color: "var(--text)" }}>Versión mínima ({routine.minimal.estimatedMin} min).</b> {minimal.map((e) => e.name).join(" · ")}
        </div>
      )}

      <div className="ft-lib-add">
        <select className="ft-select" value="" onChange={(e) => {
          if (e.target.value === "") return;
          const preset = EXERCISE_PRESETS[Number(e.target.value)];
          setExName(preset.name); setPrimary(preset.primary);
        }}>
          <option value="">Desde la lista…</option>
          {EXERCISE_PRESETS.map((preset, index) => <option key={preset.name} value={index}>{preset.name}</option>)}
        </select>
        <input className="ft-input" placeholder="O escríbelo" value={exName} onChange={(e) => setExName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addItem()} />
        <button className="ft-dc-btn ghost" disabled={!exName.trim()} onClick={addItem}>Añadir</button>
      </div>
      <div className="ft-lib-nums">
        <label className="ft-lib-field"><span>Músculo</span>
          <select className="ft-select" value={primary} onChange={(e) => setPrimary(e.target.value)}>{MUSCLES.map((m) => <option key={m}>{m}</option>)}</select>
        </label>
        <label className="ft-lib-field"><span>Series</span><input className="ft-input ft-mono" type="number" inputMode="numeric" value={sets} onChange={(e) => setSets(e.target.value)} /></label>
        <label className="ft-lib-field"><span>Reps</span><input className="ft-input ft-mono" value={reps} onChange={(e) => setReps(e.target.value)} /></label>
      </div>

      <div className="ft-dc-acts">
        <button className="ft-dc-btn" disabled={!name.trim() || items.length === 0} onClick={() => onSave({ name: name.trim(), exercises: items })}>
          {routine ? "Guardar cambios" : "Guardar rutina"}
        </button>
        {routine && <button className="ft-dc-btn ghost" onClick={() => onDelete(routine.id)}>Eliminar</button>}
        <button className="ft-dc-btn ghost" onClick={onClose}>Cerrar</button>
      </div>
    </div>
  );
}

/* ---------------------------- pantalla ---------------------------- */

export default function LibraryScreen({ foods, setFoods, recipes, setRecipes, routines = [], setRoutines = () => {}, initialView = "mis" }) {
  const [tab, setTab] = useState(initialView === "rutinas" ? "rutinas" : "mis");
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("Todas");
  const [place, setPlace] = useState("todos");
  const [muscle, setMuscle] = useState("todos");
  const [recipeFilter, setRecipeFilter] = useState({ tab: "todas", group: "todos", plan: "todos", mine: false });
  const fileInput = useRef(null);
  // `null` = nada abierto, `"nuevo"` = ficha en blanco, un id = ficha existente.
  const [open, setOpen] = useState(null);
  const switchTab = (next) => { setTab(next); setOpen(null); setQuery(""); };

  const existing = useMemo(() => new Set(foods.map((food) => food.name.toLowerCase())), [foods]);
  const matches = (text) => text.toLowerCase().includes(query.trim().toLowerCase());

  const placeOf = useMemo(() => new Map(routines.map((r) => [r.id, routinePlace(r)])), [routines]);
  const placeTabs = useMemo(() => ["todos", ...PLACES.filter((p) => [...placeOf.values()].includes(p))], [placeOf]);
  const muscleTabs = useMemo(
    () => ["todos", ...[...new Set(routines.flatMap((r) => (r.exercises || []).map((e) => e.primary).filter(Boolean)))].sort()],
    [routines],
  );

  const myFoods = foods.filter((food) => matches(food.name));
  const catalogItems = CATALOG.filter((item) => (cat === "Todas" || item.cat === cat) && matches(item.name));
  const shownRecipes = filterRecipes(recipes, { ...recipeFilter, query });
  const recipeTabs = useMemo(() => tabCounts(recipes), [recipes]);
  const classified = recipes.some((recipe) => recipe.tab || recipe.plan || recipe.mine);
  const shownRoutines = routines
    .filter((r) => matches(r.name))
    .filter((r) => muscle === "todos" || (r.exercises || []).some((e) => e.primary === muscle))
    .filter((r) => place === "todos" || placeOf.get(r.id) === place);

  const saveFood = (draft) => {
    const data = foodData(draft);
    setFoods((current) => saveFoodRecord(current, draft, data, uid));
    toast(`${data.name} guardado`);
    setOpen(null);
  };
  const addFromCatalog = (item) => {
    if (existing.has(item.name.toLowerCase())) return;
    setFoods((current) => appendCatalogFood(current, item, uid));
  };
  // Una receta nueva se guarda y se cierra; una que ya tenias se queda abierta
  // para seguir editandola por partes (012 FR-014).
  const saveRecipe = (data) => {
    setRecipes((current) => saveRecipeRecord(current, open, data, uid));
    toast(data.name ? `Receta «${data.name}» guardada` : `Receta guardada con ${num(data.servings)} porciones`);
    if (open === "nuevo") setOpen(null);
  };
  // 012 FR-008 a FR-012: pegar o subir recetas lleva a una revision; solo al
  // confirmar cambia algo, y un archivo o texto malo no cambia nada.
  const [intake, setIntake] = useState(null);
  const reviewIntake = (incoming) => { setIntake(planRecipeIntake(recipes, incoming)); setOpen("revisar"); };
  const importRecipeBook = async (file) => {
    if (!file) return;
    try {
      reviewIntake(validateRecipeBook(JSON.parse(await file.text())));
    } catch (error) {
      toast(`No se pudo leer el archivo, no cambió nada: ${error instanceof SyntaxError ? "no es JSON" : error.message}`);
    }
  };
  const chooseIntake = (index, choice) => setIntake((current) => ({ ...current, entries: current.entries.map((entry, at) => (at === index ? { ...entry, choice } : entry)) }));
  const confirmIntake = () => {
    const result = applyRecipeIntake(recipes, intake, uid);
    setRecipes(result.recipes);
    toast(`Recetas: ${plural(result.added, "nueva", "nuevas")}, ${plural(result.updated, "reemplazada", "reemplazadas")}, ${plural(result.removed, "retirada", "retiradas")}, ${plural(result.skipped, "sin cambios", "sin cambios")}`);
    setIntake(null); setOpen(null);
  };
  const pickRecipeTab = (next) => setRecipeFilter((current) => ({ ...current, tab: next, group: "todos" }));
  const saveRoutine = (data) => {
    setRoutines((current) => saveTrainingRoutine(current, open, data, uid));
    toast(`Rutina «${data.name}» guardada`);
    setOpen(null);
  };
  const loadTemplates = () => setRoutines((current) => appendRoutineTemplates(current, ROUTINE_TEMPLATES, templateToAppRoutine, uid));

  const counts = { mis: foods.length, catalogo: CATALOG.length, recetas: recipes.length, rutinas: routines.length };
  const detail = (() => {
    if (!open) return null;
    const isNew = open === "nuevo";
    if (tab === "mis") return <FoodDetail food={isNew ? null : foods.find((f) => f.id === open)} onSave={saveFood} onDelete={(id) => { setFoods((c) => removeRecordById(c, id)); setOpen(null); }} onClose={() => setOpen(null)} />;
    if (tab === "recetas" && open === "pegar") return <PastePanel foods={foods} onReview={reviewIntake} onClose={() => setOpen(null)} />;
    if (tab === "recetas" && open === "revisar") return intake ? <ReviewPanel plan={intake} onChoose={chooseIntake} onConfirm={confirmIntake} onClose={() => { setIntake(null); setOpen(null); }} /> : null;
    if (tab === "recetas") return <RecipeDetail recipe={isNew ? null : recipes.find((r) => r.id === open) || null} foods={foods} onSave={saveRecipe} onDelete={(id) => { setRecipes((c) => removeRecordById(c, id)); setOpen(null); }} onClose={() => setOpen(null)} />;
    if (tab === "rutinas") return <RoutineDetail routine={isNew ? null : routines.find((r) => r.id === open)} onSave={saveRoutine} onDelete={(id) => { setRoutines((c) => c.filter((r) => r.id !== id)); setOpen(null); }} onClose={() => setOpen(null)} />;
    return null;
  })();

  return (
    <div className="ft-dc">
      <div className="ft-dc-head">
        <div>
          <h1>Bibliotecas</h1>
          <span className="sub">{plural(foods.length, "alimento", "alimentos")} · {plural(recipes.length, "receta", "recetas")} · {plural(routines.length, "rutina", "rutinas")}</span>
        </div>
        {tab !== "catalogo" && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
            <button className="ft-dc-btn" onClick={() => setOpen("nuevo")}>{NEW_LABEL[tab]}</button>
            {/* 012 FR-008: añadir recetas desde arriba: escribir, pegar o subir. */}
            {tab === "recetas" && <button className="ft-dc-btn ghost" onClick={() => setOpen("pegar")}>Pegar recetas</button>}
            {tab === "recetas" && <button className="ft-dc-btn ghost" onClick={() => fileInput.current?.click()}>Desde un archivo</button>}
            {tab === "recetas" && <input ref={fileInput} type="file" accept="application/json,.json" hidden aria-label="Archivo de recetario"
              onChange={(e) => { importRecipeBook(e.target.files?.[0]); e.target.value = ""; }} />}
          </div>
        )}
      </div>

      <div className="ft-dc-chips">
        {TABS.map(([key, label]) => (
          <button key={key} className={tab === key ? "on" : ""} onClick={() => switchTab(key)}>{label} {counts[key]}</button>
        ))}
      </div>

      <div className={detail ? "ft-lib open" : "ft-lib"}>
        <div className="ft-lib-list">
          <div style={{ display: "flex", alignItems: "center", gap: 9, padding: "10px 13px", borderRadius: 10, background: "color-mix(in srgb,var(--text) 5%,transparent)" }}>
            <input className="ft-dc-search" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === "rutinas" ? "Buscar rutina" : tab === "recetas" ? "Buscar receta o ingrediente" : "Buscar alimento"} aria-label="Buscar en la biblioteca" />
            {query && <button className="ft-dc-chip" onClick={() => setQuery("")}>LIMPIAR</button>}
          </div>

          {tab === "catalogo" && (
            <div className="ft-dc-chips">
              {["Todas", ...CATALOG_CATS].map((option) => (
                <button key={option} className={cat === option ? "on" : ""} onClick={() => setCat(option)}>{option.toUpperCase()}</button>
              ))}
            </div>
          )}

          {tab === "recetas" && classified && (
            <>
              <div className="ft-dc-chips">
                <button className={recipeFilter.tab === "todas" ? "on" : ""} onClick={() => pickRecipeTab("todas")}>TODAS {recipes.length}</button>
                {TAB_NAMES.filter((name) => recipeTabs.has(name)).map((name) => (
                  <button key={name} className={recipeFilter.tab === name ? "on" : ""} onClick={() => pickRecipeTab(name)}>{name.toUpperCase()} {recipeTabs.get(name)}</button>
                ))}
                {recipeTabs.has("sin") && <button className={recipeFilter.tab === "sin" ? "on" : ""} onClick={() => pickRecipeTab("sin")}>SIN PESTAÑA {recipeTabs.get("sin")}</button>}
              </div>
              {groupsOf(recipeFilter.tab).length > 0 && (
                <div className="ft-dc-chips">
                  {["todos", ...groupsOf(recipeFilter.tab).filter((g) => recipes.some((r) => r.tab === recipeFilter.tab && r.group === g))].map((option) => (
                    <button key={option} className={recipeFilter.group === option ? "on" : ""} onClick={() => setRecipeFilter({ ...recipeFilter, group: option })}>{option.toUpperCase()}</button>
                  ))}
                </div>
              )}
              <div className="ft-dc-chips">
                {PLAN_LABELS.map((label) => (
                  <button key={label} className={recipeFilter.plan === label ? "on" : ""} aria-pressed={recipeFilter.plan === label}
                    onClick={() => setRecipeFilter({ ...recipeFilter, plan: recipeFilter.plan === label ? "todos" : label })}>{label.toUpperCase()}</button>
                ))}
                <button className={recipeFilter.mine ? "on" : ""} aria-pressed={recipeFilter.mine} onClick={() => setRecipeFilter({ ...recipeFilter, mine: !recipeFilter.mine })}>PROPIAS</button>
              </div>
            </>
          )}

          {tab === "rutinas" && (
            <>
              {placeTabs.length > 1 && (
                <div className="ft-dc-chips">
                  {placeTabs.map((option) => (
                    <button key={option} className={place === option ? "on" : ""} onClick={() => setPlace(option)}>{option.toUpperCase()}</button>
                  ))}
                </div>
              )}
              {muscleTabs.length > 1 && (
                <div className="ft-dc-chips">
                  {muscleTabs.map((option) => (
                    <button key={option} className={muscle === option ? "on" : ""} onClick={() => setMuscle(option)}>{option.toUpperCase()}</button>
                  ))}
                </div>
              )}
            </>
          )}

          <div className="ft-dc-list" style={{ marginTop: 12 }}>
            {tab === "mis" && (myFoods.length === 0
              ? <div className="ft-dc-empty">{foods.length === 0 ? "Aún no has guardado alimentos. El catálogo trae 100+ listos para copiar." : "Nada coincide con la búsqueda."}</div>
              : myFoods.map((food) => <Item key={food.id} title={food.name} meta={`${macroLine(food)} /100${food.unit || "g"}`} selected={open === food.id} onClick={() => setOpen(food.id)} />))}

            {tab === "catalogo" && (catalogItems.length === 0
              ? <div className="ft-dc-empty">Sin resultados.</div>
              : catalogItems.slice(0, 80).map((item) => {
                const added = existing.has(item.name.toLowerCase());
                return (
                  <div key={item.name} className="ft-dc-row" style={{ cursor: "default" }}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="nm" style={{ display: "block" }}>{item.name}</span>
                      <span className="mt" style={{ display: "block" }}>{item.cat} · {macroLine(item)} /100{item.unit}</span>
                    </span>
                    <button className="ft-dc-chip" disabled={added} onClick={() => addFromCatalog(item)} style={added ? { opacity: .45 } : undefined}>
                      {added ? "AÑADIDO" : "AÑADIR"}
                    </button>
                  </div>
                );
              }))}

            {tab === "recetas" && (shownRecipes.length === 0
              ? <div className="ft-dc-empty">{recipes.length === 0 ? "Sin recetas. Junta varios alimentos en un plato y se registra de un toque." : "Nada coincide con la búsqueda o los filtros."}</div>
              : shownRecipes.map((recipe) => {
                const macros = recipeMacros(recipe);
                // 012 FR-006: sin rinde no hay kcal por porción, solo el total.
                const mark = `${macros.status === "parcial" ? " (parcial)" : ""}${macros.estimated ? " · estimado" : ""}`;
                const kcal = macros.status === "sin_macros" ? MACRO_STATUS_LABEL.sin_macros
                  : macros.perServing ? `${Math.round(macros.perServing.kcal)} kcal/porción${mark}` : `${Math.round(macros.total.kcal).toLocaleString("es-ES")} kcal en total${mark}`;
                return <Item key={recipe.id} title={recipe.name}
                  meta={[hasYield(recipe) ? plural(recipe.servings, "porción", "porciones") : "falta el rinde", kcal, recipe.group || recipe.tab, recipe.plan].filter(Boolean).join(" · ")}
                  selected={open === recipe.id} onClick={() => setOpen(recipe.id)} />;
              }))}

            {tab === "rutinas" && (shownRoutines.length === 0
              ? <div className="ft-dc-empty">{routines.length === 0 ? "Sin rutinas guardadas." : "Nada coincide con los filtros."}</div>
              : shownRoutines.map((routine) => (
                <Item key={routine.id} title={routine.name}
                  meta={[plural((routine.exercises || []).length, "ejercicio", "ejercicios"), placeOf.get(routine.id), routine.estimatedMin ? `~${routine.estimatedMin} min` : null].filter(Boolean).join(" · ")}
                  selected={open === routine.id} onClick={() => setOpen(routine.id)} />
              )))}
          </div>

          {tab === "rutinas" && (
            <button className="ft-dc-quiet" onClick={loadTemplates} style={{ cursor: "pointer" }}>
              <span style={{ flex: 1 }}>Cargar las plantillas de Fase 1 (empuje, tracción, pierna, sesión amable) con calentamiento y versión mínima.</span>
              <span style={{ fontFamily: "'IBM Plex Mono'", fontSize: 13 }}>›</span>
            </button>
          )}
        </div>

        {detail && <div className="ft-lib-detail">{detail}</div>}
      </div>
    </div>
  );
}
