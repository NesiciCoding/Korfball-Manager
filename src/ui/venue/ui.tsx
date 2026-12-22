import type { ReactNode } from 'react';

export function Card({ children, label, className = '' }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <section
      className={`km-card rounded-lg border ${className}`}
      style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      aria-label={label}
    >
      {children}
    </section>
  );
}

/** Joined toggle buttons, like the controls of the floor plan. */
export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (id: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap items-center">
      <span className="mr-2 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>{label}</span>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className="-ml-px min-h-9 border px-3 text-xs font-bold first-of-type:ml-0"
          style={{
            borderColor: 'var(--km-text-muted)',
            backgroundColor: value === o.id ? 'var(--km-text)' : 'transparent',
            color: value === o.id ? 'var(--km-bg)' : 'var(--km-text)',
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ActionButton({ children, onClick, disabled, title }: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="rounded-md px-3 py-1.5 text-xs font-bold disabled:opacity-40"
      style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
    >
      {children}
    </button>
  );
}
