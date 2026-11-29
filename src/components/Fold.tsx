import { useState, type ReactNode } from 'react'

export function Fold({ title, children, startOpen = true }: { title: string; children: ReactNode; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen)
  return (
    <section className="fold">
      <h2>
        <button type="button" className="fold-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          <svg className="fold-arrow" viewBox="0 0 12 12" aria-hidden="true" data-open={open ? 'true' : 'false'}>
            <path d="M4.2 2.2 L8 6 L4.2 9.8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {title}
        </button>
      </h2>
      {open && <div className="fold-body">{children}</div>}
    </section>
  )
}
