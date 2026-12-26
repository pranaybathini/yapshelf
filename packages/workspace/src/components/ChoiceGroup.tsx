import { useId } from 'react';

export interface Choice<T extends string> {
  value: T;
  label: string;
  hint?: string;
  /** Font family for the label, so a font option shows in its own typeface. */
  sample?: string;
}

/** One question with a few answers, shown as chips or as cards with a line of explanation. */
export function ChoiceGroup<T extends string>({
  legend,
  description,
  value,
  options,
  onChange,
  variant = 'chips',
  disabled,
}: {
  legend: string;
  description?: string;
  value: T;
  options: readonly Choice<T>[];
  onChange: (v: T) => void;
  variant?: 'chips' | 'cards';
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="ys-fieldset ys-appearance__group" disabled={disabled}>
      <legend className="ys-appearance__legend">{legend}</legend>
      {description ? <p className="ys-appearance__desc">{description}</p> : null}
      <div className={variant === 'cards' ? 'ys-choice-cards' : 'ys-chips'}>
        {options.map((o) => (
          <label key={o.value} className={variant === 'cards' ? 'ys-choice-card' : 'ys-chip'} data-value={o.value}>
            <input type="radio" name={name} value={o.value} disabled={disabled} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span className="ys-choice-card__body">
              <span className="ys-chip__label" style={o.sample ? { fontFamily: o.sample } : undefined}>
                {o.label}
              </span>
              {o.hint ? <span className="ys-chip__hint">{o.hint}</span> : null}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
