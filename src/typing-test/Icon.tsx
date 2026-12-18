const paths = {
  bag: 'M4 7h16l1 14H3L4 7Zm5 2V5a3 3 0 0 1 6 0v4',
  players: 'M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM16 4a3.5 3.5 0 0 1 0 7m2 4a4 4 0 0 1 4 4v2',
  keyboard: 'M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Zm3 4h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M9 14h6m3 0h.01',
  history: 'M3 12a9 9 0 1 1 2.7 6.4M3 4v8h7m2-4v4l3 2',
  settings: 'M4 7h8m4 0h4M4 17h4m4 0h8M12 5v4m-4 6v4',
  timer: 'M10 2h4m-2 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 4v4l2.5 1.5M18 6l1-1',
  words: 'M4 6h16M4 12h16M4 18h10',
  quote: 'M10 11H5a6 6 0 0 1 5-5m0 5v6H4v-5m16-1h-5a6 6 0 0 1 5-5m0 5v6h-6v-5',
  globe: 'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0ZM2 12h20M12 2c2.6 2.7 4 6 4 10s-1.4 7.3-4 10c-2.6-2.7-4-6-4-10s1.4-7.3 4-10Z',
  refresh: 'M20 8a8 8 0 1 0 0 8m0-12v5h-5',
  speed: 'M4.5 18a9 9 0 1 1 15 0M12 14l4-4m-4 4h.01',
  target: 'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0Zm-5 0a5 5 0 1 0-10 0 5 5 0 0 0 10 0Zm-5 0h.01',
  enter: 'M20 5v6a3 3 0 0 1-3 3H4m5-5-5 5 5 5',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5m-2 7a5 5 0 1 0-10 0 5 5 0 0 0 10 0Z',
  moon: 'M20.8 14.1A9 9 0 1 1 9.9 3.2a7 7 0 0 0 10.9 10.9Z',
  check: 'm5 12 4 4L19 6',
  trophy: 'M8 21h8m-4-4v4M7 4h10v7a5 5 0 0 1-10 0V4Zm0 2H4v2a4 4 0 0 0 3 4m10-6h3v2a4 4 0 0 1-3 4',
  spark: 'M12 2 14.6 9.4 22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2Z',
} as const

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
}
