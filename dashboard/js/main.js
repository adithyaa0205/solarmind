/* =====================================================================
   main.js - the loop and the buttons.
   Every 2 s: get one message from the source, draw it.
   Buttons send the same commands the real ESP32 will receive.
   Step 5 will let you switch `source` to the real MQTT source.
   ===================================================================== */
let source = fakeSource;
const isSim = source.kind === 'SIMULATED';
document.documentElement.dataset.src = isSim ? 'sim' : 'live';
$('source').textContent = source.kind;
if (!isSim) $('footSrc').textContent = 'live data from the ESP32';

function tick(advance) { render(source(advance)); }

/* send a command, then redraw at once (without moving the clock forward) */
function send(cmd) { source.send(cmd); tick(false); }

buildPresets();
tick(true);
setInterval(function () { tick(true); }, CONFIG.updateMs);

/* ---- controls ---- */
document.querySelectorAll('.seg button').forEach(function (b) {
  b.addEventListener('click', function () { send({ mode: b.dataset.mode }); });
});
$('fanToggle').addEventListener('change', function (e) { send({ fan: e.target.checked }); });

/* appliance controls (LED on/off and brightness) - delegated, the rows are built by render.js */
document.addEventListener('change', function (e) {
  const t = e.target;
  if (t.dataset && t.dataset.loadToggle) send({ load: t.dataset.loadToggle, on: t.checked });
  if (t.dataset && t.dataset.loadLevel) ctl.dragId = null;
});
document.addEventListener('input', function (e) {
  const t = e.target;
  if (t.dataset && t.dataset.loadLevel) { ctl.dragId = t.dataset.loadLevel; send({ load: t.dataset.loadLevel, level: parseFloat(t.value) }); }
});
['pointerup', 'touchend', 'keyup'].forEach(function (ev) { document.addEventListener(ev, function () { ctl.dragId = null; }); });

const slider = $('budget');
slider.addEventListener('input', function () { ctl.dragging = true; setText('budgetVal', parseFloat(slider.value).toFixed(1) + ' W'); });
slider.addEventListener('change', function () { ctl.dragging = false; send({ budget_w: parseFloat(slider.value) }); });
['pointerup', 'touchend', 'keyup'].forEach(function (ev) { slider.addEventListener(ev, function () { ctl.dragging = false; }); });

document.addEventListener('click', function (e) {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.budget) send({ budget_w: parseFloat(b.dataset.budget) });
  if (b.dataset.person) send({ person: b.dataset.person === '1' });
  if (b.dataset.fault) send({ fault: b.dataset.fault });
  if (b.id === 'clearBtn') send({ clear: true });
});

/* ---- hands-free demo: walks through the presets so judges can watch the system react ---- */
let demoTimer = 0, demoIdx = 0;
$('demoBtn').addEventListener('click', function () {
  const on = this.getAttribute('aria-pressed') !== 'true';
  this.setAttribute('aria-pressed', String(on));
  clearInterval(demoTimer);
  if (!on) return;
  send({ clear: true, mode: 'AUTO' });
  const step = function () { send({ budget_w: CONFIG.presets[demoIdx % CONFIG.presets.length].w }); demoIdx++; };
  step(); demoTimer = setInterval(step, 8000);
});

// Offline support: only works over http(s) (Vercel / local server), not file://.
// Opening index.html by double-click is already offline because nothing is downloaded.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
}
