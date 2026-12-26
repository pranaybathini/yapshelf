/** Two or three views of one drawing, of which one is shown. */
export function Choice<Id extends string>({ label, options, value, onChange }: { label: string; options: readonly { id: Id; name: string }[]; value: Id | undefined; onChange: (id: Id) => void }) {
  return (
    <div className="segmented view-switch" role="group" aria-label={label}>
      {options.map(({ id, name }) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}
