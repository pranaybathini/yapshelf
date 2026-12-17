import { useId, type ReactNode } from 'react';
import {
  ACCENTS,
  CODE_STYLES,
  DENSITIES,
  READING_MODES,
  READ_FONTS,
  THEMES,
  THEME_LABELS,
  UI_FONTS,
  useAppearance,
  type AccentChoice,
  type Appearance,
  type CodeStyle,
  type Density,
  type ReadFont,
  type ReadingMode,
  type ThemeChoice,
  type UiFont,
} from '../theme';

/** Swatches shown in the previews. They mirror tokens.css so a preview matches the real theme. */
const PREVIEW: Record<Exclude<ThemeChoice, 'system'>, { bg: string; side: string; surface: string; text: string; muted: string; line: string; accent: string }> = {
  paper: { bg: '#F4F2EA', side: '#EBE8DD', surface: '#FFFEFB', text: '#1A1C21', muted: '#777A86', line: '#E0DCCF', accent: '#2F63AD' },
  light: { bg: '#FFFFFF', side: '#F7F8FA', surface: '#FFFFFF', text: '#202124', muted: '#777B84', line: '#E9EBEF', accent: '#2F63AD' },
  midnight: { bg: '#0F1318', side: '#171C24', surface: '#171C24', text: '#ECEFF4', muted: '#9FA8B8', line: '#262D38', accent: '#7FB0EA' },
  sepia: { bg: '#F1E8D8', side: '#E8DDCA', surface: '#FCF5E9', text: '#41382D', muted: '#847766', line: '#DED1BB', accent: '#987B55' },
};

function ThemeThumb({ theme }: { theme: Exclude<ThemeChoice, 'system'> }) {
  const p = PREVIEW[theme];
  return (
    <svg className="ys-thumb" viewBox="0 0 160 100" aria-hidden="true" focusable="false">
      <rect width="160" height="100" fill={p.bg} />
      <rect width="42" height="100" fill={p.side} />
      <rect x="42" width="1" height="100" fill={p.line} />
      <rect x="9" y="12" width="20" height="4" rx="2" fill={p.text} opacity="0.85" />
      <rect x="9" y="26" width="24" height="3" rx="1.5" fill={p.muted} opacity="0.7" />
      <rect x="9" y="35" width="18" height="3" rx="1.5" fill={p.muted} opacity="0.7" />
      <rect x="9" y="44" width="22" height="3" rx="1.5" fill={p.muted} opacity="0.7" />
      <rect x="58" y="12" width="64" height="8" rx="2" fill={p.text} />
      <rect x="58" y="26" width="30" height="3" rx="1.5" fill={p.muted} />
      <rect x="58" y="40" width="88" height="3" rx="1.5" fill={p.text} opacity="0.75" />
      <rect x="58" y="48" width="82" height="3" rx="1.5" fill={p.text} opacity="0.75" />
      <rect x="58" y="56" width="86" height="3" rx="1.5" fill={p.text} opacity="0.75" />
      <rect x="58" y="68" width="3" height="16" rx="1.5" fill={p.accent} />
      <rect x="66" y="68" width="60" height="3" rx="1.5" fill={p.text} opacity="0.75" />
      <rect x="66" y="76" width="48" height="3" rx="1.5" fill={p.text} opacity="0.75" />
      <rect x="58" y="90" width="26" height="4" rx="2" fill={p.accent} opacity="0.35" />
    </svg>
  );
}

/** A split preview for "System default": paper on one half, midnight on the other. */
function SystemThumb() {
  return (
    <div className="ys-thumb ys-thumb--system" aria-hidden="true">
      <div>
        <ThemeThumb theme="paper" />
      </div>
      <div>
        <ThemeThumb theme="midnight" />
      </div>
    </div>
  );
}

interface Option<T extends string> {
  value: T;
  label: string;
  hint?: string;
  /** Inline style for the sample text, so a font option shows in its own typeface. */
  sample?: string;
}

