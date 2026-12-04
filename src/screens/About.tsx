export function About() {
  return (
    <div className="wrap" id="main-content" tabIndex={-1}>
      <div className="about">
        <section className="card">
          <div className="eyebrow">In 30 seconds</div>
          <h2 style={{ fontSize: 30, margin: '4px 0 10px' }}>Will there be a bed tonight?</h2>
          <p className="lead">
            Every morning a hospital site team asks how full the wards will be over the coming days, and what
            would help. This tool answers with a forecast rather than a guess.
          </p>
          <ol>
            <li>
              <b>Start from today.</b> Enter how many beds are open, how many patients are in them, how many
              are medically fit but waiting to leave, and how many are waiting in A&amp;E for a bed.
            </li>
            <li>
              <b>Imagine the next few weeks hundreds of times.</b> The tool plays out each night with patients
              arriving and leaving at realistic, random rates. Some nights are quiet, some are busy, just like
              real life.
            </li>
            <li>
              <b>Compare two futures.</b> One where nothing changes, and one with the actions you choose, such
              as opening extra beds or speeding up discharges. Both futures see exactly the same patients, so
              any difference comes from your actions.
            </li>
            <li>
              <b>Read the answer.</b> How likely it is that a patient will be stuck in A&amp;E with no bed, on
              which nights, and how much each action helps.
            </li>
          </ol>
        </section>

        <section className="card" aria-labelledby="h-disc">
          <h2 id="h-disc" style={{ marginBottom: 8 }}>
            Synthetic demo data
          </h2>
          <p>
            This is an independent demonstration. The hospital, its beds and its patients are made up: every
            figure you see on first opening is synthetic. It is not affiliated with, endorsed by or using data
            from the NHS or any trust.
          </p>
          <p>
            The model is not validated and must not be used for operational or clinical decisions. It treats
            all beds as one pool, works one day at a time, and relies on the size you give each action.
          </p>
        </section>

        <section className="card" aria-labelledby="h-priv">
          <h2 id="h-priv" style={{ marginBottom: 8 }}>
            Your data stays with you
          </h2>
          <p>
            Everything runs in your browser. There is no server, no account, no analytics and no cookies. Your
            inputs are remembered on this device only (browser local storage) so the page opens where you left
            it. A shared link carries the scenario inside the link itself.
          </p>
        </section>

        <section className="card" aria-labelledby="h-credit">
          <h2 id="h-credit" style={{ marginBottom: 8 }}>
            Credit
          </h2>
          <p>
            Designed and built by <b>Amirreza Nadimi Shahraki</b>. Open source under the MIT licence. Methods
            and references are on the <a href="#/method">Method</a> page.
          </p>
        </section>
      </div>
    </div>
  );
}
