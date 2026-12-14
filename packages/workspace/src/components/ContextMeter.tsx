import { contextUse, CONTEXT_WINDOWS } from '@yapshelf/core/stats';
import { formatNumber } from '../format';

/** "128K", "1M": how a window size is written on the page. */
export function windowLabel(tokens: number): string {
  return tokens >= 1_000_000 ? `${tokens / 1_000_000}M` : `${Math.round(tokens / 1_000)}K`;
}

/**
 * How much of a context window this conversation would fill if you pasted all of it into a new
 * chat. The token count is an estimate, and the label says so.
 */
export function ContextMeter({ tokens, window, onChange }: { tokens: number; window: number; onChange?: (w: number) => void }) {
  const { fraction, level } = contextUse(tokens, window);
  const pct = fraction < 0.001 ? '<0.1' : fraction < 0.1 ? (fraction * 100).toFixed(1) : String(Math.round(fraction * 100));
  return (
    <div className={`ys-meter ys-meter--${level}`}>
      <div className="ys-meter__head">
        <span className="ys-meter__title">Context use</span>
        {onChange ? (
          <label className="ys-meter__window">
            <span className="ys-visually-hidden">Context window size</span>
            <select value={window} onChange={(e) => onChange(Number(e.target.value))}>
              {CONTEXT_WINDOWS.map((w) => (
                <option key={w} value={w}>
                  {windowLabel(w)} window
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <div
        className="ys-meter__bar"
        role="meter"
        aria-label="Share of the context window this conversation fills"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, Math.round(fraction * 100))}
        aria-valuetext={`${pct} percent of a ${windowLabel(window)} window`}
      >
        <span style={{ width: `${Math.min(100, fraction * 100)}%` }} />
      </div>
      <p className="ys-meter__text">
        ≈ {formatNumber(tokens)} tokens, {pct}% of {windowLabel(window)}
        {level === 'full' ? '. Too long to paste whole.' : level === 'high' ? '. Close to the limit.' : ''}
      </p>
      <p className="ys-meter__note">Estimated. Real counts differ by model.</p>
    </div>
  );
}
