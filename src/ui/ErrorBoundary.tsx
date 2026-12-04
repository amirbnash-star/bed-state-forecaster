import { Component, type ReactNode } from 'react';
import { STORE_KEY } from '../state/store';

interface State {
  failed: boolean;
}

/** Last line of defence: a readable page with a way out instead of a blank screen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="wrap">
        <div className="card notice error" role="alert" style={{ maxWidth: 640 }}>
          <h2 style={{ marginBottom: 8 }}>Something went wrong</h2>
          <p>
            The page hit an unexpected error. Your inputs are only stored in this browser. Reload to try
            again, or reset the saved settings if the problem keeps coming back.
          </p>
          <div className="row">
            <button type="button" className="btn primary" onClick={() => window.location.reload()}>
              Reload
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                try {
                  localStorage.removeItem(STORE_KEY);
                } catch {
                  /* ignore */
                }
                window.location.hash = '';
                window.location.reload();
              }}
            >
              Reset saved settings and reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
