/* =====================================================================
   engine.js - the decision brain (pure functions, no page code).
   The ESP32 firmware will follow exactly these rules, in this order:

     1. SAFETY (always wins): sensor lost, under/over voltage, over-current,
        fan stalled (locked off until "Clear faults").
     2. MODE: MANUAL = operator decides; AUTO = energy rules below.
     3a. PRESENCE (AUTO): PIR sees nobody -> the fan is OFF (it only runs when someone is near).
     3b. ENERGY RULE (AUTO): the critical + essential LED modules have no switch (always ON).
        Only the fan is on the relay. It runs only if the available power
        covers LED + fan. Hysteresis: to switch back ON it needs a little
        extra headroom, so the relay does not flicker around the limit.
     4. RELAY PROTECTION: the relay may not change twice within minSwitchS.
        (Safety is never delayed.)
     5. Every decision returns a plain-English reason.

   decide(inp, st) -> out        st is the small memory kept between calls
   ===================================================================== */

function classify(budget, essential, need) {
  if (budget < essential) return 'CRITICAL';        // cannot even carry the essential load
  if (budget < need) return 'DEFICIT';              // essential OK, fan does not fit
  if (budget >= need * 1.25) return 'SURPLUS';      // comfortable headroom
  return 'BALANCED';
}

function decide(inp, st) {
  const L = CONFIG.limits, H = CONFIG.fanHealth, FAN = LOADS.find(l => l.id === 'fan');
  const f1 = n => n.toFixed(1);
  const need = inp.essential_w + inp.fan_w;
  const out = {
    fan_on: st.fan_on, scenario: classify(inp.budget_w, inp.essential_w, need),
    reason: '', off_cause: null, health: 'OK', alerts: [],
    latch: inp.clear ? null : (st.latch || null), latchMsg: inp.clear ? '' : (st.latchMsg || ''),
  };

  // ---- fan health: the INA219 sees the fan's current ----
  if (inp.sensor_ok && st.fan_on && inp.now - st.lastSwitch >= H.settleS) {
    const ratio = (inp.fan_i || 0) / FAN.rated_a;
    if (ratio < H.lowFrac) out.health = 'NO_CURRENT';
    else if (ratio > H.highFrac && !out.latch) {
      out.health = 'STALL'; out.latch = 'STALL';
      out.latchMsg = `Fan locked OFF: it drew ${(inp.fan_i || 0).toFixed(2)} A (rated ${FAN.rated_a.toFixed(2)} A), so it may be stalled. Check it, then press "Clear faults".`;
    }
  }

  // ---- 1. safety (always wins) ----
  let safety = '';
  if (!inp.sensor_ok) safety = 'The power sensor (INA219) is not responding, so the fan is switched off for safety.';
  else if (inp.bus_v < L.underVoltV) safety = `Supply voltage ${inp.bus_v.toFixed(1)} V is below ${L.underVoltV} V, so the fan is switched off.`;
  else if (inp.bus_v > L.overVoltV) safety = `Supply voltage ${inp.bus_v.toFixed(1)} V is above ${L.overVoltV} V, so the fan is switched off.`;
  else if (inp.bus_i > L.overCurrentA) safety = `Current ${inp.bus_i.toFixed(2)} A is above the ${L.overCurrentA} A limit, so the fan is switched off.`;
  else if (out.latch) safety = out.latchMsg;

  if (safety) {
    out.fan_on = false; out.off_cause = 'safety'; out.reason = 'SAFETY: ' + safety;
    out.alerts.push({ level: 'crit', text: safety });
  } else {
    // ---- 2 + 3. mode and energy rule ----
    let want, base, presenceOff = false;
    if (inp.mode === 'MANUAL') {
      want = !!inp.manual_fan;
      base = want ? 'Manual mode: the operator switched the fan ON (safety limits still apply).'
                  : 'Manual mode: the operator switched the fan OFF.';
    } else if (inp.presence === false) {
      // PIR says nobody is near the appliance: the non-essential load is not needed
      want = false; presenceOff = true;
      base = `Fan OFF: nobody is near the appliance (no motion for ${Math.round(inp.idle_s || 0)} s), so it is switched off to save energy.`;
    } else {
      const runOk = inp.budget_w >= need, startOk = inp.budget_w >= need + CONFIG.hysteresisW;
      want = st.fan_on ? runOk : startOk;
      if (want) base = `Fan ON: available ${f1(inp.budget_w)} W covers the two LED modules (${f1(inp.essential_w)} W) plus the fan (${f1(inp.fan_w)} W).`;
      else if (!st.fan_on && runOk) base = `Fan stays OFF: available ${f1(inp.budget_w)} W only just covers ${f1(need)} W. Waiting for ${f1(need + CONFIG.hysteresisW)} W so the relay does not flicker.`;
      else base = `Fan OFF: available ${f1(inp.budget_w)} W is less than the ${f1(need)} W needed for LED modules + fan, so the non-essential fan is switched off and the LED modules stay on.`;
    }
    // ---- 4. relay protection ----
    const wait = CONFIG.minSwitchS - (inp.now - st.lastSwitch);
    if (want !== st.fan_on && wait > 0) {
      base = `Waiting ${Math.ceil(wait)} s before the relay may change again (protects the relay). Next: ${base}`;
      want = st.fan_on;
    }
    out.fan_on = want; out.reason = base;
    out.off_cause = want ? null : (inp.mode === 'MANUAL' ? 'manual' : presenceOff ? 'presence' : 'energy');
    if (out.health === 'NO_CURRENT')
      out.alerts.push({ level: 'warn', text: 'Fan is ON but draws almost no current: unplugged or a broken wire?' });
  }

  if (out.scenario === 'CRITICAL') {
    out.reason = `CRITICAL: available ${f1(inp.budget_w)} W is below the critical + essential LED load (${f1(inp.essential_w)} W). ` + out.reason;
    out.alerts.push({ level: 'crit', text: 'Available power is below the essential load' });
  } else if (out.scenario === 'DEFICIT' && !safety) {
    out.alerts.push({ level: 'info', text: 'Energy is short: the non-essential fan is off to protect the LED modules' });
  }
  return out;
}
