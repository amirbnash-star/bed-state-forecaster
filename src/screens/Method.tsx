import { IMPACT_RUNS, type ScenarioInput, type ScenarioResult } from '../engine/scenario';
import { lognormParams } from '../engine/sim';
import { fmt0, fmt1, pctTxt } from '../lib/format';
import { opelNctr, opelOcc } from '../lib/opel';
import { LIMITATIONS, REFERENCES } from '../lib/references';
import type { AppState } from '../state/store';

interface Card {
  t: string;
  why: string;
  how: string;
  live: string;
  cite: string;
}

function cards(state: AppState, res: ScenarioResult, used: ScenarioInput): Card[] {
  const p = used.params;
  const H = res.base.days.length;
  const d7 = Math.min(7, H) - 1;
  const E = lognormParams(p.losEmerg, p.losCV);
  const medStay = Math.exp(E.mu);
  const p90Stay = Math.exp(E.mu + 1.2816 * E.s);
  const residMean = (p.losEmerg * (1 + p.losCV * p.losCV)) / 2;
  const lamTot = res.base.days.reduce((s, d) => s + d.admitted, 0) / H;
  const Lmean = res.base.days.reduce((s, d) => s + d.inpatients.p50, 0) / H;
  const W = Lmean / Math.max(1e-9, lamTot);
  const bandW = res.withA.days[d7]!.demand.p90 - res.withA.days[d7]!.demand.p10;
  const mon = p.emergMean * p.dow[0]!;
  const sat = p.emergMean * p.dow[5]!;
  const nctrShare = p.occupied ? p.nctrNow / p.occupied : 0;
  const open = p.coreBeds + p.escalationOpen;
  const occNow = open ? p.occupied / open : 0;
  return [
    {
      t: 'Patient-level Monte Carlo simulation',
      why: 'Near capacity, crises come from chance clusters of admissions and long stays. An average forecast hides them; simulation shows how often they happen.',
      how: `Each simulation tracks every patient night by night for ${H} nights. The forecast repeats this ${used.runs} times and reports the median, the 10th–90th percentile band and the share of simulations with no free bed. Each night runs in a fixed order: stays shorten and ready patients leave, the NCTR pool empties, discharge push and virtual ward step-down act, some ED waiters leave, new emergencies arrive, and free beds go to ED first, then new emergencies, then electives.`,
      live: `On night ${d7 + 1} the 80% band spans ${fmt0(bandW)} beds. With no action, average occupancy is ${pctTxt(res.base.summary.meanOcc)} and ${fmt1(res.base.summary.nightsNoBed)} nights are expected with no free bed.`,
      cite: 'Bagust, Place & Posnett (1999); Harrison, Shafer & Mackay (2005); Law (2015).',
    },
    {
      t: 'Lognormal length of stay',
      why: 'Hospital stays are right-skewed: most patients stay a few days, a few stay weeks. A single average would understate how long beds stay blocked.',
      how: `Time to medically ready is drawn from a lognormal with the mean and coefficient of variation in Model settings (emergency mean ${fmt1(p.losEmerg)} days, CV ${p.losCV}).`,
      live: `Emergency stays: median ${fmt1(medStay)} days, 1 in 10 longer than ${fmt1(p90Stay)} days.`,
      cite: 'Marshall, Vasilakis & El-Darzi (2005).',
    },
    {
      t: 'Remaining stay of patients already in beds',
      why: 'Patients in a bed today are a length-biased sample: long stayers are more likely to be there when you count. Treating them like new admissions would release beds too fast.',
      how: 'Their full stay is drawn from the length-biased lognormal (log-mean shifted by σ²), and a uniform share of it is taken as already used.',
      live: `Mean remaining stay of current patients ≈ ${fmt1(residMean)} days, against ${fmt1(p.losEmerg)} days for a new emergency admission.`,
      cite: 'Feller (1971), inspection paradox in renewal processes.',
    },
    {
      t: "Little's law",
      why: 'Average occupancy, admissions per day and average stay are tied together. This is the check that the model and your history describe the same hospital.',
      how: 'Calibration uses L = λW on your history to get the average stay, then tunes the emergency stay by bisection so the simulated long-run occupancy matches L.',
      live: `In the no-action forecast λ ≈ ${fmt1(lamTot)} admissions a day and L ≈ ${fmt0(Lmean)} inpatients, so W ≈ ${fmt1(W)} days in hospital, including waits for discharge.`,
      cite: 'Little (1961).',
    },
    {
      t: 'Poisson arrivals with weekday pattern',
      why: 'Emergency admissions are many independent decisions, so day-to-day counts vary like a Poisson process. Mondays run higher than weekends.',
      how: `Each night's emergency admissions are Poisson with mean = daily average × day-of-week factor × a per-simulation demand level (${Math.round(p.demandCV * 100)}% uncertainty) × any surge or avoidance. Means of 30 or more use the normal approximation; smaller means use Knuth's method; normal draws use the Box–Muller transform.`,
      live: `Expected emergency admissions: Monday ${fmt0(mon)}, Saturday ${fmt0(sat)}.`,
      cite: 'Law (2015); Knuth (1997); Box & Muller (1958).',
    },
    {
      t: 'Discharge flow and no-criteria-to-reside pool',
      why: 'In English hospitals fewer patients go home at weekends, and medically fit patients needing support wait for onward care. Both drive Monday bed crunches.',
      how: `Ready patients needing no support go home with a daily chance that depends on the day (weekday ${Math.round(p.dischargeWeekday * 100)}%, Saturday ${Math.round(p.dischargeSat * 100)}%, Sunday ${Math.round(p.dischargeSun * 100)}%). ${Math.round(p.complexEmerg * 100)}% of emergency patients join the NCTR pool instead, which empties at ${Math.round(p.nctrRateWeekday * 100)}% a weekday.`,
      live: `${fmt0(p.nctrNow)} patients (${pctTxt(nctrShare)}) currently have no criteria to reside.`,
      cite: 'NHS England acute discharge situation report (definitions of NCTR).',
    },
    {
      t: 'OPEL bed occupancy and NCTR scores',
      why: 'Site teams escalate using OPEL. Scoring the forecast on the same bands makes it read like the morning bed meeting.',
      how: 'Occupancy points: ≤85% 0, >85–92% 1, >92–98% 2, >98% 3. NCTR points: ≤10% 0, >10–15% 1, >15–20% 2, >20% 3. These are 2 of the 9 acute parameters, so the app never shows a full OPEL level.',
      live: `Now: occupancy ${pctTxt(occNow)} scores ${opelOcc(occNow)}, NCTR ${pctTxt(nctrShare)} scores ${opelNctr(nctrShare)}.`,
      cite: 'NHS England (2024) Integrated OPEL framework 2024 to 2026, Appendix B.',
    },
    {
      t: 'Occupancy reference points',
      why: 'Two thresholds frame the forecast: the occupancy above which bed crises become frequent, and the national ambition for G&A occupancy.',
      how: 'Average occupancy and nights above 92% are reported for each scenario; 85% marks the boundary of OPEL occupancy points.',
      live: `With actions, ${fmt1(res.withA.summary.daysOver92)} of ${H} nights are expected above 92% (no action: ${fmt1(res.base.summary.daysOver92)}).`,
      cite: 'Bagust et al. (1999) for 85%; NHS England (2023) UEC recovery plan for 92%.',
    },
    {
      t: 'Common random numbers',
      why: 'Comparing two noisy simulations can show differences that are only noise. Using the same random draws in each scenario isolates the effect of the actions.',
      how: 'Every simulation, night and process (discharges, NCTR, action selection, arrivals, stays) has its own seeded mulberry32 stream, so the no-action and with-action runs see the same patients and arrivals. Each action’s impact is pressures plus that action alone, against pressures only.',
      live: `Seed ${state.seed}. Action effects in "What each action buys you" use ${Math.min(used.runs, IMPACT_RUNS)} paired simulations each.`,
      cite: 'Law (2015), variance reduction; mulberry32 generator (T. Ettinger, public domain).',
    },
  ];
}

