/**
 * Custom SLJ (Sri Subbulakshmi Jewellery) monogram logo featuring the stylized SLJ lettering,
 * iridescent peacock feather accent, and Krishna flute motif inspired by the showroom card.
 */
export function SLJLogo({ variant = 'header', className = '' }) {
  const isBadge = variant === 'badge';
  const mainStroke = isBadge ? '#FFFFFF' : '#162E54';
  const subStroke = isBadge ? '#CBD5E1' : '#334E7B';

  return (
    <svg
      viewBox="0 0 180 112"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="SLJ — Sri Subbulakshmi Jewellery Logo"
    >
      <defs>
        <linearGradient id="sljSilver" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isBadge ? '#FFFFFF' : '#1E3A6B'} />
          <stop offset="55%" stopColor={isBadge ? '#E2E8F0' : '#13284D'} />
          <stop offset="100%" stopColor={isBadge ? '#CBD5E1' : '#2C4E86'} />
        </linearGradient>
        <linearGradient id="featherEye" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1D4ED8" />
          <stop offset="55%" stopColor="#059669" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>

      {/* Subtle peacock feather tucked on upper-right of L/J */}
      <g transform="translate(96, 6) rotate(14)">
        <path
          d="M10 42 C12 28, 17 15, 25 4 C29 14, 28 28, 18 42 Z"
          fill="#10B981"
          fillOpacity="0.28"
          stroke="#059669"
          strokeWidth="0.9"
        />
        <ellipse cx="20" cy="18" rx="6.5" ry="9" fill="#D97706" fillOpacity="0.72" />
        <ellipse cx="20" cy="18.5" rx="4.2" ry="6" fill="#0D9488" />
        <ellipse cx="20" cy="19" rx="2.4" ry="3.4" fill="#1E3A8A" />
        <path d="M9 44 Q16 26 23 7" stroke="#A16207" strokeWidth="1" strokeLinecap="round" />
      </g>

      {/* Stylized S L J Monogram */}
      <text
        x="42"
        y="68"
        fill="url(#sljSilver)"
        fontFamily="'Playfair Display', Georgia, serif"
        fontSize="54"
        fontWeight="700"
        letterSpacing="-2"
      >
        S
      </text>
      <text
        x="77"
        y="62"
        fill="url(#sljSilver)"
        fontFamily="'Playfair Display', Georgia, serif"
        fontSize="48"
        fontWeight="700"
        fontStyle="italic"
      >
        L
      </text>
      <text
        x="108"
        y="74"
        fill="url(#sljSilver)"
        fontFamily="'Playfair Display', Georgia, serif"
        fontSize="54"
        fontWeight="700"
      >
        J
      </text>

      {/* Delicate pearl/drop accent inside L */}
      <circle cx="98" cy="54" r="2.2" fill={isBadge ? '#FDE68A' : '#C6923A'} />
      <line x1="98" y1="48" x2="98" y2="52" stroke={subStroke} strokeWidth="0.9" />

      {/* Decorative Flute (புல்லாங்குழல்) below SLJ */}
      <g transform="translate(22, 82)">
        {/* Hanging bell charm on left */}
        <line x1="22" y1="8" x2="22" y2="15" stroke={subStroke} strokeWidth="1.1" />
        <path d="M18.5 17 L25.5 17 L24 14 L20 14 Z" fill={isBadge ? '#FDE68A' : '#C6923A'} />
        <circle cx="22" cy="18.5" r="1.4" fill={mainStroke} />

        {/* Flute body */}
        <rect x="6" y="4.5" width="124" height="5" rx="2.5" fill={mainStroke} fillOpacity="0.9" />
        <rect x="6" y="5.2" width="124" height="1.5" rx="0.75" fill={isBadge ? '#93C5FD' : '#94A3B8'} fillOpacity="0.45" />
        {/* End cap rings */}
        <rect x="11" y="3.8" width="3" height="6.4" rx="1" fill={isBadge ? '#FDE68A' : '#C6923A'} />
        <rect x="120" y="3.8" width="3" height="6.4" rx="1" fill={isBadge ? '#FDE68A' : '#C6923A'} />
        {/* Finger holes */}
        <circle cx="42" cy="7" r="1.3" fill={isBadge ? '#162E54' : '#FFFFFF'} />
        <circle cx="52" cy="7" r="1.3" fill={isBadge ? '#162E54' : '#FFFFFF'} />
        <circle cx="62" cy="7" r="1.3" fill={isBadge ? '#162E54' : '#FFFFFF'} />
        <circle cx="88" cy="7" r="1.3" fill={isBadge ? '#162E54' : '#FFFFFF'} />
        <circle cx="97" cy="7" r="1.3" fill={isBadge ? '#162E54' : '#FFFFFF'} />
        <circle cx="106" cy="7" r="1.3" fill={isBadge ? '#162E54' : '#FFFFFF'} />

        {/* Center mini peacock feather knot on flute */}
        <g transform="translate(65, -4) rotate(-8)">
          <ellipse cx="10" cy="11" rx="9" ry="5.5" fill="#10B981" fillOpacity="0.35" stroke="#059669" strokeWidth="0.7" />
          <ellipse cx="11" cy="11" rx="4.5" ry="3.2" fill="#D97706" fillOpacity="0.85" />
          <ellipse cx="11.5" cy="11" rx="2.3" ry="1.8" fill="#1D4ED8" />
        </g>
      </g>
    </svg>
  );
}
