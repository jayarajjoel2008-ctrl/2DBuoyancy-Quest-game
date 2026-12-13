import { getMedalLabel, MedalTier } from '../game/medals';

interface MedalEmblemProps {
  tier: MedalTier;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
}

const MEDAL_PALETTE: Record<
  Exclude<MedalTier, 'none'>,
  {
    rim: string;
    fill: string;
    highlight: string;
    ribbon: string;
    text: string;
  }
> = {
  gold: {
    rim: '#FFE599',
    fill: '#E5A135',
    highlight: '#FFF6D1',
    ribbon: '#2EE6A6',
    text: '#FFD166',
  },
  silver: {
    rim: '#E4F1F8',
    fill: '#8FB2C7',
    highlight: '#F6FBFF',
    ribbon: '#5AD6F5',
    text: '#D8EEF7',
  },
  bronze: {
    rim: '#E6A97B',
    fill: '#B06A3B',
    highlight: '#F7D2B2',
    ribbon: '#9A6340',
    text: '#E6A97B',
  },
};

export function MedalEmblem({ tier, size = 'md', showLabel = false }: MedalEmblemProps) {
  if (tier === 'none') {
    return showLabel ? (
      <span className="font-mono-num text-[11px] text-[#7A9DB2]">No Medal</span>
    ) : null;
  }

  const pal = MEDAL_PALETTE[tier];
  const dim =
    size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-11 h-11' : 'w-6 h-6';
  const labelClass =
    size === 'sm'
      ? 'text-[10px]'
      : size === 'lg'
        ? 'text-sm tracking-wide'
        : 'text-xs';

  return (
    <span className="inline-flex items-center gap-1.5 shrink-0">
      <svg
        viewBox="0 0 28 28"
        className={dim}
        role="img"
        aria-label={`${getMedalLabel(tier)} Medal`}
      >
        {/* Ribbon tails */}
        <path
          d="M9 17L6 26l4.5-2 2.5 2.5V17z"
          fill={pal.ribbon}
          stroke="#06111A"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M19 17l3 9-4.5-2-2.5 2.5V17z"
          fill={pal.ribbon}
          stroke="#06111A"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        {/* Outer medal disk */}
        <circle
          cx="14"
          cy="11.5"
          r="9"
          fill={pal.fill}
          stroke="#06111A"
          strokeWidth="1.8"
        />
        <circle
          cx="14"
          cy="11.5"
          r="7.2"
          fill="none"
          stroke={pal.rim}
          strokeWidth="1.4"
        />
        {/* Inner star/diamond highlight */}
        <path
          d="M14 6.2l1.6 3.5 3.7.5-2.7 2.5.7 3.7L14 14.6l-3.3 1.8.7-3.7-2.7-2.5 3.7-.5z"
          fill={pal.highlight}
          stroke="#06111A"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
      </svg>
      {showLabel && (
        <span
          className={`font-mono-num font-bold uppercase ${labelClass}`}
          style={{ color: pal.text }}
        >
          {getMedalLabel(tier)}
        </span>
      )}
    </span>
  );
}
