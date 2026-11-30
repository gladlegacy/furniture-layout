/** Plan poche + A–A′ cut. Original mark for archlayout. */
export function ArchMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7.2" fill="#1C1916" />
      <g fill="#3A3530">
        <circle cx="7" cy="7" r="0.65" />
        <circle cx="25" cy="7" r="0.65" />
        <circle cx="7" cy="25" r="0.65" />
        <circle cx="25" cy="25" r="0.65" />
      </g>
      <path fill="#EDE6D9" d="M8 8h16v7.2H15.4V24H8z" />
      <path fill="#1C1916" fillOpacity="0.18" d="M8 8h16v1.35H8zm0 0v16h1.35V8z" />
      <path stroke="#C45C26" strokeWidth="1.55" strokeLinecap="square" d="M16 4.6V27.4" />
      <path stroke="#C45C26" strokeWidth="1.55" strokeLinecap="square" d="M13.3 4.6h5.4M13.3 27.4h5.4" />
    </svg>
  )
}
