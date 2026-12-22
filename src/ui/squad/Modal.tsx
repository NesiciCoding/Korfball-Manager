import { useEffect, useRef, type ReactNode } from 'react';

/** A native modal dialog: the browser traps focus and Escape closes it. */
export function Modal({ title, onClose, children, wide }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={title}
      className={`m-auto max-h-[85vh] w-[calc(100%-2rem)] overflow-auto rounded-lg border p-4 backdrop:bg-black/60 ${wide ? 'max-w-3xl' : 'max-w-sm'}`}
      style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
    >
      <h2 className="mb-2 text-sm font-extrabold">{title}</h2>
      {children}
    </dialog>
  );
}
