import { type FC } from 'react';

export interface DigicamMarkProps {
  id: string;
  className?: string;
  isSelected?: boolean;
}

export const DigicamMark: FC<DigicamMarkProps> = ({ id, className = '', isSelected = false }) => {
  const strokeColor = isSelected ? '#E8492A' : 'currentColor';
  const fillColor = isSelected ? '#E8492A' : 'currentColor';

  switch (id) {
    case 'ccd-01': // 01 — COOL CCD
      return (
        <svg
          data-testid="mark-cool-ccd"
          className={`w-6 h-6 shrink-0 ${className}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* CCD Sensor array and diamond prism */}
          <rect x="3" y="3" width="18" height="18" rx="2" strokeWidth="1.5" />
          <path d="M7 12h10M12 7v10" strokeDasharray="1 2" />
          <polygon points="12,5 19,12 12,19 5,12" fill={isSelected ? 'rgba(232, 73, 42, 0.15)' : 'none'} />
          <circle cx="12" cy="12" r="2.5" fill={fillColor} />
        </svg>
      );

    case 'ccd-02': // 02 — DIRECT FLASH
      return (
        <svg
          data-testid="mark-direct-flash"
          className={`w-6 h-6 shrink-0 ${className}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* Xenon burst and reflector optics */}
          <circle cx="12" cy="12" r="8" strokeWidth="1.25" strokeDasharray="2 2" />
          <polygon
            points="13,3 6,13 12,13 11,21 18,11 12,11"
            fill={isSelected ? '#E8492A' : 'none'}
            stroke={strokeColor}
            strokeWidth="1.5"
          />
        </svg>
      );

    case 'ccd-03': // 03 — POCKET COLOR
      return (
        <svg
          data-testid="mark-pocket-color"
          className={`w-6 h-6 shrink-0 ${className}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* Multi-element compact pocket lens */}
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <circle cx="12" cy="12" r="4.5" />
          <circle cx="12" cy="12" r="2" fill={isSelected ? '#E8492A' : 'none'} />
          <circle cx="17.5" cy="8.5" r="1" fill={fillColor} />
        </svg>
      );

    case 'ccd-04': // 04 — LOW LIGHT
      return (
        <svg
          data-testid="mark-low-light"
          className={`w-6 h-6 shrink-0 ${className}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* High-gain sensor / crescent aperture */}
          <circle cx="12" cy="12" r="8" />
          <path
            d="M12 4a8 8 0 0 1 0 16z"
            fill={isSelected ? '#E8492A' : 'currentColor'}
            opacity={isSelected ? 1 : 0.6}
          />
          <circle cx="7" cy="9" r="0.75" fill={fillColor} />
          <circle cx="7" cy="15" r="0.75" fill={fillColor} />
        </svg>
      );

    case 'ccd-05': // 05 — SUNNY COMPACT
      return (
        <svg
          data-testid="mark-sunny-compact"
          className={`w-6 h-6 shrink-0 ${className}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* Sunlight optic lens */}
          <circle cx="12" cy="12" r="4" fill={isSelected ? '#E8492A' : 'none'} />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12" />
        </svg>
      );

    case 'ccd-06': // 06 — SNAP JPEG
      return (
        <svg
          data-testid="mark-snap-jpeg"
          className={`w-6 h-6 shrink-0 ${className}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* DCT compression block matrix */}
          <rect x="4" y="4" width="16" height="16" rx="1.5" />
          <line x1="4" y1="9.33" x2="20" y2="9.33" />
          <line x1="4" y1="14.67" x2="20" y2="14.67" />
          <line x1="9.33" y1="4" x2="9.33" y2="20" />
          <line x1="14.67" y1="4" x2="14.67" y2="20" />
          {isSelected && <rect x="9.33" y="9.33" width="5.34" height="5.34" fill="#E8492A" />}
        </svg>
      );

    case 'film-07':
    case 'film-08':
    case 'film-09':
    case 'film-10':
    case 'film-11':
    case 'film-12':
    case 'film-13':
    case 'film-14':
    case 'film-15':
    case 'film-16':
    case 'film-17':
    case 'film-18':
      // Film stocks share a 35mm canister mark
      return (
        <svg
          data-testid="mark-film-canister"
          className={`w-6 h-6 shrink-0 ${className}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="4" y="5" width="10" height="15" rx="2" />
          <path d="M7 5V3h4v2" />
          <path d="M14 8h6v9h-6" />
          <path d="M16 8v9M18 8v9" strokeDasharray="1 1.5" />
          <circle cx="9" cy="12.5" r="2" fill={isSelected ? fillColor : 'none'} />
        </svg>
      );

    default:
      if (id.startsWith('film-') || id.startsWith('custom-')) {
        return (
          <svg
            data-testid="mark-film-canister"
            className={`w-6 h-6 shrink-0 ${className}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke={strokeColor}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="4" y="5" width="10" height="15" rx="2" />
            <path d="M7 5V3h4v2" />
            <path d="M14 8h6v9h-6" />
            <path d="M16 8v9M18 8v9" strokeDasharray="1 1.5" />
            <circle cx="9" cy="12.5" r="2" fill={isSelected ? fillColor : 'none'} />
          </svg>
        );
      }
      return (
        <svg className={`w-6 h-6 shrink-0 ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="3" y="6" width="18" height="14" rx="2" />
          <circle cx="12" cy="13" r="3.5" />
        </svg>
      );
  }
};
