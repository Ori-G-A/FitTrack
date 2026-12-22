import { useEffect } from "react";
import { loadAppDataKey, upsertAppDataKey } from "./data-operations.js";
import { createSaveCoordinator } from "./save-coordinator.js";
import { supabase } from "./supabase.js";

// Spec 019: último valor fallido por usuario:clave, para reintentarlo cuando
// vuelva la conexión o la página. Un guardado correcto posterior lo sustituye.
const failedSaves = new Map();
const failedKey = (userId, key) => `${userId}:${key}`;

const coordinator = createSaveCoordinator(async (userId, key, value) => {
  try {
    await upsertAppDataKey(supabase, userId, key, value);
  } catch (error) {
    failedSaves.set(failedKey(userId, key), { userId, key, value });
    throw error;
  }
  failedSaves.delete(failedKey(userId, key));
});
export const { onSaveStatus, getSaveStatus, saveKey, waitForUserSaves, resumeUserSaves } = coordinator;

// FR-004: el borrado suspende y descarta los reintentos de esa persona.
export function suspendUserSaves(userId) {
  for (const [id, entry] of failedSaves) if (entry.userId === userId) failedSaves.delete(id);
  return coordinator.suspendUserSaves(userId);
}

export function retryFailedSaves() {
  for (const { userId, key, value } of [...failedSaves.values()]) saveKey(userId, key, value);
}

// Spec 019 FR-001: envíos que esperan su retardo, adelantados al ocultar o cerrar.
const pendingSyncs = new Set();
export function flushPendingSyncs() {
  for (const run of [...pendingSyncs]) run();
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushPendingSyncs();
    else if (document.visibilityState === "visible") retryFailedSaves();
  });
  window.addEventListener("pagehide", flushPendingSyncs);
  window.addEventListener("online", retryFailedSaves);
}

export async function loadKey(userId, key, fallback, client = supabase) {
  return loadAppDataKey(client, userId, key, fallback);
}

export function useSyncedValue(userId, key, value, enabled, delay = 600) {
  useEffect(() => {
    if (!enabled || !userId) return undefined;
    let timeout;
    const run = () => {
      clearTimeout(timeout);
      pendingSyncs.delete(run);
      saveKey(userId, key, value);
    };
    timeout = setTimeout(run, delay);
    pendingSyncs.add(run);
    return () => {
      clearTimeout(timeout);
      pendingSyncs.delete(run);
    };
  }, [userId, key, value, enabled, delay]);
}