function Group<T extends string>({
  legend,
  description,
  value,
  options,
  onChange,
  variant = 'chips',
}: {
  legend: string;
  description?: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (v: T) => void;
  variant?: 'chips' | 'cards';
}) {
  const name = useId();
  return (
    <fieldset className="ys-fieldset ys-appearance__group">
      <legend className="ys-appearance__legend">{legend}</legend>
      {description ? <p className="ys-appearance__desc">{description}</p> : null}
      <div className={variant === 'cards' ? 'ys-choice-cards' : 'ys-chips'}>
        {options.map((o) => (
          <label key={o.value} className={variant === 'cards' ? 'ys-choice-card' : 'ys-chip'} data-value={o.value}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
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

function Toggle({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="ys-toggle-row">
      <div>
        <label className="ys-toggle-row__label" htmlFor={id}>
          {label}
        </label>
        <p className="ys-appearance__desc">{description}</p>
      </div>
      <input id={id} type="checkbox" role="switch" className="ys-switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </div>
  );
}

const ACCENT_SWATCH: Record<AccentChoice, string> = {
  auto: 'conic-gradient(#2f63ad 0 25%, #7fb0ea 0 50%, #987b55 0 75%, #2b7a5c 0)',
  neutral: '#7b7e86',
  blue: '#2f63ad',
  violet: '#8b72c9',
  bronze: '#9a6c38',
  rose: '#c2607a',
};
const ACCENT_LABEL: Record<AccentChoice, string> = { auto: 'Theme default', neutral: 'Neutral', blue: 'Blue', violet: 'Violet', bronze: 'Bronze', rose: 'Rose' };

const UI_FONT_OPTIONS: Option<UiFont>[] = [
  { value: 'figtree', label: 'Figtree', hint: 'Friendly and clear', sample: 'var(--ys-font-figtree)' },
  { value: 'inter', label: 'Inter', hint: 'Neutral and crisp', sample: 'var(--ys-font-inter)' },
  { value: 'geist', label: 'Geist', hint: 'Modern, a little sharper', sample: 'var(--ys-font-geist)' },
  { value: 'serif', label: 'Source Serif 4', hint: 'Editorial throughout', sample: 'var(--ys-font-serif)' },
  { value: 'system', label: 'System font', hint: 'Your device’s own', sample: 'var(--ys-font-system)' },
];
const READ_FONT_OPTIONS: Option<ReadFont>[] = [
  { value: 'serif', label: 'Source Serif 4', hint: 'Like a printed book', sample: 'var(--ys-font-serif)' },
  { value: 'figtree', label: 'Figtree', sample: 'var(--ys-font-figtree)' },
  { value: 'inter', label: 'Inter', sample: 'var(--ys-font-inter)' },
  { value: 'geist', label: 'Geist', sample: 'var(--ys-font-geist)' },
  { value: 'system', label: 'System font', sample: 'var(--ys-font-system)' },
];
const DENSITY_OPTIONS: Option<Density>[] = [
  { value: 'compact', label: 'Compact', hint: '15px text, tight turns' },
  { value: 'comfortable', label: 'Comfortable', hint: '17px text' },
  { value: 'spacious', label: 'Spacious', hint: '19px text, room to breathe' },
];
const CODE_OPTIONS: Option<CodeStyle>[] = [
  { value: 'soft', label: 'Soft', hint: 'Tinted background' },
  { value: 'outlined', label: 'Outlined', hint: 'A hairline, no fill' },
  { value: 'dark', label: 'Dark', hint: 'Always dark' },
];
const MODE_OPTIONS: Option<ReadingMode>[] = [
  { value: 'conversation', label: 'Conversation', hint: 'Who said what, marked quietly' },
  { value: 'clean', label: 'Clean reading', hint: 'Only the replies, as an article' },
];

// Keep the option lists and the stored value types in step.
void (UI_FONTS satisfies readonly UiFont[]);
void (READ_FONTS satisfies readonly ReadFont[]);
void (DENSITIES satisfies readonly Density[]);
void (CODE_STYLES satisfies readonly CodeStyle[]);
void (READING_MODES satisfies readonly ReadingMode[]);

/** The Appearance section of Settings. Every control changes the page now and is remembered. */
export function AppearanceSettings(): ReactNode {
  const [a, set] = useAppearance();
  const themeName = useId();
  const accentName = useId();
  const patch = (p: Partial<Appearance>) => set(p);

  return (
    <div className="ys-appearance">
      <fieldset className="ys-fieldset ys-appearance__group">
        <legend className="ys-appearance__legend">Theme</legend>
        <p className="ys-appearance__desc">Applies everywhere: the library, the reader, menus and the extension popup.</p>
        <div className="ys-theme-grid">
          {THEMES.map((t) => (
            <label key={t} className="ys-theme-card" data-theme-option={t}>
              <input type="radio" name={themeName} value={t} checked={a.theme === t} onChange={() => patch({ theme: t })} />
              <span className="ys-theme-card__frame">{t === 'system' ? <SystemThumb /> : <ThemeThumb theme={t} />}</span>
              <span className="ys-theme-card__label">{THEME_LABELS[t]}</span>
              <span className="ys-chip__hint">
                {t === 'system' ? 'Paper by day, Midnight by night' : t === 'paper' ? 'The default' : t === 'light' ? 'Clean and bright' : t === 'midnight' ? 'Soft dark, easy on the eyes' : 'Warm and low glare'}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="ys-fieldset ys-appearance__group">
        <legend className="ys-appearance__legend">Accent colour</legend>
        <p className="ys-appearance__desc">Used for links, the active item and highlights of your own choosing.</p>
        <div className="ys-swatches">
          {ACCENTS.map((c) => (
            <label key={c} className="ys-swatch">
              <input type="radio" name={accentName} value={c} checked={a.accent === c} onChange={() => patch({ accent: c })} />
              <span className="ys-swatch__dot" style={{ background: ACCENT_SWATCH[c] }} aria-hidden="true" />
              <span className="ys-swatch__label">{ACCENT_LABEL[c]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <Group legend="Interface font" description="Menus, lists and buttons." value={a.font} options={UI_FONT_OPTIONS} onChange={(font) => patch({ font })} variant="cards" />
      <Group legend="Reading font" description="The text of saved conversations." value={a.readFont} options={READ_FONT_OPTIONS} onChange={(readFont) => patch({ readFont })} variant="cards" />
      <Group legend="Reading density" description="Text size and spacing in the reader." value={a.density} options={DENSITY_OPTIONS} onChange={(density) => patch({ density })} />
      <Group legend="Default reading mode" description="How a conversation opens. You can switch inside the reader." value={a.readingMode} options={MODE_OPTIONS} onChange={(readingMode) => patch({ readingMode })} />
      <Group legend="Code blocks" value={a.codeStyle} options={CODE_OPTIONS} onChange={(codeStyle) => patch({ codeStyle })} />

      <div className="ys-appearance__group">
        <h3 className="ys-appearance__legend">Layout</h3>
        <Toggle label="Collapse the sidebar" description="Hide the sidebar on desktop. Use the top bar or Ctrl/⌘ B to bring it back." checked={a.sidebarCollapsed} onChange={(sidebarCollapsed) => patch({ sidebarCollapsed })} />
        <Toggle label="Show the side panel in the reader" description="Contents, highlights and notes beside a conversation. It hides itself on narrow screens." checked={a.contextPanel} onChange={(contextPanel) => patch({ contextPanel })} />
      </div>

      <div className="ys-appearance__sample" aria-label="Preview of reading text">
        <p className="ys-appearance__sample-eyebrow">Preview</p>
        <h4 className="ys-appearance__sample-title">Choosing a database for a small team</h4>
        <p>
          Start with the question you will ask most often. <code>SELECT</code> statements decide more than any benchmark, and a boring choice you
          understand beats an exciting one you do not.
        </p>
      </div>
    </div>
  );
}
