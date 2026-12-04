import { useRef, useState, memo } from 'react';
import { copyText } from '../lib/clipboard';
import { downloadText } from '../lib/export';

export const Brief = memo(function Brief({ text, filename }: { text: string; filename: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [msg, setMsg] = useState('');
  const copy = async () => {
    if (await copyText(text)) setMsg('Copied');
    else {
      ref.current?.focus();
      ref.current?.select();
      setMsg('Press Ctrl+C to copy');
    }
    window.setTimeout(() => setMsg(''), 2500);
  };
  return (
    <section className="card" aria-labelledby="h-brief">
      <div className="card-head">
        <div>
          <h2 id="h-brief">Bed meeting brief</h2>
          <p>Plain-text summary to paste into a site report or chat.</p>
        </div>
        <div className="row">
          <span className="copy-msg" aria-live="polite">
            {msg}
          </span>
          <button
            className="btn"
            type="button"
            onClick={() => downloadText(filename, text + '\n', 'text/plain')}
          >
            Download .txt
          </button>
          <button className="btn primary" type="button" onClick={copy}>
            Copy brief
          </button>
        </div>
      </div>
      <textarea ref={ref} className="brief" readOnly aria-labelledby="h-brief" value={text} />
    </section>
  );
});
