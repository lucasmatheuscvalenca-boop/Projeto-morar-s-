const p = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, viewBox: "0 0 24 24", "aria-hidden": true };

export const IconHome = () => (<svg {...p}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20h14V9.5" /><path d="M10 20v-6h4v6" /></svg>);
export const IconCalendar = () => (<svg {...p}><rect x="3" y="4.5" width="18" height="16" rx="2.5" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4" /></svg>);
export const IconPlus = () => (<svg {...p}><path d="M12 5v14M5 12h14" /></svg>);
export const IconChart = () => (<svg {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>);
export const IconGear = () => (<svg {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>);
export const IconCheck = () => (<svg {...p} strokeWidth={3}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>);
export const IconTrash = () => (<svg {...p}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>);
export const IconWhats = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-label="WhatsApp" className="badge-wa"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.1.1.3 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.1 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l1.8.9c.3.1.4.2.5.3.1.2.1.7-.1 1.2Z" /></svg>
);

// Ícones do visual Nativo: traço fino, cantos redondos.
const n = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, viewBox: "0 0 24 24", "aria-hidden": true };
export const IconMes = () => (<svg {...n}><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>);
export const IconPlano = () => (<svg {...n}><path d="M3.5 17.5l5.5-5.5 4 4 7.5-7.5" /><path d="M15 8.5h5.5V14" /></svg>);
export const IconResumo = () => (<svg {...n}><path d="M5 20V11M12 20V5M19 20v-6" /></svg>);
export const IconChat = () => (<svg {...n}><path d="M4.5 5.5h15v10.5h-9l-6 4.5z" /></svg>);
export const IconContas = () => (<svg {...n}><path d="M9 6.5h11M9 12h11M9 17.5h11M4 6.5h1M4 12h1M4 17.5h1" /></svg>);
export const IconAjustes = () => (<svg {...n}><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></svg>);
export const IconChevL = () => (<svg {...n} strokeWidth={2.2}><path d="M15 5l-7 7 7 7" /></svg>);
export const IconChevR = () => (<svg {...n} strokeWidth={2.2}><path d="M9 5l7 7-7 7" /></svg>);
export const IconEnviar = () => (<svg {...n} strokeWidth={2.2}><path d="M12 19V5M6 11l6-6 6 6" /></svg>);
export const IconFechar = () => (<svg {...n} strokeWidth={2.2}><path d="M6 6l12 12M18 6L6 18" /></svg>);
export const IconMorar = () => (<svg {...n}><path d="M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5" /></svg>);
export const IconAgenda = () => (<svg {...n}><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="m9 15 2 2 4-4" /></svg>);
export const IconBusca = () => (<svg {...n}><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.5-4.5" /></svg>);
export const IconCamera = () => (<svg {...n}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>);
export const IconMic = () => (<svg {...n}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>);
export const IconParar = () => (<svg {...n}><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" /></svg>);
export const IconFaceId = () => (<svg {...n}><path d="M4 8.5v-2A2.5 2.5 0 0 1 6.5 4h2M15.5 4h2A2.5 2.5 0 0 1 20 6.5v2M20 15.5v2a2.5 2.5 0 0 1-2.5 2.5h-2M8.5 20h-2A2.5 2.5 0 0 1 4 17.5v-2" /><path d="M9 9v1.5M15 9v1.5M12 9v3.8h-1M9.2 15.6c1.6 1.3 4 1.3 5.6 0" /></svg>);
export const IconPontos = () => (<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="12" r="1.9" /><circle cx="12" cy="12" r="1.9" /><circle cx="18.5" cy="12" r="1.9" /></svg>);
export const IconCasa = () => (<svg {...n}><path d="M4 11l8-7 8 7M6 10v10h12V10" /><path d="M9.5 15h5" /></svg>);
export const IconSair = () => (<svg {...n}><path d="M14 5h4.5A1.5 1.5 0 0 1 20 6.5v11a1.5 1.5 0 0 1-1.5 1.5H14" /><path d="M10 8l-4 4 4 4M6 12h10" /></svg>);
export const IconSino = () => (<svg {...n}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>);
export const IconGestao = () => (<svg {...n}><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19.5c.6-3.2 2.7-5 5.5-5s4.9 1.8 5.5 5" /><path d="M16 6.2a3 3 0 0 1 0 5.6M17.5 14.8c1.7.6 2.7 2.2 3 4.7" /></svg>);
export const IconSuporte = () => (<svg {...n}><path d="M4.5 5.5h15v10.5h-9l-6 4.5z" /><path d="M10 9.2a2 2 0 1 1 2.9 1.8c-.6.3-.9.7-.9 1.3M12 14.2v.1" /></svg>);
export const IconAjuda = () => (<svg {...n} strokeWidth={2.2}><path d="M9 9.2a3.1 3.1 0 1 1 4.6 2.7c-1 .6-1.6 1.2-1.6 2.3M12 17.6v.2" /></svg>);
