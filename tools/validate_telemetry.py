#!/usr/bin/env python3
"""SolarMind telemetry validator (data contract v2).
Usage:
  python validate_telemetry.py examples/01_normal_surplus.json        # one JSON file
  python validate_telemetry.py serial_log.txt                         # any text file: every line that starts with { is checked
  type serial_log.txt | python validate_telemetry.py -                # from stdin (Windows)  /  cat ... | on Linux/Mac
Exit code 0 = every message matches the contract, 1 = at least one problem.
Only the Python standard library is used."""
import json, sys

SCEN = {"SURPLUS", "BALANCED", "DEFICIT", "CRITICAL"}
LOADS = [("led_crit", "LED module 1", "critical"), ("led_ess", "LED module 2", "essential"), ("fan", "12 V DC fan", "non-essential")]
HEALTH = {"OK", "NO_CURRENT", "STALL"}
num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)

def check(m):
    e = []
    def need(k, typ, where=m, name=""):
        if k not in where: e.append(f"missing key '{name}{k}'"); return False
        ok = typ(where[k]) if callable(typ) and typ in (num,) else isinstance(where[k], typ)
        if not ok: e.append(f"'{name}{k}' has wrong type ({type(where[k]).__name__})")
        return ok
    for k in ("ts",): need(k, int)
    need("mode", str); need("scenario", str); need("sensor_ok", bool)
    for k in ("bus_v", "bus_i", "bus_p", "budget_w", "wh_total", "wh_saved", "co2_g"): need(k, num)
    need("budget_src", str); need("relay_on", bool); need("relay_switches", int); need("decision", str)
    need("loads", list); need("alerts", list); need("presence", dict)
    if e: return e
    if m["mode"] not in ("AUTO", "MANUAL"): e.append("mode must be AUTO or MANUAL")
    if m["scenario"] not in SCEN: e.append(f"scenario must be one of {sorted(SCEN)}")
    if m["budget_src"] not in ("DASHBOARD", "ESP_NOW"): e.append("budget_src must be DASHBOARD or ESP_NOW")
    if not (0 <= m["budget_w"] <= 6): e.append("budget_w must be 0..6")
    for k in ("sim_fault", "sim_person"):
        if k in m: e.append(f"'{k}' is simulator-only: the real ESP32 must NOT send it")
    # loads
    L = m["loads"]
    if len(L) != 3: e.append("loads must have exactly 3 entries: led_crit, led_ess, fan (in this order)"); return e
    for ld, (i, n, r) in zip(L, LOADS):
        w = f"loads[{i}]."
        if ld.get("id") != i: e.append(f"{w}id must be '{i}' (order: led_crit, led_ess, fan)"); continue
        if ld.get("name") != n: e.append(f"{w}name must be exactly '{n}'")
        if ld.get("role") != r: e.append(f"{w}role must be '{r}'")
        need("on", bool, ld, w); need("rated_w", num, ld, w); need("measured_w", num, ld, w); need("reason", str, ld, w); need("health", str, ld, w)
        if ld.get("health") not in HEALTH: e.append(f"{w}health must be one of {sorted(HEALTH)}")
        if i == "fan":
            if "level" in ld: e.append("fan must NOT have 'level' (relay is on/off only)")
            if ld.get("on") != m["relay_on"]: e.append("fan.on must equal relay_on")
        else:
            if not (isinstance(ld.get("level"), int) and 0 <= ld["level"] <= 100): e.append(f"{w}level must be an integer 0..100")
            if ld.get("health") != "OK": e.append(f"{w}health must be 'OK'")
            if ld.get("on") is False and ld.get("measured_w", 0) != 0: e.append(f"{w}measured_w must be 0 when off")
    # presence
    p = m["presence"]
    need("detected", bool, p, "presence."); need("idle_s", num, p, "presence."); need("hold_s", num, p, "presence.")
    if p.get("hold_s") != 20: e.append("presence.hold_s must be 20")
    # alerts
    for a in m["alerts"]:
        if not (isinstance(a, dict) and a.get("level") in ("info", "warn", "crit") and isinstance(a.get("text"), str)):
            e.append("each alert must be {\"level\":\"info|warn|crit\",\"text\":\"...\"}"); break
    # physics / consistency
    if m["sensor_ok"]:
        if abs(m["bus_p"] - m["bus_v"] * m["bus_i"]) > 0.03 * max(m["bus_p"], 0.1) + 0.03: e.append("bus_p should equal bus_v * bus_i")
        tot = sum(l.get("measured_w", 0) for l in L)
        if abs(tot - m["bus_p"]) > 0.25: e.append(f"sum of loads[].measured_w ({tot:.2f}) should be close to bus_p ({m['bus_p']:.2f})")
        if not (5 < m["bus_v"] < 20): e.append(f"bus_v {m['bus_v']} looks wrong for a 12 V system (check INA219 wiring/units)")
    else:
        if (m["bus_v"], m["bus_i"], m["bus_p"]) != (0, 0, 0): e.append("when sensor_ok is false, bus_v, bus_i and bus_p must be 0")
    if m["relay_on"] is False and L[2].get("measured_w", 0) != 0: e.append("fan.measured_w must be 0 when the relay is off")
    return e

def messages(src):
    text = sys.stdin.read() if src == "-" else open(src, encoding="utf-8", errors="replace").read()
    t = text.strip()
    if t.startswith("{") and t.endswith("}"):
        try: yield 1, json.loads(t); return
        except json.JSONDecodeError: pass
    for n, line in enumerate(text.splitlines(), 1):
        s = line.strip()
        if s.startswith("{"):
            try: yield n, json.loads(s)
            except json.JSONDecodeError as ex: yield n, ex

def main():
    if len(sys.argv) < 2: print(__doc__); return 2
    bad = total = 0
    for src in sys.argv[1:]:
        for n, m in messages(src):
            total += 1
            errs = [f"not valid JSON: {m}"] if isinstance(m, Exception) else check(m)
            if errs:
                bad += 1; print(f"FAIL {src} (message/line {n})"); [print("   -", x) for x in errs]
            else: print(f"PASS {src} (message/line {n})")
    if total == 0: print("No JSON message found."); return 1
    print(f"\n{total - bad}/{total} messages match the SolarMind data contract v2")
    return 1 if bad else 0
sys.exit(main())
