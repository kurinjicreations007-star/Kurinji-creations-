const base = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
export const Heart = ({ full = false }) => <svg {...base} fill={full ? "currentColor" : "none"}><path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.500 15.400 12 20 12 20Z" /></svg>;
export const Person = () => <svg {...base}><circle cx="12" cy="8" r="3.700" /><path d="M4.800 20c.700-4 3.500-6.200 7.200-6.200s6.500 2.200 7.200 6.200" /></svg>;
export const Bag = () => <svg {...base}><path d="M5 8.500h14l1 11.500H4L5 8.500Z" /><path d="M8.500 11V7a3.500 3.500 0 0 1 7 0v4" /></svg>;
export const Search = () => <svg {...base}><circle cx="10.800" cy="10.800" r="6.300" /><path d="m15.500 15.500 5 5" /></svg>;
export const Down = () => <svg {...base} width="16" height="16"><path d="m5 9 7 7 7-7" /></svg>;
export const Close = () => <svg {...base}><path d="M5.500 5.500l13 13M18.500 5.500l-13 13" /></svg>;
export const Star = () => <svg {...base} width="16" height="16" fill="currentColor"><path d="m12 3.500 2.600 5.500 6 .800-4.400 4.200 1.100 6L12 17.100 6.700 20l1.100-6-4.400-4.200 6-.800L12 3.500Z" /></svg>;
