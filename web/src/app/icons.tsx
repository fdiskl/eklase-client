// Simple stroke icons for navigation (24px grid, currentColor).
const I = ({ d }: { d: string }) => (
  <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
export const icons = {
  today: <I d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 100 8 4 4 0 000-8z" />,
  diary: <I d="M4 5a2 2 0 012-2h5v18H6a2 2 0 01-2-2V5zM11 3h7a2 2 0 012 2v14a2 2 0 01-2 2h-7M14 8h3M14 12h3" />,
  grades: <I d="M4 20l4-1L19 8a2.1 2.1 0 00-3-3L5 16l-1 4zM14 7l3 3" />,
  tests: <I d="M9 4h6M9 4a2 2 0 00-2 2H6a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V8a2 2 0 00-2-2h-1a2 2 0 00-2-2M8 13l2.5 2.5L16 10" />,
  mail: <I d="M4 6h16v12H4zM4 7l8 6 8-6" />,
  attendance: <I d="M8 3v3M16 3v3M4 8h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1zM9 13l6 4M15 13l-6 4" />,
  profile: <I d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0" />,
  more: <I d="M5 12h.01M12 12h.01M19 12h.01" />,
};
