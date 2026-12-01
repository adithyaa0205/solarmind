# Components and wiring (prototype)

| Part | Job in SolarMind | Notes |
|---|---|---|
| ESP32 dev board | Reads INA219, decides, drives relay, talks Wi-Fi/MQTT | 3.3 V logic |
| INA219 | Measures volts, amps, watts of the whole 12 V load | I2C. 0.1 ohm shunt, max 3.2 A, bus max 26 V |
| 1-channel relay | Switches the non-essential load (fan) | Use a module that works with 3.3 V logic |
| 12 V DC fan SX3010HB1 | Non-essential load (12 V, 0.10 A, about 1.2 W) | Brushless: polarity matters (red +, black -) |
| 12 V DC adapter | Powers the demo loads | Needs a barrel-jack or screw-terminal adapter to reach the breadboard |
| Perf board + wire | Permanent wiring (replaces breadboard); soldered by a shop | Use female headers for ESP32, INA219 and relay so they can be removed; screw terminals for 12 V |
| PIR motion sensor HC-SR501 | Presence: fan runs only if someone is near | 5 V supply, 3.3 V output (safe for ESP32 pin). Output to GPIO 27 |
| 12 V waterproof 5730 LED modules (pack of 20, 3 chips each) | Critical and essential loads (1 module each to start) | Constant-voltage 12 V: no resistor needed. Parallel wiring, so you can cut between modules. Check the + / - marks. |

## Three tiers, one relay (fan) + 2 MOSFETs (LED modules)
- Critical LED module: always powered by the auto rules (never shed). The operator can switch/dim it from the dashboard through its MOSFET.
- Essential LED module: same as critical (never shed by the auto rules; operator can switch/dim it).
- Non-essential (fan): behind the relay. The ESP32 switches it off first when energy is short.

## Wiring (suggested pins, change in firmware if needed)
- INA219 VCC to 3.3 V, GND to GND, SDA to GPIO 21, SCL to GPIO 22.
- Adapter + to INA219 VIN+; INA219 VIN- to the + rail feeding both LED modules and the relay COM.
- Relay NO to fan +. Fan - to adapter -. LED - goes to its MOSFET drain (see below). Relay IN to GPIO 26, relay VCC/GND per its label.
- Share GND between ESP32, relay module and adapter.

## On/off and brightness for the LED modules (PWM)
The relay is used for the fan, so each LED module gets its own MOSFET. The same part switches it on and off and dims it by pulsing (PWM).
| Part | Job |
|---|---|
| 2 x logic-level N-MOSFET (IRLZ44N or IRLB8721) | One per LED module. Avoid IRF520 modules: they do not turn fully on at 3.3 V |
| 2 x 220 ohm + 2 x 10 k ohm | 220 ohm in series with each gate, 10 k from gate to GND (keeps the LED off while the ESP32 boots) |
- Wiring per LED: +12 V to LED +; LED - to MOSFET drain; source to GND; gate to GPIO 25 (critical) or GPIO 33 (essential) through 220 ohm.
- PWM at 20 kHz so you see no flicker. Set the INA219 to 128-sample averaging so the power reading is stable while dimming.
- The fan stays on the relay (ON/OFF only).

## PIR wiring
- PIR VCC to ESP32 VIN/5V, GND to GND, OUT to GPIO 27. Wait about 60 s after power-up (it calibrates).
- Set the two pots: sensitivity (range) and time delay (shortest); the software adds its own 20 s hold.

## Check before powering on
1. Relay module: coil voltage (3.3 V or 5 V) and whether it is active-LOW or active-HIGH. Firmware must match.
2. Adapter polarity and rating (amps) must be above the total load. All LED + fan is only about 0.3 A.
3. Measure each LED module's real watts, then update `LOADS` in `dashboard/js/config.js`.

## LED modules (the 20-module pack)
- Each module is 3 SMD 5730 chips with its own two wires, built for 12 V. Connect each between +12 V and GND; never in series.
- Start with 1 module per tier (critical, essential). Measure each with the INA219 and write the real watts in `LOADS` (`js/config.js`). Need it brighter? Add a second module in parallel and double `rated_w`.
- Whole pack at full brightness could reach about 1 to 2 A, so only wire what you need. The 3rd spare module can sit beside the fan behind the relay if you want a brighter non-essential load (then add its watts to the fan's `rated_w`).
- Mark polarity with a marker pen before soldering. Reverse polarity just means it will not light.
