/* =====================================================================
   render.js - draws ONE telemetry message on the page.
   It never looks at where the message came from (simulator today, MQTT
   tomorrow); it only trusts docs/data_contract.md.
   Text from messages is always set with textContent, never as HTML, so a
   strange message from the network cannot inject markup.
   ===================================================================== */
const $ = id => document.getElementById(id);
const REDUCED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const trend = { avail: [], load: [], fan: [] };
const RING_C = 2 * Math.PI * 52;                 // circumference of the gauge ring
const tweens = new WeakMap(), COLCACHE = {};
let lastDecisionKind = '', lastLoadState = {}, loadsBuilt = false, chartVisible = false;
const ctl = { dragging: false, dragId: null };                 // true while the slider is being dragged

/* number that counts smoothly from its old value to the new one */
function setNum(id, val, dec) {
  const el = $(id); if (!el) return; dec = dec || 0;
  const from = parseFloat(el.dataset.v != null ? el.dataset.v : 0); el.dataset.v = val;
  if (REDUCED || from === val) { el.textContent = val.toFixed(dec); return; }
  cancelAnimationFrame(tweens.get(el) || 0);
  const t0 = performance.now(), dur = 700;
  const step = now => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = (from + (val - from) * e).toFixed(dec);
    if (k < 1) tweens.set(el, requestAnimationFrame(step));
  };
  tweens.set(el, requestAnimationFrame(step));
}
function setText(id, text) { const el = $(id); if (el && el.textContent !== text) el.textContent = text; }
function mk(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function setRing(id, pct) { $(id).style.strokeDashoffset = RING_C * (1 - Math.max(0, Math.min(100, pct)) / 100); }
const fmtEnergy = wh => wh < 1 ? (wh * 1000).toFixed(1) + ' mWh' : wh.toFixed(2) + ' Wh';
const fmtMass = g => g < 1 ? (g * 1000).toFixed(1) + ' mg' : g.toFixed(2) + ' g';

/* ---------- loads: build once, then only update classes (keeps animations smooth) ---------- */
function buildLoads(t) {
  const box = $('loadList'); box.textContent = '';
  t.loads.forEach(l => {
    const meta = LOADS.find(x => x.id === l.id) || {};
    const row = mk('div', 'load off' + (l.id === 'fan' ? ' fan' : '') + ' r-' + l.role.replace('non-essential', 'non')); row.id = 'load_' + l.id;
    const ic = mk('span', 'gicon'); ic.dataset.tone = 'dim'; ic.innerHTML = icon(meta.icon || 'bolt');
    const info = mk('div', 'info');
    const n = mk('div', 'n', l.name);
    n.appendChild(mk('span', 'tag ' + (l.role === 'critical' ? 'crit' : l.role === 'essential' ? 'ess' : 'non'), l.role));
    info.appendChild(n); info.appendChild(mk('div', 'p', 'Rated ' + l.rated_w.toFixed(1) + ' W'));
    const right = mk('div', 'right');
    right.append(mk('div', 'state', 'ON'), mk('div', 'meas', ''), mk('div', 'r', ''));
    row.append(ic, info, right);
    // operator controls
    const c = mk('div', 'lctl'), sw = mk('label', 'switch'), cb = document.createElement('input'), sp = mk('span', 'sw');
    cb.type = 'checkbox'; sw.append(cb, sp);
    if (meta.switchable === false) {              // LED: on/off + brightness
      row.dataset.led = '1'; cb.dataset.loadToggle = l.id; cb.setAttribute('aria-label', l.name + ' on/off');
      const rg = document.createElement('input'); rg.type = 'range'; rg.min = 0; rg.max = 100; rg.step = 1; rg.dataset.loadLevel = l.id; rg.setAttribute('aria-label', l.name + ' brightness');
      c.append(sw, rg, mk('b', 'lv', '100%'));
    } else {                                      // fan: relay, only the operator in MANUAL mode
      cb.id = 'fanToggle'; cb.setAttribute('aria-label', 'Fan on/off');
      c.append(sw, mk('span', 'hint fanHint', ''));
    }
    row.append(c);
    box.appendChild(row);
  });
  loadsBuilt = true;
}

function buildPresets() {
  const box = $('presets'); if (box.children.length) return;
  CONFIG.presets.forEach(p => {
    const b = mk('button', 'btn', p.name); b.type = 'button'; b.dataset.budget = p.w; b.title = p.w + ' W';
    box.appendChild(b);
  });
}

function render(t) {
  const fan = t.loads.find(l => l.id === 'fan'), lc = t.loads.find(l => l.id === 'led_crit'), le = t.loads.find(l => l.id === 'led_ess');
  const live = !t.sim_fault;

  // header chips
  setText('scenario', t.scenario); $('scenario').className = 'badge ' + t.scenario;
  setText('mode', t.mode);
  setText('sensor', t.sensor_ok ? 'OK' : 'LOST'); $('sensor').style.color = t.sensor_ok ? 'var(--good)' : 'var(--crit)';

  // hero
  setNum('h_avail', t.budget_w, 1); setNum('h_load', t.bus_p, 2);
  setText('h_fan', fan.on ? 'ON' : 'OFF'); $('h_fan').style.color = fan.on ? 'var(--good)' : 'var(--dim)';
  $('panelArt').style.setProperty('--lvl', Math.min(1, t.budget_w / CONFIG.budgetMaxW).toFixed(2));
  setText('panelCap', `Available ${t.budget_w.toFixed(1)} W`);

  // presence (PIR)
  const pr = t.presence || { detected: true, idle_s: 0, hold_s: CONFIG.presenceHoldS };
  setText('pres_state', pr.detected ? 'Person near' : 'Nobody near'); $('pres_state').style.color = pr.detected ? 'var(--good)' : 'var(--warn)';
  setText('pres_chip', pr.detected ? 'DETECTED' : 'ABSENT'); $('pres_chip').className = 'statechip ' + (pr.detected ? 'ok' : 'low');
  setText('pres_idle', String(Math.round(pr.idle_s))); setText('pres_hold', String(pr.hold_s));
  setText('h_pres', pr.detected ? 'NEAR' : 'AWAY'); $('h_pres').style.color = pr.detected ? 'var(--good)' : 'var(--warn)';
  setText('f_pir', pr.detected ? 'DETECTED' : 'NO ONE'); $('f_pir').style.color = pr.detected ? 'var(--good)' : 'var(--dim)';
  setText('f_pir_s', 'idle ' + Math.round(pr.idle_s) + ' s'); $('f_pir_icon').dataset.tone = pr.detected ? 'good' : 'dim';
  $('c5').classList.toggle('on', pr.detected);
  document.querySelectorAll('[data-person]').forEach(b => b.classList.toggle('active', (b.dataset.person === '1') === !!t.sim_person));

  // power flow diagram
  setText('f_adapter', t.sensor_ok ? t.bus_v.toFixed(2) + ' V' : '- V');
  setText('f_ina', t.sensor_ok ? t.bus_p.toFixed(2) + ' W' : 'no data');
  setText('f_ina_s', t.sensor_ok ? t.bus_i.toFixed(3) + ' A' : 'I2C lost');
  setText('f_lc', lc.measured_w.toFixed(2) + ' W'); setText('f_le', le.measured_w.toFixed(2) + ' W');
  setText('f_relay', t.relay_on ? 'CLOSED' : 'OPEN'); $('f_relay').style.color = t.relay_on ? 'var(--good)' : 'var(--dim)';
  $('f_relay_icon').dataset.tone = t.relay_on ? 'good' : 'dim';
  setText('f_fan', fan.on ? fan.measured_w.toFixed(2) + ' W' : 'OFF'); $('f_fan').style.color = fan.on ? 'var(--text)' : 'var(--dim)';
  setText('f_fan_s', fan.on ? (fan.health === 'OK' ? 'running' : fan.health.replace('_', ' ').toLowerCase()) : (fan.reason || 'off'));
  $('f_fan_node').classList.toggle('on', fan.on);
  const flowing = t.sensor_ok && t.bus_p > 0.05;
  $('c1').classList.toggle('on', flowing); $('c2').classList.toggle('on', flowing);
  $('c3').classList.toggle('on', flowing && t.relay_on); $('c4').classList.toggle('on', flowing && t.relay_on);

  // why box (log only when the *kind* of decision changes, not the numbers in it)
  setText('why', t.decision);
  const kind = t.decision.replace(/[0-9.]+/g, '#');
  if (kind !== lastDecisionKind) { addLog(t.decision); lastDecisionKind = kind; }

  // live power
  const pct = t.budget_w > 0 ? t.bus_p / t.budget_w * 100 : (t.bus_p > 0 ? 100 : 0);
  setNum('g_budget', Math.round(Math.min(pct, 999))); setRing('ring_budget', pct);
  $('ring_budget').classList.toggle('over', pct > 100);
  setText('g_budget_s', `${t.bus_p.toFixed(1)} of ${t.budget_w.toFixed(1)} W`);
  setNum('k_v', t.bus_v, 2); setNum('k_i', t.bus_i, 3); setNum('k_p', t.bus_p, 2);
  const L = CONFIG.limits, vs = !t.sensor_ok ? 'NO DATA' : t.bus_v < L.underVoltV ? 'LOW' : t.bus_v > L.overVoltV ? 'HIGH' : 'OK';
  setText('k_v_chip', vs); $('k_v_chip').className = 'statechip ' + vs.replace(' ', '').toLowerCase();
  setText('k_v_range', `${L.underVoltV} to ${L.overVoltV} V`);
  setText('k_i_lim', L.overCurrentA.toFixed(1) + ' A');
  setText('k_e', fmtEnergy(t.wh_total));

  // loads
  if (!loadsBuilt) buildLoads(t);
  t.loads.forEach(l => {
    const row = $('load_' + l.id); if (!row) return;
    row.classList.toggle('on', l.on); row.classList.toggle('off', !l.on);
    row.querySelector('.gicon').dataset.tone = l.on ? (l.role === 'critical' ? 'crit' : l.role === 'essential' ? 'store' : 'load') : 'dim';
    row.querySelector('.meas').textContent = l.on ? l.measured_w.toFixed(2) + ' W measured' + (l.level != null ? ' \u00b7 ' + l.level + '%' : '') : '';
    if (l.level != null) {                        // LED controls follow the real state
      const rg = row.querySelector('[data-load-level]'), cb = row.querySelector('[data-load-toggle]');
      cb.checked = l.on; rg.disabled = !l.on;
      if (ctl.dragId !== l.id) rg.value = l.level;
      row.querySelector('.lv').textContent = (ctl.dragId === l.id ? rg.value : l.level) + '%';
      row.style.setProperty('--b', (l.on ? l.level / 100 : 0).toFixed(2));
    }
    const r = row.querySelector('.r');
    r.textContent = l.on ? (l.health && l.health !== 'OK' ? 'Check: ' + l.health.replace('_', ' ').toLowerCase() : '') : l.reason;
    if (lastLoadState[l.id] !== undefined && lastLoadState[l.id] !== l.on)
      addLog(`${l.name} ${l.on ? 'ON' : 'OFF'}${l.on ? '' : ' - ' + l.reason}`);
    lastLoadState[l.id] = l.on;
  });
  setText('r_state', t.relay_on ? 'CLOSED (fan powered)' : 'OPEN (fan unpowered)'); setText('r_switches', String(t.relay_switches));

  // control panel stays in sync with what the system really did
  document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === t.mode)));
  const fh = document.querySelector('.fanHint'); if (fh) fh.textContent = t.mode === 'MANUAL' ? 'Manual: you control the fan' : 'Auto decides. Switch to MANUAL to override.';
  const ft = $('fanToggle'); ft.checked = fan.on; ft.disabled = t.mode !== 'MANUAL';
  ft.closest('.switch').classList.toggle('disabled', t.mode !== 'MANUAL');
  const sl = $('budget'); sl.max = CONFIG.budgetMaxW;
  if (!ctl.dragging) sl.value = t.budget_w;
  setText('budgetVal', (ctl.dragging ? parseFloat(sl.value) : t.budget_w).toFixed(1) + ' W');
  document.querySelectorAll('[data-fault]').forEach(b => b.classList.toggle('active', b.dataset.fault === t.sim_fault));
  document.querySelectorAll('[data-budget]').forEach(b => b.classList.toggle('active', Math.abs(parseFloat(b.dataset.budget) - t.budget_w) < 0.05));

  // alerts
  const box = $('alerts'); box.textContent = '';
  if (!t.alerts.length) box.appendChild(mk('div', 'sub', 'No alerts'));
  t.alerts.forEach(a => box.appendChild(mk('div', 'alert ' + (['info', 'warn', 'crit'].includes(a.level) ? a.level : 'info'), a.text)));

  // totals
  setText('t_energy', fmtEnergy(t.wh_total)); setText('t_saved', fmtEnergy(t.wh_saved));
  setText('t_co2', fmtMass(t.co2_g)); setText('t_switches', String(t.relay_switches));

  // chart history
  trend.avail.push(t.budget_w); trend.load.push(t.bus_p); trend.fan.push(fan.measured_w);
  Object.values(trend).forEach(a => { while (a.length > CONFIG.chartPoints) a.shift(); });
  drawChart();
}

