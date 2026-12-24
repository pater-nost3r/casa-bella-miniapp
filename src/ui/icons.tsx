const P: Record<string, string> = {
  search: 'M10.5 17a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Zm4.8-1.7L20 20', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6 6 18', back: 'M15 5l-7 7 7 7', dots: 'M5 12h.01M12 12h.01M19 12h.01',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7.5 8c.8-3.6 3.7-5.5 7.5-5.500s6.7 1.9 7.5 5.5', offline: 'M4 4l16 16M8.5 15.500a5 5 0 0 1 6-.8M5 12a10 10 0 0 1 4-2.400M12.5 9A10 10 0 0 1 19 12M12 19h.01',
};
export const Icon = ({ n, size = 24, w = 1.8 }: { n: keyof typeof P | string; size?: number; w?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={n === 'dots' ? 3 : w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>
);
