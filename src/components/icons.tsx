const base = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
export const Heart = ({ full = false }) => <svg {...base} fill={full ? "currentColor" : "none"}><path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.500 15.400 12 20 12 20Z" /></svg>;
export const Bag = () => <svg {...base}><path d="M5 8.500h14l1 11.500H4L5 8.500Z" /><path d="M8.500 11V7a3.500 3.500 0 0 1 7 0v4" /></svg>;
