#!/usr/bin/env python3
"""SolarMind AI: solar power forecast and anomaly detection (linear regression, numpy only).

What it does
  1. Builds 30 days of panel history (every 15 minutes), simulated with a clear-sky curve,
     cloud cover and temperature. Replace simulate_days() with real logs when you have them.
  2. Trains a linear regression:  watts = a + b*clear_sky + c*cloud + d*temp + e*(clear_sky*cloud)
     and reports its accuracy on days it never saw (MAE and R^2).
  3. Forecasts the next 6 hours with a +/- band from the training error.
  4. Flags anomalies: readings far below what the model expects for that time (shade, dust, fault).
  5. Writes ai_service/forecast_output.json. build.py inlines it, so the dashboard shows it offline.

Run:  python ai_service/forecast.py
"""
import json, math, os
from datetime import datetime, timedelta
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'forecast_output.json')
P_MAX = 6.0          # watts at full sun: same as the dashboard's maximum budget (config.js)
STEP_MIN = 15        # one sample every 15 minutes
rng = np.random.default_rng(7)

def clear_sky(hour):
    """Clear-sky output (0 to 1) for a clock hour: sunrise 06:00, sunset 18:00."""
    return np.clip(np.sin(np.pi * (hour - 6) / 12), 0, None)

def simulate_days(n_days=30, start=datetime(2026, 11, 1)):
    rows = []
    cloud = 0.3
    for d in range(n_days):
        day = start + timedelta(days=d)
        cloud = float(np.clip(0.6 * cloud + 0.4 * rng.random(), 0, 1))   # weather persists day to day
        for k in range(0, 24 * 60, STEP_MIN):
            t = day + timedelta(minutes=k)
            h = t.hour + t.minute / 60
            c = float(np.clip(cloud + 0.1 * rng.standard_normal(), 0, 1))
            temp = 25 + 6 * math.sin(math.pi * (h - 8) / 12) + rng.standard_normal()
            cs = float(clear_sky(h))
            watts = P_MAX * cs * (1 - 0.7 * c) * (1 - 0.004 * (temp - 25)) + 0.05 * rng.standard_normal()
            rows.append((t, h, cs, c, temp, max(0.0, watts)))
    return rows

def features(cs, c, temp):
    cs, c, temp = map(np.asarray, (cs, c, temp))
    return np.column_stack([np.ones_like(cs), cs, c, temp, cs * c])

def metrics(y, yhat):
    mae = float(np.mean(np.abs(y - yhat)))
    ss_res = float(np.sum((y - yhat) ** 2)); ss_tot = float(np.sum((y - y.mean()) ** 2))
    return mae, 1 - ss_res / ss_tot

def main():
    rows = simulate_days()
    days = sorted({r[0].date() for r in rows})
    test_days = set(days[-6:])                        # last 6 days are never used for training
    train = [r for r in rows if r[0].date() not in test_days]
    test = [r for r in rows if r[0].date() in test_days]

    def arr(rs):
        return (np.array([r[2] for r in rs]), np.array([r[3] for r in rs]),
                np.array([r[4] for r in rs]), np.array([r[5] for r in rs]))
    cs_tr, c_tr, t_tr, y_tr = arr(train); cs_te, c_te, t_te, y_te = arr(test)
    coef, *_ = np.linalg.lstsq(features(cs_tr, c_tr, t_tr), y_tr, rcond=None)
    pred_te = features(cs_te, c_te, t_te) @ coef
    mae, r2 = metrics(y_te, pred_te)
    resid_sd = float(np.std(y_tr - features(cs_tr, c_tr, t_tr) @ coef))

    # ---- demo day (last day): with a shade event between 11:00 and 12:00 ----
    today = max(test_days)
    day_rows = [r for r in rows if r[0].date() == today]
    actual = []
    for r in day_rows:
        shaded = 11.0 <= r[1] < 12.0
        actual.append((r[0], r[1], r[2], r[3], r[4], r[5] * (0.35 if shaded else 1.0)))
    expected = [float((features([a[2]], [a[3]], [a[4]]) @ coef)[0]) for a in actual]

    anomalies = []
    for (t, h, cs, c, temp, w), e in zip(actual, expected):
        if e > 1.0 and w < e - 3 * resid_sd:
            anomalies.append({'time': f'{t:%H:%M}', 'actual': round(w, 2), 'expected': round(e, 2),
                              'text': f'{t:%H:%M}: output {w:.1f} W, expected about {e:.1f} W. Possible shade, dust or a fault.'})
    anomalies = anomalies[:4]

    # ---- forecast: next 6 hours from 09:00 on the demo day ----
    base = datetime.combine(today, datetime.min.time()) + timedelta(hours=9)
    next_rows = []
    cloud_fc = 0.25                                   # assumed cloud cover from a weather forecast
    for k in range(0, 6 * 60, 60):
        t = base + timedelta(minutes=k)
        h = t.hour + t.minute / 60
        temp = 25 + 6 * math.sin(math.pi * (h - 8) / 12)
        w = float((features([float(clear_sky(h))], [cloud_fc], [temp]) @ coef)[0])
        next_rows.append({'time': f'{t:%H:%M}', 'watts': round(max(0.0, w), 2),
                          'low': round(max(0.0, w - 2 * resid_sd), 2), 'high': round(max(0.0, w + 2 * resid_sd), 2)})

    # hourly actual vs expected for the chart (one point per hour)
    hourly = [{'time': f'{a[0]:%H:%M}', 'watts': round(a[5], 2), 'expected': round(e, 2)}
              for a, e in zip(actual, expected) if a[0].minute == 0]

    out = {
        'generated': datetime.now().strftime('%Y-%m-%d %H:%M'),
        'model': 'linear regression: clear-sky, cloud, temperature, cloud x clear-sky',
        'data': 'simulated: 30 days every 15 minutes. Replace with real panel logs.',
        'metrics': {'mae_w': round(mae, 3), 'r2': round(r2, 3), 'train_samples': len(train), 'test_samples': len(test)},
        'demo_day': f'{today:%Y-%m-%d}',
        'next_6h': next_rows,
        'today_hourly': hourly,
        'anomalies': anomalies,
    }
    with open(OUT, 'w') as f: json.dump(out, f, indent=1)
    print(f"MAE {mae:.3f} W, R^2 {r2:.3f} on {len(test)} unseen samples")
    print(f"Anomalies on the demo day: {len(anomalies)}")
    print(f"Wrote {OUT}")

if __name__ == '__main__':
    main()
