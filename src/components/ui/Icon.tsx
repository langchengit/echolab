const paths = {
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7" strokeWidth={1.8} />,
  check: <path d="M5 12l5 5 9-10" strokeWidth={2} />,
  alert: (
    <g strokeWidth={2}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5M12 16.5h.01" />
    </g>
  ),
  mic: (
    <g strokeWidth={1.8}>
      <rect x="9" y="3" width="6" height="12" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </g>
  ),
  cols: <path d="M4 5h16M4 12h16M4 19h16" strokeWidth={1.8} />,
  copy: (
    <g strokeWidth={1.8}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V5a1 1 0 0 1 1-1h9" />
    </g>
  ),
  up: <path d="M6 15l6-6 6 6" strokeWidth={2} />,
  down: <path d="M6 9l6 6 6-6" strokeWidth={2} />,
};

export type IconName = keyof typeof paths;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}
