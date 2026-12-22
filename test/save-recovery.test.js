import test from 'node:test';
import assert from 'node:assert/strict';
import { mountApp, waitFor } from '../test-support/app-dom.js';

// Spec 019: guardado al ocultar/cerrar la página y reintento de fallos.
const USER = 'sdd-user-001';
const pause = (ms = 20) => new Promise(r => setTimeout(r, ms));
function visibility(app, state) {
  Object.defineProperty(app.w.document, 'visibilityState', { configurable: true, value: state });
  app.w.document.dispatchEvent(new app.w.Event('visibilitychange'));
}
async function hook() {
  const app = await mountApp({}, { hook: true });
  const render = async props => { app.w.__sddRenderHook(props); await pause(); };
  return { app, render };
}

test('019 FR-001: ocultar la página envía de inmediato lo que esperaba sus 600 ms', async () => {
  const { app, render } = await hook();
  try {
    await render({ userId: USER, keyName: 'x', value: 1, enabled: true });
    await app.clock.advance(100);
    assert.equal(app.fixture.writes.length, 0);
    visibility(app, 'hidden');
    await waitFor(() => app.fixture.writes.length === 1, 'envío al ocultar');
    assert.equal(app.fixture.writes[0].payload.value, 1);
    await app.clock.advance(600); await pause();
    assert.equal(app.fixture.writes.length, 1, 'el temporizador ya no vuelve a enviar');
    visibility(app, 'visible'); await pause();
    assert.equal(app.fixture.writes.length, 1);
    app.w.__sddUnmount(); app.w.__sddUnmount = null;
  } finally { app.close(); }
});

test('019 FR-001: cerrar la página (pagehide) envía de inmediato lo pendiente', async () => {
  const { app, render } = await hook();
  try {
    await render({ userId: USER, keyName: 'y', value: 'a', enabled: true });
    app.w.dispatchEvent(new app.w.Event('pagehide'));
    await waitFor(() => app.fixture.writes.length === 1, 'envío al cerrar');
    assert.equal(app.fixture.writes[0].payload.value, 'a');
    app.w.__sddUnmount(); app.w.__sddUnmount = null;
  } finally { app.close(); }
});

test('019 FR-002/FR-003: un fallo se reintenta al volver la conexión o la página, y un guardado posterior lo sustituye', async () => {
  const { app } = await hook();
  try {
    const sync = app.w.__sddSync; const events = [];
    sync.onSaveStatus(e => events.push(e.status), USER);
    app.fixture.failWrites = true;
    await sync.saveKey(USER, 'z', 1);
    assert.equal(events.at(-1), 'error');
    app.fixture.failWrites = false;
    app.w.dispatchEvent(new app.w.Event('online'));
    await waitFor(() => app.fixture.writes.length === 2, 'reintento al volver la conexión');
    assert.equal(app.fixture.writes[1].payload.value, 1);
    await waitFor(() => events.at(-1) === 'saved', 'error quitado');
    app.w.dispatchEvent(new app.w.Event('online')); await pause();
    assert.equal(app.fixture.writes.length, 2, 'lo guardado no se reintenta');

    app.fixture.failWrites = true;
    await sync.saveKey(USER, 'z', 2);
    app.fixture.failWrites = false;
    visibility(app, 'visible');
    await waitFor(() => app.fixture.writes.length === 4, 'reintento al volver a verse');
    assert.equal(app.fixture.writes[3].payload.value, 2);

    app.fixture.failWrites = true;
    await sync.saveKey(USER, 'z', 3);
    app.fixture.failWrites = false;
    await sync.saveKey(USER, 'z', 4);
    const count = app.fixture.writes.length;
    app.w.dispatchEvent(new app.w.Event('online')); await pause();
    assert.equal(app.fixture.writes.length, count, 'FR-003: el valor viejo fallido no se reintenta');
    assert.equal(app.fixture.writes.at(-1).payload.value, 4);
  } finally { app.close(); }
});

test('019 FR-004: suspender descarta los reintentos y no escribe mientras dura', async () => {
  const { app } = await hook();
  try {
    const sync = app.w.__sddSync;
    app.fixture.failWrites = true;
    await sync.saveKey(USER, 'w', 1);
    app.fixture.failWrites = false;
    sync.suspendUserSaves(USER);
    app.w.dispatchEvent(new app.w.Event('online')); await pause();
    assert.equal(app.fixture.writes.length, 1);
    sync.resumeUserSaves(USER);
    app.w.dispatchEvent(new app.w.Event('online')); await pause();
    assert.equal(app.fixture.writes.length, 1, 'el reintento descartado no vuelve');
  } finally { app.close(); }
});