function addLog(text) {
  const d = mk('div'), time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  d.appendChild(mk('b', null, time)); d.appendChild(document.createTextNode(text));
  const log = $('log'); log.prepend(d);
  while (log.children.length > 40) log.lastChild.remove();
}

/* Hand-made line chart on <canvas>: no library, so it works fully offline.
   It only draws while it is on screen, and resizes the canvas only when needed. */
function drawChart() {
  const c = $('chart'); if (!c || !chartVisible) return;
  const dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if (!W || !H) return;
  const bw = Math.round(W * dpr), bh = Math.round(H * dpr);
  if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; }
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const col = n => (COLCACHE[n] = COLCACHE[n] || getComputedStyle(document.documentElement).getPropertyValue(n).trim());
  const maxY = Math.max(CONFIG.budgetMaxW, ...trend.avail, ...trend.load, ...trend.fan) * 1.1;
  const L = 36, R = 8, T = 8, B = 22, pw = W - L - R, ph = H - T - B;
  g.strokeStyle = 'rgba(255,255,255,.1)'; g.fillStyle = col('--dim'); g.font = '11px system-ui'; g.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = T + ph - ph * i / 4;
    g.beginPath(); g.moveTo(L, y); g.lineTo(W - R, y); g.stroke();
    g.fillText((maxY * i / 4).toFixed(1), 4, y + 4);
  }
  g.fillText('2 min ago', L, H - 5); g.fillText('now', W - R - 22, H - 5);
  const X = i => L + pw * i / (CONFIG.chartPoints - 1), Y = v => T + ph - ph * v / maxY;
  [[trend.avail, col('--solar'), false], [trend.load, col('--load'), true], [trend.fan, col('--ess'), false]].forEach(([data, color, fill]) => {
    if (data.length < 2) return;
    g.beginPath(); data.forEach((v, i) => i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)));
    g.strokeStyle = color; g.lineWidth = 2.2; g.lineJoin = 'round'; g.stroke();
    if (fill) {                      // soft area under the load line
      g.lineTo(X(data.length - 1), T + ph); g.lineTo(X(0), T + ph); g.closePath();
      const gr = g.createLinearGradient(0, T, 0, T + ph); gr.addColorStop(0, 'rgba(255,138,92,.28)'); gr.addColorStop(1, 'rgba(255,138,92,0)');
      g.fillStyle = gr; g.fill(); g.fillStyle = col('--dim');
    }
  });
}
window.addEventListener('resize', drawChart);
if ('IntersectionObserver' in window) {
  new IntersectionObserver(e => { chartVisible = e[0].isIntersecting; if (chartVisible) drawChart(); }).observe($('chart'));
} else { chartVisible = true; }
