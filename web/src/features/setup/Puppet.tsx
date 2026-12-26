/** The puppet from reference/prototype.html. Its pot takes the app's terracotta. */
export function Puppet({ talking, label }: { talking: boolean; label: string }) {
  return (
    <svg className={`setup-puppet ${talking ? 'talking' : ''}`} viewBox="0 0 220 220" role="img" aria-label={label}>
      <g className="setup-pup">
        <g className="setup-arm l"><path d="M62 150Q30 138 26 112" stroke="#8fd07a" strokeWidth="18" strokeLinecap="round" fill="none" /></g>
        <g className="setup-arm r"><path d="M158 150Q190 138 194 112" stroke="#8fd07a" strokeWidth="18" strokeLinecap="round" fill="none" /></g>
        <path d="M110 40Q108 24 112 16" stroke="#3f8f5f" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M111 22Q88 2 74 18Q88 36 111 22ZM112 18Q132-2 148 12Q136 32 112 18Z" fill="#4fae6c" />
        <path d="M110 36C164 36 180 84 176 126C174 162 170 190 172 214H48C50 190 46 162 44 126C40 84 56 36 110 36Z" fill="#8fd07a" stroke="#5da452" strokeWidth="3" />
        <path d="M56 178q54 22 108 0" stroke="#5da452" strokeWidth="2" strokeDasharray="5 6" fill="none" />
        <g className="setup-eyes">
          <ellipse cx="84" cy="96" rx="19" ry="21" fill="#fff" />
          <ellipse cx="136" cy="96" rx="19" ry="21" fill="#fff" />
          <circle cx="87" cy="99" r="12" fill="#2a211c" />
          <circle cx="133" cy="99" r="12" fill="#2a211c" />
          <circle cx="92" cy="93" r="4.5" fill="#fff" />
          <circle cx="138" cy="93" r="4.5" fill="#fff" />
        </g>
        <ellipse cx="62" cy="128" rx="13" ry="8" fill="#ff9aa2" opacity=".75" />
        <ellipse cx="158" cy="128" rx="13" ry="8" fill="#ff9aa2" opacity=".75" />
        <path className="setup-smile" d="M90 134q20 18 40 0" stroke="#2a211c" strokeWidth="4" fill="none" strokeLinecap="round" />
        <g className="setup-mouth">
          <path d="M86 132h48q-4 32-24 32t-24-32Z" fill="#5a1f24" />
          <ellipse cx="110" cy="155" rx="13" ry="6" fill="#ff7b86" />
        </g>
      </g>
      <rect y="200" width="220" height="20" rx="10" fill="#a84a2a" />
      <rect y="200" width="220" height="7" rx="3.5" fill="#c2603c" />
    </svg>
  )
}
