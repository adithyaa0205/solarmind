/* =====================================================================
   config.js - every number you may want to change lives here.
   Hardware this config describes (your component list):
     ESP32 dev board, 1x INA219, 1-channel relay, 12 V DC fan (SX3010HB1,
     12 V 0.10 A), 12 V LED module, 12 V DC adapter, breadboard + jumpers.
   (Classic script, not an ES module, so double-clicking index.html works.)
   ===================================================================== */
const CONFIG = {
  updateMs: 2000,            // telemetry period, same as the ESP32
  chartPoints: 60,           // 60 points x 2 s = 2 minutes on the chart
  supplyV: 12.0,             // nominal voltage of the DC adapter

  // "Available power" = how much power the energy system can supply right now.
  // Today it comes from the dashboard slider; later from the solar side (ESP-NOW).
  budgetMaxW: 6.0, budgetDefaultW: 4.0,

  hysteresisW: 0.4,          // extra headroom needed before the fan may switch back ON (stops flicker)
  minSwitchS: 5,             // minimum seconds between relay changes (protects relay and fan)

  limits: {                  // safety layer: always wins over every other rule
    overCurrentA: 0.8,       // INA219 breakout can measure up to 3.2 A; we stay far below
    underVoltV: 10.5,
    overVoltV: 13.5,
  },
  fanHealth: {               // INA219 also tells us if the fan is healthy
    lowFrac: 0.25,           // fan current below 25 % of rated  -> unplugged / broken wire
    highFrac: 1.8,           // fan current above 180 % of rated -> stalled, lock it off
    settleS: 4,              // ignore the start-up surge for this long
  },
  presenceHoldS: 20,         // PIR: keep the fan on this long after the LAST motion (people sit still)
  co2GramPerWh: 0.8,         // rough grid emission factor (placeholder)

  presets: [                 // simulator buttons: how much power is available
    { name: 'Sunny',       w: 6.0 },
    { name: 'Normal',      w: 4.0 },
    { name: 'Cloudy',      w: 3.4 },
    { name: 'Heavy shade', w: 2.0 },
    { name: 'Night',       w: 0.3 },
  ],
};

// Your three loads (three tiers). Fan rating is printed on the fan label (12 V, 0.10 A).
// LED module ratings are PLACEHOLDERS: measure each with the INA219 and put the real value here.
// Only the NON-ESSENTIAL load sits behind the relay (you have one relay). Critical and
// essential modules are wired straight to the 12 V rail, so they stay on.
const LOADS = [
  { id: 'led_crit', name: 'LED module 1', role: 'critical',      rated_w: 1.2, switchable: false, icon: 'shield', pwm_gpio: 25 },
  { id: 'led_ess',  name: 'LED module 2', role: 'essential',     rated_w: 1.2, switchable: false, icon: 'bulb', pwm_gpio: 33 },
  { id: 'fan',      name: '12 V DC fan', role: 'non-essential', rated_w: 1.2, rated_a: 0.10, switchable: true, icon: 'fan' },
];
