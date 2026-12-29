/**
 * The prototype's icons, 24-unit line drawings in the text colour, and the mark. All are
 * decoration: put a word or an aria-label with them.
 */
import type { ReactNode, SVGProps } from 'react'

type Props = SVGProps<SVGSVGElement>

const icon = (shape: ReactNode) =>
  function Icon({ className = '', ...props }: Props) {
    return (
      <svg className={`i ${className}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...props}>
        {shape}
      </svg>
    )
  }
const path = (d: string) => icon(<path d={d} />)

export const I = {
  back: icon(<path d="M15 5l-7 7 7 7"/>),
  go: icon(<path d="M9 5l7 7-7 7"/>),
  x: icon(<path d="M6 6l12 12M18 6L6 18"/>),
  cam: icon(<><path d="M4 8.5h3.2L9 6h6l1.8 2.5H20v10H4z"/><circle cx="12" cy="13.2" r="3.4"/></>),
  leaf: icon(<path d="M5 19C4 10 10 5 20 4c0 10-5 16-13 14M5 20c2-6 6-9 10-11"/>),
  pot: icon(<path d="M6 13h12l-1.6 7H7.600z M12 13V7M12 8C9 8 7 6.500 7 4c3 0 5 1.500 5 4zm0 1.500c0-2.500 2-4 5-4 0 2.500-2 4-5 4z"/>),
  book: icon(<path d="M12 7c-2-1.600-4.600-2-8-2v13c3.400 0 6 .4 8 2 2-1.600 4.600-2 8-2V5c-3.400 0-6 .4-8 2zm0 0v13"/>),
  call: icon(<path d="M5 4h4l1.500 5-2.300 1.600a12 12 0 0 0 5.200 5.200L15 13.500l5 1.500v4c0 .6-.4 1-1 1C11 20 4 13 4 5c0-.6.400-1 1-1z"/>),
  end: icon(<path d="M3.500 14.500c4.700-5 12.300-5 17 0l-2.200 2.700-3.800-1.700v-2.700a9 9 0 0 0-5 0v2.700l-3.800 1.700z"/>),
  chk: icon(<path d="M5 12.500l4.500 4.500L19 7.500"/>),
  mic: icon(<><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/></>),
  heart: icon(<path d="M12 20S4 15 4 9.300C4 6.500 6 5 8 5c1.800 0 3.200 1 4 2.500C12.800 6 14.200 5 16 5c2 0 4 1.500 4 4.300C20 15 12 20 12 20z"/>),
  laugh: icon(<><circle cx="12" cy="12" r="8.500"/><path d="M7.500 13.500h9a4.500 4.500 0 0 1-9 0zM8 9.500l1.500-1 1.200 1M13.300 9.500l1.200-1 1.500 1"/></>),
  send: icon(<path d="M5 12h13M12.500 6l6 6-6 6"/>),
  play: icon(<path d="M8 5.500l10.500 6.500L8 18.500z" fill="currentColor"/>),
  lock: icon(<><rect x="5" y="11" width="14" height="9" rx="2.500"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></>),
  snd: icon(<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>),
  plus: icon(<path d="M12 5v14M5 12h14"/>),
  gear: icon(<><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></>),
  path: icon(<><path d="M7 20c8-1 9-4 5-7s-4-6 5-8"/><circle cx="7" cy="20" r="1.200"/><circle cx="17" cy="5" r="1.200"/></>),
  gift: icon(<path d="M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-4 0-5-1-5-2.500S9.500 2.500 12 7c2.500-4.500 5-4 5-2.500S16 7 12 7z"/>),
  tree: icon(<path d="M12 21v-8M12 15l-3-2M7 14a4 4 0 0 1-.8-7.500 5.800 5.800 0 0 1 11.500 0A4 4 0 0 1 17 14z"/>),
  cup: icon(<path d="M5 9h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10.500h1.500a2.200 2.200 0 0 1 0 4.500H17M8.500 6V4M12.500 6V4"/>),
  info: icon(<><circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 7.800v.2"/></>),
  flip: icon(<path d="M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4"/>),
  vid: icon(<><rect x="3" y="6.500" width="12.500" height="11" rx="2.500"/><path d="M15.500 11l5.500-3v8l-5.500-3"/></>),
  novid: icon(<path d="M15.500 13.500l5.500 2.500V8l-5.500 3V9a2.500 2.500 0 0 0-2.500-2.500H9M5 6.700A2.500 2.500 0 0 0 3 9v6a2.500 2.500 0 0 0 2.500 2.500H13c.8 0 1.500-.4 2-1M4 4l16 16"/>),
  mute: icon(<path d="M15 10V6a3 3 0 0 0-5.900-.8M9 9v2a3 3 0 0 0 4.500 2.600M5.500 11.500a6.500 6.500 0 0 0 10.500 5M18.500 11.500c0 .9-.2 1.700-.5 2.500M12 18v3M4 4l16 16"/>),
  pic: icon(<><rect x="4" y="4.500" width="16" height="15" rx="3"/><circle cx="9" cy="9.500" r="1.500"/><path d="M4.500 17l5-4.500 3.500 3 3-2.500 3.500 3.500"/></>),
  drop: icon(<path d="M12 3.500c3.500 4.500 6 7.300 6 10.500a6 6 0 0 1-12 0c0-3.200 2.500-6 6-10.500z"/>),
  bell: icon(<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4"/>),
  globe: icon(<><circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/></>),
  shield: icon(<path d="M12 3.500l7 2.500v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6z"/>),
  link: icon(<path d="M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1"/>),
  branch: icon(<path d="M12 21V4M12 15c4 0 6-2 6-6M12 11C8.500 11 6.500 9 6.500 5.500"/>),
  stem: icon(<path d="M12 21V5M8.500 8L12 4.500 15.500 8M8 21h8"/>),
  trunk: icon(<path d="M9 21c1-4 1-7 0-11M15 21c-1-4-1-7 0-11M6 21h12M9 10L6 6M15 10l3-4M12 10V4"/>),
  you: icon(<><circle cx="12" cy="8.500" r="4"/><path d="M4.500 20c.5-4 3.300-6 7.500-6s7 2 7.500 6"/></>),
  chat: icon(<path d="M4 5.500h16v11h-8.500L7 20v-3.500H4z"/>),
  find: icon(<><circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/></>),
  save: icon(<path d="M7 4h10v16l-5-4-5 4z"/>),
  dice: icon(<><rect x="4.500" y="4.500" width="15" height="15" rx="3.500"/><path d="M9 9v.1M15 9v.1M9 15v.1M15 15v.1M12 12v.1"/></>),
  pen: icon(<path d="M4 20l1-4.500L16 4.500 19.500 8 8.500 19z"/>),
  eye: icon(<><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/></>),
  noeye: icon(<path d="M4 4l16 16M9.900 5.700A9.700 9.700 0 0 1 12 5.500c6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-2.700 3.500M6.300 7.300A16.500 16.500 0 0 0 2.500 12S6 18.500 12 18.500c1.500 0 2.800-.4 4-1M9.900 9.900a3 3 0 0 0 4.200 4.200"/>),
  dots: icon(<path d="M5.500 12h.1M12 12h.1M18.500 12h.1" strokeWidth="3"/>),
  square: icon(<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>),
  users: icon(<><circle cx="9" cy="8.500" r="3.500"/><path d="M3 19.500c0-3.500 2.500-5.500 6-5.500s6 2 6 5.500M15.500 5.500a3.500 3.500 0 0 1 0 6M17.500 14.500c2.300.8 3.500 2.500 3.500 5"/></>),
}

/** A nest woven from one kolam line, holding a pair of tulsi leaves. */
export function Mark({ size = 64, a = '#cfe8a6', b = '#ee9468', className }: { size?: number; a?: string; b?: string; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M32 38C20 37 14 27 16 11c11 1 17 9 16 27z" fill={a} />
      <path d="M32 38c12-1 18-11 16-27-11 1-17 9-16 27z" fill={a} opacity=".62" />
      <path d="M5 35c5 13 12 15 18 9s12-6 18 0 13 4 18-9M8 46c8 7 13 5 18 0s8-5 12 0 10 7 18 0M17 55c10 4 20 4 30 0" stroke={b} strokeWidth="4.2" strokeLinecap="round" />
    </svg>
  )
}