export function Method({
  state,
  sim,
}: {
  state: AppState;
  sim: { result: ScenarioResult | null; input: ScenarioInput | null };
  today: Date;
}) {
  const res = sim.result;
  const used = sim.input;
  return (
    <div className="wrap" id="main-content" tabIndex={-1}>
      <section className="card prose" style={{ marginBottom: 16, maxWidth: 'none' }}>
        <h2 style={{ marginBottom: 8 }}>How the forecast works</h2>
        <p>
          Every simulation follows each patient night by night. Patients arrive, receive care until they are
          medically ready, then either go home or wait for supported discharge. Actions change that flow;
          pressures add demand or remove beds. Running hundreds of simulations turns the uncertainty in
          arrivals and stays into a range and a probability. Each card below says why a method is used, how it
          is applied here and what it gives in the current forecast.
        </p>
      </section>
      {res && used ? (
        <div className="methods">
          {cards(state, res, used).map((c) => (
            <article className="card method" key={c.t}>
              <h3>{c.t}</h3>
              <dl>
                <dt>Why</dt>
                <dd>{c.why}</dd>
                <dt>How</dt>
                <dd>{c.how}</dd>
                <dt>In this forecast</dt>
                <dd className="live">{c.live}</dd>
              </dl>
              <div className="cite">{c.cite}</div>
            </article>
          ))}
        </div>
      ) : (
        <p className="empty">Running simulations…</p>
      )}
      <div className="two" style={{ marginTop: 16 }}>
        <section className="card" aria-labelledby="h-lim">
          <h2 id="h-lim" style={{ marginBottom: 10 }}>
            Assumptions and limits
          </h2>
          <ul className="lim">
            {LIMITATIONS.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </section>
        <section className="card" aria-labelledby="h-refs">
          <h2 id="h-refs" style={{ marginBottom: 10 }}>
            References
          </h2>
          <ol className="refs">
            {REFERENCES.map(([t, u]) => (
              <li key={t}>
                {t}
                {u ? (
                  <>
                    {' '}
                    <a href={u} target="_blank" rel="noopener noreferrer">
                      Link<span className="sr"> (opens in a new tab)</span>
                    </a>
                  </>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
