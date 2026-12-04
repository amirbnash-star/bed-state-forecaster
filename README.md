# Bed State Forecaster

**Will there be a bed tonight?** Bed State Forecaster forecasts general & acute (G&A) bed occupancy for the next 7–28 nights. It shows two forecasts side by side: one with **no action** and one **with the operational actions you choose**, such as escalation beds, a discharge push or clearing patients with no criteria to reside.

> **Independent demo using synthetic data.** Not affiliated with or endorsed by the NHS or any trust. Not validated; **not for operational or clinical decisions.**

**Live demo:** https://amirbnash-star.github.io/bed-state-forecaster/

![Forecast screen: bed board, KPI tiles and the action rail](docs/screenshot.png)

<details>
<summary>Dark theme and phone layout</summary>

![Forecast screen in dark theme](docs/screenshot-dark.png)

<img src="docs/screenshot-mobile.png" alt="Bed board on a phone" width="320">

</details>

## What it does

- **Forecast.** Set today's bed state, then add actions and pressures, each with a size, a start night and a number of nights. You get:
  - a bed board, one square per bed, for any night;
  - four KPI tiles;
  - a fan chart of patients needing a bed against open beds;
  - a heat strip of the chance of no free bed;
  - the effect of each action on its own;
  - a copyable bed-meeting brief and a night-by-night table.
- **Calibrate.** Paste or upload daily history (aggregate counts only). The model's demand, discharge and length-of-stay settings are fitted to it.
- **Method.** One card per method: why it is used, how it is applied, and what it gives in the current forecast, with live numbers.
- **Share.** "Copy link" puts the whole scenario in the URL, with the date it was made, so actions keep their calendar dates when the link is opened on a later day. There are also three presets: _Winter weekend crunch_, _Flu surge_ and _Discharge-led recovery_. You can download the table as CSV and the brief as `.txt`.

Simulations run on a small pool of Web Workers. The no-action and with-action forecasts run in parallel, and each action's own effect fills in afterwards. Work for out-of-date inputs is cancelled as soon as you change something. The default forecast (500 simulations × 14 nights) takes about 0.4 s.

Everything runs in your browser. There is no backend, no analytics, no cookies, and no data leaves your device. See [SECURITY.md](SECURITY.md).

## Run it locally

You need Node.js 22 or later.

```sh
npm ci
npm run dev          # http://localhost:5173/bed-state-forecaster/
```

| Command                                                       | What it does                                                                                          |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `npm test`                                                    | Unit tests (Vitest): engine, calibration, CSV parser, share links, exports                            |
| `npm run e2e`                                                 | Playwright smoke test against the production build (run `npx playwright install chromium` once first) |
| `npm run typecheck` / `npm run lint` / `npm run format:check` | Static checks                                                                                         |
| `npm run build`                                               | Production build in `dist/`. Set `BASE_PATH=/` to host at a domain root.                              |

Pushes to `main` deploy to GitHub Pages through `.github/workflows/deploy.yml`. In the repository settings, set **Pages → Source** to **GitHub Actions**.

## Method summary

The engine is a **patient-level Monte Carlo simulation with a daily time step** (Bagust et al. 1999; Harrison et al. 2005; Law 2015). Each simulation tracks every inpatient's remaining days until medically ready, plus a flag for whether they need a supported ("complex") discharge. It also tracks a pool of patients with no criteria to reside (NCTR) and a queue of decision-to-admit patients waiting in ED.

- **Length of stay** is lognormal (Marshall et al. 2005).
- **Patients already in beds** get their remaining stay from the length-biased lognormal (log-mean + σ²) × Uniform(0,1). This is the inspection paradox (Feller 1971).
- **Each night, in order:**
  1. stays shorten; ready simple patients go home with a weekday, Saturday or Sunday probability; ready complex patients join the NCTR pool;
  2. NCTR patients leave at a daily rate;
  3. criteria-led discharge push;
  4. virtual ward step-down;
  5. a share of the ED queue leaves;
  6. emergency arrivals ~ Poisson(mean × day-of-week × per-run demand level × action multipliers), using a normal approximation when λ ≥ 30 and Knuth's method below that (Knuth 1997; Box & Muller 1958);
  7. free beds go to the ED queue first, then new emergencies, then electives;
  8. new patients get lognormal stays.
