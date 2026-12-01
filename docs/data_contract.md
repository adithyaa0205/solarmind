# Data contract v2 (telemetry from ESP32 #2 to the dashboard)

One JSON message every 2 seconds, topic `solarmind/<id>/telemetry`. The simulator (`src/js/source-fake.js`)
sends exactly this, so the real firmware must too. Keys not listed here are ignored.

```json
{
  "ts": 1790000000, "mode": "AUTO", "scenario": "BALANCED", "sensor_ok": true,
  "bus_v": 11.93, "bus_i": 0.297, "bus_p": 3.54,
  "budget_w": 4.0, "budget_src": "DASHBOARD",
  "relay_on": true,
  "loads": [
    {"id":"led_crit","name":"LED module 1","role":"critical","on":true,"rated_w":1.2,"measured_w":1.2,"level":100,"reason":"","health":"OK"},
    {"id":"led_ess","name":"LED module 2","role":"essential","on":true,"rated_w":1.2,"measured_w":1.2,"level":100,"reason":"","health":"OK"},
    {"id":"fan","name":"12 V DC fan","role":"non-essential","on":true,"rated_w":1.2,"measured_w":1.1,"reason":"","health":"OK"}
  ],
  "presence": {"detected": true, "idle_s": 0.0, "hold_s": 20},
  "wh_total": 0.0214, "wh_saved": 0.0, "relay_switches": 4, "co2_g": 0.0,
  "alerts": [{"level":"info|warn|crit","text":"..."}],
  "decision": "Fan ON: available 4.0 W covers ...",
  "sim_fault": null
}
```

| Field | Meaning |
|---|---|
| `bus_v`, `bus_i`, `bus_p` | INA219 volts, amps, watts on the shared 12 V line (total of LEDs + fan) |
| `scenario` | `SURPLUS`, `BALANCED`, `DEFICIT`, `CRITICAL` (see src/js/engine.js `classify`) |
| `budget_w` | power the energy source can give now. `budget_src`: `DASHBOARD` today, `ESP_NOW` later |
| `relay_on` | true = relay closed = fan powered |
| `loads[].role` | `critical`, `essential` (both wired direct, never switched) or `non-essential` (behind the relay) |
| `loads[].health` | `OK`, `NO_CURRENT` (fan unplugged), `STALL` (fan locked off) |
| `presence` | PIR result. `detected` stays true for `hold_s` seconds after the last motion; `idle_s` = seconds since last motion |
| `sim_fault`, `sim_person` | only the simulator sends it; the real ESP32 omits it |
| `loads[].on` | false when the operator switched an LED off (`reason`: "Off: set by operator") |
| `loads[].level` | LED brightness 0 to 100 (%). Only LED loads have it |

Commands to topic `solarmind/<id>/cmd`: `{"mode":"AUTO|MANUAL"}`, `{"fan":true}`, `{"budget_w":3.5}`, `{"load":"led_ess","on":true}`, `{"load":"led_ess","level":60}`.
