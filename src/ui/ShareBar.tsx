import { useState } from 'react';
import { encodeScenario, shareUrl } from '../state/share';
import { toScenarioData, type AppState } from '../state/store';
import { copyText } from '../lib/clipboard';
import { isoDate } from '../lib/format';

export function ShareBar({ state, today }: { state: AppState; today: Date }) {
  const [msg, setMsg] = useState('');
  const [link, setLink] = useState('');
  const copy = async () => {
    const url = shareUrl(window.location.href, await encodeScenario(toScenarioData(state), isoDate(today)));
    if (await copyText(url)) {
      setLink('');
      setMsg('Link copied. It holds your inputs and actions; nothing is stored on a server.');
    } else {
      setLink(url);
      setMsg('Copy the link below.');
    }
    window.setTimeout(() => setMsg(''), 4000);
  };
  return (
    <div className="row" style={{ justifyContent: 'flex-end' }}>
      <span className="copy-msg" aria-live="polite">
        {msg}
      </span>
      <button type="button" className="btn primary" onClick={copy}>
        Copy link to this scenario
      </button>
      {link && (
        <input
          className="brief"
          style={{ minHeight: 0 }}
          readOnly
          value={link}
          aria-label="Scenario link"
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  );
}