- **Common random numbers.** Every (run, night, process) has its own seeded mulberry32 stream, so the no-action and with-action forecasts see the same patients. Each action's impact is pressures + that action alone, against pressures only.
- **Calibration** estimates mean admissions and the day-of-week pattern, elective rates and weekend discharge ratios. It gets the average stay from Little's law, W = L/λ (Little 1961). It then fits the emergency stay by bisection, so that the simulated steady state matches mean occupancy.
- **OPEL points** use the 2024–26 acute parameters, Appendix B. Occupancy bands are ≤85 / >85–92 / >92–98 / >98%; NCTR bands are ≤10 / >10–15 / >15–20 / >20%. 92% is the UEC recovery plan ambition.

The engine in `src/engine/` is a line-for-line TypeScript port of the original single-file prototype in `reference/bed-state-prototype.html`. `tests/golden.test.ts` runs the prototype's engine and checks the port gives **bit-identical results** for the same seed.

### Tests that guard the maths

- Same seed gives identical results.
- Counts are never negative.
- Inpatients never exceed open beds unless beds were taken away (a closure, or escalation beds closing).
- Over 500 runs, escalation beds, a discharge push and clearing NCTR each reduce expected ED waiting, and a demand surge increases it.
- With unlimited beds, steady-state inpatients ≈ λW within 5%.
- Calibrating on the example history recovers the emergency stay within ±0.3 days (it gets 4.22–4.26 against a true 4.2).
- 500 runs × 14 nights take under 1 second, both in Node and in the browser's Web Worker.

## Limitations

- **Synthetic data.** Figures are made up until you calibrate.
- **One bed pool.** There are no specialty, sex, side-room or acuity limits, so real pressure starts at lower occupancy than the model shows.
- **Daily time step.** Discharge timing within the day, admission peaks and corridor care are not modelled.
- **Action sizes are your assumptions.** The model shows what that size would do to flow, not whether it is achievable or staffed.
- **Not validated.** Not for operational or clinical decisions. Backtest against your own bed states before relying on it.
- ED waiters leave the queue at a fixed daily rate. Deferred electives are rebooked after the window.

## Calibrate with your own data

1. Prepare a CSV with **one row per day for at least 28 days** (two or more of each weekday). Use **aggregate counts only**, never patient-level or identifiable data:

   ```csv
   date,emergency_admissions,elective_admissions,discharges,occupied_beds,nctr
   2026-10-01,101,18,117,601,86
   ```

   - `date` (YYYY-MM-DD or DD/MM/YYYY) and `emergency_admissions` are required.
   - `elective_admissions`, `discharges`, `occupied_beds` and `nctr` are optional, but `occupied_beds` is needed to fit length of stay.
   - The limit is 2 MB / 5,000 rows. Numbers must be plain non-negative values.

2. Open **Calibrate**, then choose the file or paste it, and press **Calibrate and apply**. Errors name the line to fix.
3. Check the fitted values under **Model settings**. You can adjust any of them by hand.
4. Go back to **Forecast**. The bed state now comes from your last row.

Your data never leaves the browser.

## References

1. Bagust A, Place M, Posnett JW. BMJ 1999;319:155–158 (PMID 10406748).
2. Harrison GW, Shafer A, Mackay M. Health Care Manag Sci 2005;8(4):325–334 (PMID 16379415).
3. Marshall A, Vasilakis C, El-Darzi E. Health Care Manag Sci 2005;8(3):213–220 (PMID 16134434).
4. Little JDC. Operations Research 1961;9(3):383–387.
5. Feller W. An Introduction to Probability Theory and Its Applications, Vol II, 2nd ed, 1971.
6. Law AM. Simulation Modeling and Analysis, 5th ed, 2015.
7. Knuth DE. The Art of Computer Programming, Vol 2, 3rd ed, 1997.
8. Box GEP, Muller ME. Ann Math Stat 1958;29(2):610–611.
9. NHS England. Integrated OPEL framework 2024 to 2026, Appendix B (occupancy bands ≤85 / >85–92 / >92–98 / >98%; NCTR ≤10 / >10–15 / >15–20 / >20%).
10. NHS England. Delivery plan for recovering urgent and emergency care services, January 2023 (92% occupancy ambition).
11. NHS England. Acute discharge situation report.
12. NHS England. Bed availability and occupancy (KH03).

## Credit and licence

Built by **Amirreza Nadimi Shahraki**. MIT licence; see [LICENSE](LICENSE).
