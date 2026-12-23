// Coordinación sin React, DOM ni cliente global; las fronteras se reciben explícitamente.
const COLLECTION_KEYS = ['workouts', 'weights', 'nutrition', 'foods', 'recipes', 'routines',
  'measurements', 'wellness', 'periods', 'menstrualLogs', 'photos'];

export async function loadUserData({ userId, loadKey, defaultGoals, hydratePhotos,
  migrateWorkouts, migrateFoodUnits, setters, isCancelled, onError }) {
  try {
    const [nextWorkouts, nextWeights, nextNutrition, nextFoods, nextRecipes, nextRoutines,
      nextMeasurements, nextWellness, nextPeriods, nextMenstrualLogs, nextPhotos, nextGoals] = await Promise.all([
      ...COLLECTION_KEYS.map(key => loadKey(userId, key, [])),
      loadKey(userId, 'goals', defaultGoals),
    ]);
    const hydratedPhotos = await hydratePhotos(userId, nextPhotos);
    if (isCancelled()) return;
    setters.setWorkouts(migrateWorkouts(nextWorkouts));
    setters.setWeights(nextWeights);
    setters.setNutrition(nextNutrition);
    setters.setFoods(migrateFoodUnits(nextFoods));
    setters.setRecipes(nextRecipes);
    setters.setRoutines(nextRoutines);
    setters.setMeasurements(nextMeasurements);
    setters.setWellness(nextWellness);
    setters.setPeriods(nextPeriods);
    setters.setMenstrualLogs(nextMenstrualLogs);
    setters.setPhotos(hydratedPhotos);
    setters.setGoals(nextGoals);
    setters.setLoaded(true);
  } catch (error) {
    if (isCancelled()) return;
    onError(error);
  }
}

export async function exportUserData({ data, photosForBackup, download, onError }) {
  try {
    const backupPhotos = await photosForBackup(data.photos);
    download({ ...data, photos: backupPhotos });
  } catch (error) {
    onError(error);
  }
}

// 022 FR-005: la copia automática es la misma de «Exportar copia ahora», pero
// propaga el fallo para que importar o borrar no sigan sin copia.
export async function createUserBackup({ data, photosForBackup, download }) {
  const backupPhotos = await photosForBackup(data.photos);
  download({ ...data, photos: backupPhotos });
}

// 022 FR-003/FR-004: el borrado de 008 solo empieza si la copia salió bien;
// si no, el error lo muestra la pantalla que pidió borrar.
export async function backupThenDelete({ backup, startDelete }) {
  try {
    await backup();
  } catch (cause) {
    const error = new Error('No se pudo guardar la copia antes de borrar; no se borró nada.');
    error.backupFailed = true;
    error.cause = cause;
    throw error;
  }
  return startDelete();
}

export function importUserData(event, { userId, createReader, validateBackup,
  confirm, notify, migrateWorkouts, migrateFoodUnits, hydratePhotos, setters, backup }) {
  const file = event.target.files?.[0];
  if (!file) return;
  if (file.size > 50 * 1024 * 1024) {
    notify('La copia supera el límite de 50 MB');
    event.target.value = '';
    return;
  }
  const reader = createReader();
  reader.onload = async () => {
    try {
      const data = validateBackup(JSON.parse(reader.result));
      if (!confirm('Esta importación reemplazará las colecciones incluidas en la copia. ¿Continuar?')) return;
      // 022 FR-001/FR-002: copia del estado actual antes de reemplazar nada.
      if (backup) {
        try {
          await backup();
        } catch (error) {
          notify('No se pudo guardar la copia antes de importar; no se importó nada.');
          return;
        }
      }
      if (data.workouts) setters.setWorkouts(migrateWorkouts(data.workouts));
      if (data.weights) setters.setWeights(data.weights);
      if (data.nutrition) setters.setNutrition(data.nutrition);
      if (data.foods) setters.setFoods(migrateFoodUnits(data.foods));
      if (data.recipes) setters.setRecipes(data.recipes);
      if (data.routines) setters.setRoutines(data.routines);
      if (data.measurements) setters.setMeasurements(data.measurements);
      if (data.wellness) setters.setWellness(data.wellness);
      if (data.periods) setters.setPeriods(data.periods);
      if (data.menstrualLogs) setters.setMenstrualLogs(data.menstrualLogs);
      if (data.photos) setters.setPhotos(await hydratePhotos(userId, data.photos));
      if (data.goals) setters.setGoals(data.goals);
    } catch (error) {
      notify(error?.message || 'Archivo no válido');
    } finally {
      event.target.value = '';
    }
  };
  reader.onerror = () => { notify('No se pudo leer el archivo'); event.target.value = ''; };
  reader.readAsText(file);
}

export async function deleteUserData({ userId, suspendUserSaves, waitForUserSaves,
  deleteUserPhotos, deleteAppData, signOut, setLoaded,
  isCurrent = () => true, onPhase = () => {} }) {
  if (!userId) throw new Error('No hay una sesión activa');
  const checkCurrent = () => {
    if (!isCurrent()) throw new Error('El intento pertenece a una sesión anterior');
  };
  checkCurrent();
  suspendUserSaves(userId);
  setLoaded(false);
  onPhase('waiting');
  await waitForUserSaves(userId);
  checkCurrent();
  onPhase('photos');
  await deleteUserPhotos(userId);
  checkCurrent();
  // El despacho no demuestra que la respuesta vaya a confirmar el efecto remoto.
  onPhase('deleting');
  await deleteAppData(userId);
  checkCurrent();
  onPhase('closing');
  const result = await signOut();
  if (result?.error) throw result.error;
  checkCurrent();
}
