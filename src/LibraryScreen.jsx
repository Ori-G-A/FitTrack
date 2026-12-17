import { saveTrainingRoutine, appendRoutineTemplates } from "./training-routines.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { CATALOG, CATALOG_CATS } from "./nutrition-config.js";
import { EXERCISE_PRESETS, MUSCLES } from "./training-config.js";
import { scaleFood } from "./nutrition-numbers.js";
import { uid } from "./id-utils.js";
import { recipeTotals } from "./nutrition-model.js";
import { estimateIngredients } from "./recipe-estimate.js";
import { TAB_NAMES, PLAN_LABELS, MACRO_STATUS_LABEL, groupsOf, recipeMacros, rescaleRecipe, setItemAmount, filterRecipes, tabCounts, validateRecipeBook, mergeRecipeBook } from "./recipe-book.js";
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

// Texto de varias lineas <-> lista: una linea por ingrediente o por paso.
const linesOf = (value) => String(value || "").split("\n").map((line) => line.trim()).filter(Boolean);
// Los subtitulos de ingredientes ("Masa:") se escriben como una linea que
// termina en dos puntos.
const ingredientLines = (recipe) => {
  let section = "";
  return (recipe?.ingredients || []).flatMap((ingredient) => {
    const header = (ingredient.section || "") !== section ? [`${ingredient.section}:`] : [];
    section = ingredient.section || "";
    return [...header, ingredient.text];
  }).filter((line) => line !== ":").join("\n");
};
// Un ingrediente de texto que ya existia conserva su cantidad y su enlace a los
// macros mientras no se reescriba.
const keepIngredients = (previous, text) => {
  let section = "";
  return linesOf(text).flatMap((line, index) => {
    if (line.endsWith(":")) { section = line.slice(0, -1).trim(); return []; }
    const kept = previous.find((ingredient) => ingredient.text === line) || { id: `t${index}-${line.length}`, text: line };
    const { section: _old, ...rest } = kept;
    return [section ? { ...rest, section } : rest];
  });
};

const macroRow = (macros) => `${Math.round(macros.kcal)} kcal · P ${num(macros.protein)} · C ${num(macros.carbs)} · G ${num(macros.fat)}`;

function MacroNote({ macros }) {
  if (macros.status === "sin_macros") return <div className="n">Sin macros aún: añade sus ingredientes con cantidad en «Editar» para poder registrarla en Nutrición.</div>;
  return (
    <div className="n">
      {macros.status === "parcial" && <>Macros parciales: {plural(macros.missing, "ingrediente no tiene", "ingredientes no tienen")} cantidad o alimento reconocido. </>}
      {macros.estimated && <>Algunos macros son estimados con el catálogo; puedes ajustar cada cantidad en «Editar».</>}
    </div>
  );
}

