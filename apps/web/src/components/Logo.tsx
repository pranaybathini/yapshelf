/** The YapShelf mark: three spines on a shelf. Decorative; the wordmark carries the name. */
export function LogoMark({ size = 22 }: { size?: number }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="4" y="5" width="4" height="13" rx="1" fill="currentColor" />
      <rect x="9.5" y="3" width="4" height="15" rx="1" fill="currentColor" opacity="0.72" />
      <rect x="15" y="6.5" width="4" height="11.5" rx="1" fill="currentColor" opacity="0.48" transform="rotate(-8 17 12)" />
      <rect x="2.5" y="19" width="19" height="2" rx="1" fill="currentColor" />
    </svg>
  );
}
