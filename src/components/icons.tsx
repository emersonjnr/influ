// Ícones usados no cabeçalho e na barra inferior (arquivo comum: serve para servidor e navegador).
const Svg = ({ children, size = 22 }: { children: React.ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
);
export const Icons = {
  home: <Svg><path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" /></Svg>,
  compass: <Svg><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></Svg>,
  cart: <Svg><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2" /><circle cx="10" cy="20" r="1.3" /><circle cx="17" cy="20" r="1.3" /></Svg>,
  bell: <Svg><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10 20a2 2 0 0 0 4 0" /></Svg>,
  chat: <Svg><path d="M4 5h16v11H8l-4 4z" /><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" /></Svg>,
  plus: <Svg size={26}><path d="M12 5v14M5 12h14" /></Svg>,
  search: <Svg size={20}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Svg>,
  pin: <Svg size={18}><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></Svg>,
  feed: <Svg><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M4 9h16M9 4v16" /></Svg>,
  heart: <Svg><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></Svg>,
};

