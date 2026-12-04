import { useState, type Dispatch } from 'react';
import type { ScenarioInput, ScenarioResult } from '../engine/scenario';
import { fmt0, isoDate } from '../lib/format';
import { buildBrief } from '../lib/text';
import type { AppState, Msg } from '../state/store';
import { BedBoard } from '../ui/BedBoard';
import { riskiestNight, type Scen } from '../lib/board';
import { Brief } from '../ui/Brief';
import { FanChart } from '../ui/FanChart';
import { ImpactBars } from '../ui/ImpactBars';
import { Kpis } from '../ui/Kpis';
import { NightTable } from '../ui/NightTable';
import { Rail } from '../ui/Rail';
import { RiskStrip } from '../ui/RiskStrip';
import { ShareBar } from '../ui/ShareBar';

interface Props {
  state: AppState;
  dispatch: Dispatch<Msg>;
  today: Date;
  sim: { result: ScenarioResult | null; input: ScenarioInput | null; busy: boolean; error: string | null };
}

export function Forecast({ state, dispatch, today, sim }: Props) {
  const [boardDay, setBoardDay] = useState<number | null>(null);
  const [boardScen, setBoardScen] = useState<Scen>('act');
  const [tblScen, setTblScen] = useState<Scen>('act');
  const res = sim.result;
  const used = sim.input;

  const busyText =
    sim.error && !sim.busy
      ? 'Forecast not updated (see message)'
      : sim.busy || !res
        ? 'Updating…'
        : res.impactsPending
          ? `${fmt0(used?.runs ?? 0)} simulations · working out each action’s effect…`
          : `${fmt0(used?.runs ?? 0)} simulations · ${Math.round(res.ms)} ms`;

  let main =
    sim.error && !sim.busy ? null : (
      <div className="card" aria-busy="true">
        <p className="empty">Running simulations…</p>
      </div>
    );
  if (res && used) {
    // Draw from the inputs that produced this result, so charts never mix old results with new settings.
    const H = res.base.days.length;
    const auto = boardDay == null || boardDay > H;
    const day = auto ? riskiestNight(res) : boardDay;
    const brief = buildBrief({
      res,
      params: used.params,
      site: state.site,
      horizon: H,
      runs: used.runs,
      today,
    });
    main = (
      <>
        <BedBoard
          res={res}
          params={used.params}
          day={day}
          autoPicked={auto}
          scen={boardScen}
          horizon={H}
          today={today}
          onDay={setBoardDay}
          onScen={setBoardScen}
        />
        <Kpis res={res} horizon={H} />
        <FanChart
          res={res}
          params={used.params}
          horizon={H}
          today={today}
          selected={day}
          onSelect={setBoardDay}
        />
        <RiskStrip res={res} horizon={H} today={today} selected={day} onSelect={setBoardDay} />
        <ImpactBars res={res} horizon={H} today={today} />
        <Brief text={brief} filename={`bed-meeting-brief-${isoDate(today)}.txt`} />
        <NightTable
          withA={res.withA}
          base={res.base}
          scen={tblScen}
          onScen={setTblScen}
          filename={`bed-state-forecast-${isoDate(today)}.csv`}
        />
      </>
    );
  }

  return (
    <div className="wrap">
      <div className="grid">
        <Rail
          state={state}
          dispatch={dispatch}
          today={today}
          busyText={busyText}
          msBase={sim.busy ? undefined : res?.msBase}
        />
        <div className="main" id="main-content" tabIndex={-1} aria-busy={sim.busy}>
          <ShareBar state={state} today={today} />
          {sim.error && !sim.busy && (
            <div className="notice error" role="alert">
              <b>The forecast was not updated.</b> {sim.error}
              {res ? ' The charts below still show the last forecast that ran.' : ''}
            </div>
          )}
          {main}
        </div>
      </div>
    </div>
  );
}