function RecipeView({ recipe, onRescale, onEdit, onDelete, onClose }) {
  const base = Number(recipe.servings) > 0 ? Number(recipe.servings) : 1;
  const [shown, setShown] = useState(base);
  useEffect(() => setShown(base), [recipe.id, base]);
  const scaled = shown === base ? recipe : rescaleRecipe(recipe, shown);
  const macros = recipeMacros(scaled);
  const step = shown <= 1 ? 0.5 : 1;
  const sections = [];
  (scaled.ingredients || []).forEach((ingredient) => {
    const last = sections[sections.length - 1];
    if (last && last.section === (ingredient.section || "")) last.items.push(ingredient);
    else sections.push({ section: ingredient.section || "", items: [ingredient] });
  });
  const tags = [recipe.tab, recipe.group, recipe.plan, recipe.mine ? "Receta propia" : null].filter(Boolean);

  return (
    <div className="ft-dc-card" style={{ marginTop: 0 }}>
      <div className="h">
        <span>{recipe.name}</span>
        <span>{MACRO_STATUS_LABEL[macros.status]}</span>
      </div>
      {tags.length > 0 && <div className="ft-dc-chips" style={{ marginTop: 0 }}>{tags.map((tag) => <span key={tag} className="ft-dc-tag">{tag.toUpperCase()}</span>)}</div>}

      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ fontFamily: "'IBM Plex Mono'", fontSize: 10.5, color: "var(--muted)", flex: 1 }}>PORCIONES</span>
        <button className="ft-dc-step sm" aria-label="Menos porciones" disabled={shown <= 0.5} onClick={() => setShown((value) => Math.max(0.5, value - step))}>−</button>
        <span className="ft-mono" style={{ minWidth: 34, textAlign: "center", fontWeight: 600 }}>{num(shown)}</span>
        <button className="ft-dc-step sm" aria-label="Más porciones" onClick={() => setShown((value) => value + (value < 1 ? 0.5 : 1))}>+</button>
      </div>

      {macros.status !== "sin_macros" && (
        <Rows rows={[
          { k: "TOTAL", v: macroRow(macros.total) },
          { k: "POR PORCIÓN", v: macroRow(macros.perServing) },
        ]} />
      )}
      {(macros.status !== "completo" || macros.estimated) && <MacroNote macros={macros} />}

      {sections.length > 0 && (
        <div>
          <div className="h" style={{ marginTop: 6 }}><span>Ingredientes</span></div>
          {sections.map((block, index) => (
            <div key={index}>
              {block.section && <div className="mt" style={{ fontWeight: 600, marginTop: 6 }}>{block.section}</div>}
              <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                {block.items.map((ingredient) => <li key={ingredient.id}>{ingredient.text}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}
      {sections.length === 0 && (scaled.items || []).length > 0 && (
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {scaled.items.map((item) => <li key={item.id}>{item.name}: {num(item.grams)} {item.unit || "g"}</li>)}
        </ul>
      )}

      {(recipe.steps || []).length > 0 && (
        <div>
          <div className="h" style={{ marginTop: 6 }}><span>Preparación</span></div>
          <ol style={{ margin: "4px 0 0", paddingLeft: 20 }}>
            {recipe.steps.map((text, index) => <li key={index} style={{ marginBottom: 4 }}>{text}</li>)}
          </ol>
        </div>
      )}
      {recipe.cook && <div className="n"><b style={{ color: "var(--text)" }}>Horno o cocción.</b> {recipe.cook}</div>}
      {recipe.source && <div className="n"><b style={{ color: "var(--text)" }}>Fuente.</b> {recipe.source}</div>}
      {recipe.pending && <div className="n"><b style={{ color: "var(--text)" }}>Pendiente.</b> {recipe.pending}</div>}

      <div className="ft-dc-acts">
        {shown !== base && <button className="ft-dc-btn" onClick={() => onRescale(shown)}>Guardar con {num(shown)} porciones</button>}
        <button className={shown !== base ? "ft-dc-btn ghost" : "ft-dc-btn"} onClick={onEdit}>Editar</button>
        <button className="ft-dc-btn ghost" onClick={() => onDelete(recipe.id)}>Eliminar</button>
        <button className="ft-dc-btn ghost" onClick={onClose}>Cerrar</button>
      </div>
    </div>
  );
}

function RecipeDetail({ recipe, foods, onSave, onDelete, onClose }) {
  const [name, setName] = useState(recipe?.name || "");
  const [servings, setServings] = useState(String(recipe?.servings || 1));
  const [items, setItems] = useState(recipe ? recipe.items.map((item) => ({ ...item })) : []);
  const [pickId, setPickId] = useState("");
  const [grams, setGrams] = useState("");
  const [meta, setMeta] = useState({ tab: recipe?.tab || "", group: recipe?.group || "", plan: recipe?.plan || "", mine: recipe?.mine === true });
  const [ingredientText, setIngredientText] = useState(ingredientLines(recipe));
  const [stepsText, setStepsText] = useState((recipe?.steps || []).join("\n"));
  const [cook, setCook] = useState(recipe?.cook || "");
  const [linked, setLinked] = useState(recipe?.ingredients || []);
  // Una receta con texto (ingredientes o pasos) abre para leer; el resto, para editar.
  const hasText = (recipe?.ingredients || []).length > 0 || (recipe?.steps || []).length > 0;
  const [editing, setEditing] = useState(!hasText);
  useEffect(() => {
    setName(recipe?.name || "");
    setServings(String(recipe?.servings || 1));
    setItems(recipe ? recipe.items.map((item) => ({ ...item })) : []);
    setMeta({ tab: recipe?.tab || "", group: recipe?.group || "", plan: recipe?.plan || "", mine: recipe?.mine === true });
    setIngredientText(ingredientLines(recipe));
    setStepsText((recipe?.steps || []).join("\n"));
    setCook(recipe?.cook || "");
    setLinked(recipe?.ingredients || []);
    setEditing(!hasText);
  }, [recipe?.id]); // eslint-disable-line

  const picked = foods.find((food) => food.id === pickId) || null;
  const addItem = () => {
    if (!picked || !grams) return;
    const scaled = scaleFood(picked, grams);
    setItems((current) => appendRecipeIngredient(current, picked, grams, scaled, uid));
    setPickId(""); setGrams("");
  };
  const total = recipeTotals({ items });
  const perServing = Math.round(total.kcal / (Number(servings) || 1));
  const ingredients = keepIngredients(linked, ingredientText)
    .map((ingredient) => (ingredient.itemId && !items.some((item) => item.id === ingredient.itemId) ? { ...ingredient, itemId: undefined } : ingredient));
  const steps = linesOf(stepsText);
  // Estimar solo reemplaza macros que ya eran estimados: los ingredientes que
  // armaste con tus alimentos no se tocan.
  const canEstimate = linesOf(ingredientText).length > 0 && items.every((item) => item.estimated);
  const estimate = () => {
    const result = estimateIngredients(linesOf(ingredientText));
    setItems(result.items);
    setLinked(result.ingredients);
    toast(`Macros estimados para ${plural(result.items.length, "ingrediente", "ingredientes")} de ${linesOf(ingredientText).length}`);
  };
  const canSave = name.trim().length > 0 && (items.length > 0 || ingredients.length > 0);

  // Solo se guardan los campos nuevos que tienen algo, o que la receta ya
  // tenia: asi una receta hecha solo con alimentos queda como antes.
  const save = () => {
    const data = { name: name.trim(), servings: Number(servings) || 1, items };
    const optional = { tab: meta.tab || undefined, group: meta.tab && meta.group ? meta.group : undefined, plan: meta.plan || undefined, mine: meta.mine || undefined, ingredients: ingredients.length ? ingredients : undefined, steps: steps.length ? steps : undefined, cook: cook.trim() || undefined };
    Object.entries(optional).forEach(([key, value]) => { if (value !== undefined || (recipe && key in recipe)) data[key] = value; });
    onSave(data);
  };

  if (recipe && !editing) {
    return <RecipeView recipe={recipe} onEdit={() => setEditing(true)} onDelete={onDelete} onClose={onClose}
      onRescale={(next) => { const scaled = rescaleRecipe(recipe, next); onSave({ servings: scaled.servings, items: scaled.items, ...(scaled.ingredients ? { ingredients: scaled.ingredients } : {}) }); }} />;
  }

  return (
    <div className="ft-dc-card" style={{ marginTop: 0 }}>
      <div className="h">
        <span>{recipe ? "Editar receta" : "Nueva receta"}</span>
        <span>{items.length} ingrediente{items.length === 1 ? "" : "s"}</span>
      </div>
      <label className="ft-lib-field">
        <span>Nombre</span>
        <input className="ft-input" placeholder="Ej. Bowl de yogur griego" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="ft-lib-field">
        <span>Porciones</span>
        <input className="ft-input ft-mono" type="number" inputMode="numeric" value={servings} onChange={(e) => setServings(e.target.value)} />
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

      <div className="h" style={{ marginTop: 6 }}><span>Ingredientes con macros</span><span>por cantidad</span></div>
      {foods.length === 0 ? (
        <div className="ft-dc-empty" style={{ padding: "8px 0" }}>Primero añade alimentos a tu biblioteca: una receta se arma con ellos.</div>
      ) : (
        <div className="ft-lib-add">
          <select className="ft-select" value={pickId} onChange={(e) => setPickId(e.target.value)}>
            <option value="">Ingrediente…</option>
            {foods.map((food) => <option key={food.id} value={food.id}>{food.name}</option>)}
          </select>
          <input className="ft-input ft-mono" type="number" inputMode="decimal" placeholder={picked ? picked.unit || "g" : "g"} value={grams}
            onChange={(e) => setGrams(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addItem()} />
          <button className="ft-dc-btn ghost" disabled={!picked || !grams} onClick={addItem}>Añadir</button>
        </div>
      )}

      {items.length > 0 && (
        <>
          <div className="ft-dc-list" style={{ marginTop: 2 }}>
            {items.map((item) => (
              <div key={item.id} className="ft-dc-row" style={{ cursor: "default" }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="nm" style={{ display: "block" }}>{item.name}{item.estimated ? " · estimado" : ""}</span>
                  <span className="mt" style={{ display: "block" }}>{Math.round(item.kcal)} kcal · P {num(item.protein)}</span>
                </span>
                <input key={`${item.id}-${item.grams}`} className="ft-input ft-mono" style={{ width: 76 }} type="text" inputMode="decimal"
                  aria-label={`Cantidad de ${item.name} en ${item.unit || "g"}`} defaultValue={num(item.grams)}
                  onBlur={(e) => { const value = Number(e.target.value.replace(",", ".")); if (Number.isFinite(value) && value >= 0 && value !== item.grams) setItems((current) => current.map((x) => (x.id === item.id ? setItemAmount(x, value) : x))); }}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
                <span className="mt">{item.unit || "g"}</span>
                <button className="ft-dc-chip" onClick={() => setItems((current) => current.filter((x) => x.id !== item.id))}>QUITAR</button>
              </div>
            ))}
          </div>
          <Rows rows={[
            { k: "TOTAL", v: `${Math.round(total.kcal)} kcal · P ${num(total.protein)} · C ${num(total.carbs)} · G ${num(total.fat)}` },
            { k: "POR PORCIÓN", v: `${perServing} kcal · P ${num(total.protein / (Number(servings) || 1))} · C ${num(total.carbs / (Number(servings) || 1))} · G ${num(total.fat / (Number(servings) || 1))}` },
          ]} />
        </>
      )}

      <label className="ft-lib-field">
        <span>Ingredientes como los escribes (uno por línea)</span>
        <textarea className="ft-input" rows={5} placeholder={"250 g de harina de trigo\n2 huevos\nSal al gusto"} value={ingredientText} onChange={(e) => setIngredientText(e.target.value)} />
      </label>
      {canEstimate && (
        <button className="ft-dc-quiet" onClick={estimate} style={{ cursor: "pointer", marginTop: 0 }}>
          <span style={{ flex: 1 }}>Estimar macros desde este texto con el catálogo (puedes ajustar cada cantidad después).</span>
          <span style={{ fontFamily: "'IBM Plex Mono'", fontSize: 13 }}>›</span>
        </button>
      )}
      <label className="ft-lib-field">
        <span>Preparación (un paso por línea)</span>
        <textarea className="ft-input" rows={5} value={stepsText} onChange={(e) => setStepsText(e.target.value)} />
      </label>
      <label className="ft-lib-field">
        <span>Horno o cocción</span>
        <input className="ft-input" placeholder="Ej. 180 °C, 35 min" value={cook} onChange={(e) => setCook(e.target.value)} />
      </label>

      <div className="ft-dc-acts">
        <button className="ft-dc-btn" disabled={!canSave} onClick={save}>
          {recipe ? "Guardar cambios" : "Guardar receta"}
        </button>
        {recipe && hasText && <button className="ft-dc-btn ghost" onClick={() => setEditing(false)}>Ver receta</button>}
        {recipe && <button className="ft-dc-btn ghost" onClick={() => onDelete(recipe.id)}>Eliminar</button>}
        <button className="ft-dc-btn ghost" onClick={onClose}>Cerrar</button>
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
  const saveRecipe = (data, keepOpen = false) => {
    setRecipes((current) => saveRecipeRecord(current, open, data, uid));
    toast(data.name ? `Receta «${data.name}» guardada` : `Receta guardada con ${num(data.servings)} porciones`);
    if (!keepOpen) setOpen(null);
  };
  // Suma un recetario (archivo .json) a tus recetas: no borra ni reemplaza
  // nada, y una receta que ya tienes con el mismo nombre solo se completa.
  const importRecipeBook = async (file) => {
    if (!file) return;
    try {
      const incoming = validateRecipeBook(JSON.parse(await file.text()));
      const result = mergeRecipeBook(recipes, incoming, uid);
      setRecipes((current) => mergeRecipeBook(current, incoming, uid).recipes);
      toast(`Recetario añadido: ${plural(result.added, "receta nueva", "recetas nuevas")}, ${plural(result.completed, "completada", "completadas")}, ${plural(result.skipped, "repetida", "repetidas")}`);
    } catch (error) {
      toast(`No se pudo añadir el recetario: ${error instanceof SyntaxError ? "el archivo no es JSON" : error.message}`);
    }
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
    if (tab === "recetas") return <RecipeDetail recipe={isNew ? null : recipes.find((r) => r.id === open)} foods={foods} onSave={(data) => saveRecipe(data, !data.name)} onDelete={(id) => { setRecipes((c) => removeRecordById(c, id)); setOpen(null); }} onClose={() => setOpen(null)} />;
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
          <button className="ft-dc-btn" onClick={() => setOpen("nuevo")}>{NEW_LABEL[tab]}</button>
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
                const kcal = macros.status === "sin_macros" ? MACRO_STATUS_LABEL.sin_macros
                  : `${Math.round(macros.perServing.kcal)} kcal/porción${macros.status === "parcial" ? " (parcial)" : ""}${macros.estimated ? " · estimado" : ""}`;
                return <Item key={recipe.id} title={recipe.name}
                  meta={[plural(recipe.servings, "porción", "porciones"), kcal, recipe.group || recipe.tab, recipe.plan].filter(Boolean).join(" · ")}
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

          {tab === "recetas" && (
            <>
              <button className="ft-dc-quiet" onClick={() => fileInput.current?.click()} style={{ cursor: "pointer" }}>
                <span style={{ flex: 1 }}>Añadir recetas desde un archivo (.json). No borra ni cambia las que ya tienes; las repetidas se completan.</span>
                <span style={{ fontFamily: "'IBM Plex Mono'", fontSize: 13 }}>›</span>
              </button>
              <input ref={fileInput} type="file" accept="application/json,.json" hidden aria-label="Archivo de recetario"
                onChange={(e) => { importRecipeBook(e.target.files?.[0]); e.target.value = ""; }} />
            </>
          )}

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
