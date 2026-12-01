/* =====================================================================
   source-fake.js - pretends to be the whole prototype:
     - a tiny physical model of what the INA219 would measure
     - then the SAME decision rules the firmware will run (engine.js)
   Each call returns ONE telemetry message that follows docs/data_contract.md.
   source.send(cmd) accepts the same commands the real ESP32 will receive:
     { mode:'AUTO'|'MANUAL' }  { fan:true|false }  { budget_w:3.5 }
     { load:'led_crit'|'led_ess', on:true|false }  { load:'led_ess', level:0..100 }   (appliance control)
   plus simulator-only helpers:
     { fault:'fan_stall'|'fan_open'|'undervolt'|'overload'|'ina_dead' }  { clear:true }
   Step 5 adds source-mqtt.js, which returns the same message from the real ESP32.
   ===================================================================== */
const fakeSource = (() => {
  const lc = LOADS.find(l => l.id === 'led_crit'), le = LOADS.find(l => l.id === 'led_ess'), fan = LOADS.find(l => l.id === 'fan');
  const ledRated = lc.rated_w + le.rated_w;
  const w = {
    t: 0, budget: CONFIG.budgetDefaultW, mode: 'AUTO', manualFan: true, fault: null, clearPending: false,
    k: 1,                                       // firmware learns: real LED watts / datasheet watts
    leds: { led_crit: { on: true, level: 100 }, led_ess: { on: true, level: 100 } },   // operator settings: switch + brightness %
    st: { fan_on: true, lastSwitch: -999, latch: null, latchMsg: '' },   // memory kept between decisions
    person: true, lastMotion: 0,               // simulator only: is someone standing near the appliance?
    switches: 0, whTotal: 0, whSaved: 0,
  };
  const noise = a => (Math.random() - 0.5) * 2 * a;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function next(advance = true) {
    const dt = advance ? CONFIG.updateMs / 1000 : 0;
    w.t += dt;
    const relayWas = w.st.fan_on;
    if (w.person) w.lastMotion = w.t;           // PIR keeps firing while a person is near
    const idle_s = w.t - w.lastMotion, presence = idle_s < CONFIG.presenceHoldS;

    /* ---- physical model: what the INA219 sees on the 12 V line ---- */
    const sensor_ok = w.fault !== 'ina_dead';
    const part = id => (w.leds[id].on ? w.leds[id].level / 100 : 0);
    const modelW = lc.rated_w * part('led_crit') + le.rated_w * part('led_ess');   // datasheet watts at the chosen brightness
    const led_i = (0.93 * modelW / CONFIG.supplyV) * (1 + noise(0.01));            // real LEDs differ a little from the datasheet
    let fan_i = 0;
    if (relayWas) fan_i = w.fault === 'fan_stall' ? 0.24 : w.fault === 'fan_open' ? 0.002 : fan.rated_a * (1 + noise(0.04));
    const extra = w.fault === 'overload' ? 0.9 : 0;
    let bus_i = led_i + fan_i + extra;
    let bus_v = (w.fault === 'undervolt' ? 9.8 : CONFIG.supplyV) - 0.3 * bus_i + noise(0.03);
    let bus_p = bus_v * bus_i;
    if (!sensor_ok) { bus_v = 0; bus_i = 0; bus_p = 0; }

    /* ---- firmware side: ONE sensor, TWO loads ----
       With the fan off, the whole bus power is the LED. With the fan on,
       the fan is what is left after subtracting the learned LED power. */
    if (sensor_ok && !relayWas && !extra && modelW > 0.05) w.k = clamp(0.8 * w.k + 0.2 * bus_p / modelW, 0.5, 2);
    const essential_w = w.k * modelW;
    const fan_w = relayWas ? Math.max(0, bus_p - essential_w) : fan.rated_w;
    const fan_i_est = relayWas ? fan_w / Math.max(bus_v, 1) : 0;

    const out = decide({
      bus_v, bus_i, budget_w: w.budget, mode: w.mode, manual_fan: w.manualFan, sensor_ok,
      essential_w, fan_w, fan_i: fan_i_est, presence, idle_s, now: w.t, clear: w.clearPending,
    }, w.st);
    w.clearPending = false;

    if (out.fan_on !== w.st.fan_on) { w.st.lastSwitch = w.t; w.switches++; }
    w.st.fan_on = out.fan_on; w.st.latch = out.latch; w.st.latchMsg = out.latchMsg;

    w.whTotal += bus_p * dt / 3600;
    if (out.off_cause === 'energy' || out.off_cause === 'presence') w.whSaved += fan.rated_w * dt / 3600;

    const shortWhy = { energy: 'Off: not enough energy', safety: 'Locked off by safety', presence: 'Off: nobody nearby', manual: 'Off: set by operator' };
    const fanMeasured = relayWas ? fan_w : 0;
    const ledW = Math.max(0, bus_p - fanMeasured);
    const share = id => (modelW > 0 ? (id === 'led_crit' ? lc.rated_w : le.rated_w) * part(id) / modelW : 0);
    return {
      ts: Math.floor(Date.now() / 1000), mode: w.mode, scenario: out.scenario, sensor_ok,
      bus_v: +bus_v.toFixed(2), bus_i: +bus_i.toFixed(3), bus_p: +bus_p.toFixed(2),
      budget_w: +w.budget.toFixed(2), budget_src: 'DASHBOARD',
      relay_on: out.fan_on,
      loads: [
        { id: 'led_crit', name: lc.name, role: lc.role, on: w.leds.led_crit.on, level: w.leds.led_crit.level, rated_w: lc.rated_w,
          measured_w: +(ledW * share('led_crit')).toFixed(2), reason: w.leds.led_crit.on ? '' : 'Off: set by operator', health: 'OK' },
        { id: 'led_ess', name: le.name, role: le.role, on: w.leds.led_ess.on, level: w.leds.led_ess.level, rated_w: le.rated_w,
          measured_w: +(ledW * share('led_ess')).toFixed(2), reason: w.leds.led_ess.on ? '' : 'Off: set by operator', health: 'OK' },
        { id: 'fan', name: fan.name, role: fan.role, on: out.fan_on, rated_w: fan.rated_w,
          measured_w: +fanMeasured.toFixed(2), reason: out.fan_on ? '' : shortWhy[out.off_cause] || '', health: out.health },
      ],
      wh_total: +w.whTotal.toFixed(5), wh_saved: +w.whSaved.toFixed(5), relay_switches: w.switches,
      co2_g: +(w.whSaved * CONFIG.co2GramPerWh).toFixed(5),
      alerts: out.alerts.concat(presence ? [] : [{ level: 'info', text: 'Nobody near the appliance: the fan is off' }]), decision: out.reason,
      presence: { detected: presence, idle_s: +Math.max(0, idle_s).toFixed(1), hold_s: CONFIG.presenceHoldS },
      sim_fault: w.fault, sim_person: w.person,                          // only the simulator sends this field
    };
  }

  next.kind = 'SIMULATED';
  next.send = cmd => {
    if ('mode' in cmd) w.mode = cmd.mode === 'MANUAL' ? 'MANUAL' : 'AUTO';
    if ('fan' in cmd) w.manualFan = !!cmd.fan;
    if ('budget_w' in cmd) w.budget = clamp(+cmd.budget_w || 0, 0, CONFIG.budgetMaxW);
    if (cmd.load && w.leds[cmd.load]) {          // { load:'led_ess', on:true } or { load:'led_ess', level:60 }
      if ('on' in cmd) w.leds[cmd.load].on = !!cmd.on;
      if ('level' in cmd) w.leds[cmd.load].level = clamp(Math.round(+cmd.level || 0), 0, 100);
    }
    if ('person' in cmd) w.person = !!cmd.person;
    if ('fault' in cmd) w.fault = cmd.fault || null;
    if (cmd.clear) { w.fault = null; w.clearPending = true; }
  };
  return next;
})();
