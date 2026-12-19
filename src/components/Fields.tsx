import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Text input that saves when you leave it (or press Enter on single-line). */
export function BlurInput({
  value, onSave, placeholder, className, multiline, required,
}: {
  value: string; onSave: (v: string) => void; placeholder?: string; className?: string; multiline?: boolean; required?: boolean;
}) {
  const [v, setV] = useState(value);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setV(value), [value]);
  // Grow with the text so long titles and notes are never cut off.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; }
  }, [v]);
  const commit = () => {
    const t = v.trim();
    if (required && !t) { setV(value); return; }
    if (t !== value.trim()) onSave(t);
  };
  return (
    <textarea
      ref={ref}
      className={className}
      value={v}
      placeholder={placeholder}
      rows={multiline ? 3 : 1}
      onChange={(e) => setV(multiline ? e.target.value : e.target.value.replace(/\n/g, ' '))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (!multiline && e.key === 'Enter') { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); }
      }}
    />
  );
}

export function DateField({
  label, value, onChange, quick,
}: {
  label: string; value: string | null; onChange: (v: string | null) => void; quick?: { label: string; value: string }[];
}) {
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="date-row">
        <input type="date" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} />
        {quick?.map((q) => (
          <button key={q.label} type="button" className={`pill ${value === q.value ? 'on' : ''}`} onClick={() => onChange(q.value)}>{q.label}</button>
        ))}
        {value && <button type="button" className="pill" onClick={() => onChange(null)}>Clear</button>}
      </div>
    </div>
  );
}

export function Segmented<T extends string>({
  options, value, onChange,
}: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="segmented small">
      {options.map((o) => (
        <button key={o.value} type="button" className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}
