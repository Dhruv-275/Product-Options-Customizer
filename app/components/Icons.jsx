/**
 * Crisp Polaris-inspired monochrome SVG icons (16x16 / 20x20) for native Shopify Admin polish.
 */
function Svg({ size = 16, children, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={{ flexShrink: 0, display: "inline-block", verticalAlign: "middle" }}
    >
      {children}
    </svg>
  );
}

export function ArrowLeftIcon({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M15 10H5" />
      <path d="M10 15l-5-5 5-5" />
    </Svg>
  );
}

export function OptionsIcon({ size = 16 }) {
  return (
    <Svg size={size}>
      <rect x="3" y="4" width="14" height="4" rx="1.2" />
      <rect x="3" y="12" width="14" height="4" rx="1.2" />
      <circle cx="7" cy="6" r="0.8" fill="currentColor" />
      <circle cx="13" cy="14" r="0.8" fill="currentColor" />
    </Svg>
  );
}

export function ProductsIcon({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M10 2.5L16.5 6v8L10 17.5 3.5 14V6L10 2.5z" />
      <path d="M3.5 6L10 9.5 16.5 6" />
      <path d="M10 9.5v8" />
    </Svg>
  );
}

export function DesignIcon({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M10 3a7 7 0 100 14 1.5 1.5 0 001.5-1.5c0-.4-.15-.75-.4-1a1.5 1.5 0 011.1-2.5H14a3 3 0 003-3 6 6 0 00-7-6z" />
      <circle cx="7" cy="8.5" r="0.9" fill="currentColor" />
      <circle cx="10.5" cy="6.8" r="0.9" fill="currentColor" />
      <circle cx="13.5" cy="9" r="0.9" fill="currentColor" />
    </Svg>
  );
}

export function PersonalizeIcon({ size = 16 }) {
  return (
    <Svg size={size}>
      <path d="M13.8 3.2a2.1 2.1 0 013 3L7 16l-4 1 1-4 9.8-9.8z" />
      <path d="M12 5l3 3" />
    </Svg>
  );
}

export function CalculateIcon({ size = 16 }) {
  return (
    <Svg size={size}>
      <rect x="4" y="2.5" width="12" height="15" rx="1.5" />
      <path d="M7 6.5h6" />
      <circle cx="7.5" cy="10.5" r="0.7" fill="currentColor" />
      <circle cx="10" cy="10.5" r="0.7" fill="currentColor" />
      <circle cx="12.5" cy="10.5" r="0.7" fill="currentColor" />
      <circle cx="7.5" cy="13.5" r="0.7" fill="currentColor" />
      <circle cx="10" cy="13.5" r="0.7" fill="currentColor" />
      <circle cx="12.5" cy="13.5" r="0.7" fill="currentColor" />
    </Svg>
  );
}

export function LanguageIcon({ size = 16 }) {
  return (
    <Svg size={size}>
      <circle cx="10" cy="10" r="7" />
      <path d="M3.5 10h13" />
      <path d="M10 3a11 11 0 010 14 11 11 0 010-14z" />
    </Svg>
  );
}

export function EyeIcon({ size = 15 }) {
  return (
    <Svg size={size}>
      <path d="M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z" />
      <circle cx="10" cy="10" r="2.1" />
    </Svg>
  );
}

export function PlusIcon({ size = 15 }) {
  return (
    <Svg size={size}>
      <path d="M10 4.5v11" />
      <path d="M4.5 10h11" />
    </Svg>
  );
}

export function DragGripIcon({ size = 15 }) {
  return (
    <Svg size={size}>
      <circle cx="7.5" cy="5.5" r="0.9" fill="currentColor" />
      <circle cx="12.5" cy="5.5" r="0.9" fill="currentColor" />
      <circle cx="7.5" cy="10" r="0.9" fill="currentColor" />
      <circle cx="12.5" cy="10" r="0.9" fill="currentColor" />
      <circle cx="7.5" cy="14.5" r="0.9" fill="currentColor" />
      <circle cx="12.5" cy="14.5" r="0.9" fill="currentColor" />
    </Svg>
  );
}

export function DuplicateIcon({ size = 14 }) {
  return (
    <Svg size={size}>
      <rect x="7" y="7" width="9" height="9" rx="1.2" />
      <path d="M4 13H3.5A1.5 1.5 0 012 11.5v-8A1.5 1.5 0 013.5 2h8A1.5 1.5 0 0113 3.5V4" />
    </Svg>
  );
}

export function EditIcon({ size = 14 }) {
  return (
    <Svg size={size}>
      <path d="M12.8 3.8a1.8 1.8 0 012.5 2.5L7 14.6l-3.2.8.8-3.2 8.2-8.4z" />
    </Svg>
  );
}

export function TrashIcon({ size = 14 }) {
  return (
    <Svg size={size}>
      <path d="M4 6h12" />
      <path d="M8 6V4h4v2" />
      <path d="M5.5 6l.8 10h7.4l.8-10" />
    </Svg>
  );
}

export function DesktopIcon({ size = 14 }) {
  return (
    <Svg size={size}>
      <rect x="2.5" y="3.5" width="15" height="10" rx="1.4" />
      <path d="M7 16.5h6" />
      <path d="M10 13.5v3" />
    </Svg>
  );
}

export function TabletIcon({ size = 14 }) {
  return (
    <Svg size={size}>
      <rect x="4.5" y="2.5" width="11" height="15" rx="1.5" />
      <circle cx="10" cy="15" r="0.6" fill="currentColor" />
    </Svg>
  );
}

export function MobileIcon({ size = 14 }) {
  return (
    <Svg size={size}>
      <rect x="6" y="2.5" width="8" height="15" rx="1.5" />
      <path d="M9 15h2" />
    </Svg>
  );
}

export function UndoIcon({ size = 14 }) {
  return (
    <Svg size={size}>
      <path d="M6 7H13.5a3.5 3.5 0 010 7H10" />
      <path d="M8.5 4.5L6 7l2.5 2.5" />
    </Svg>
  );
}

export function RedoIcon({ size = 14 }) {
  return (
    <Svg size={size}>
      <path d="M14 7H6.5a3.5 3.5 0 000 7H10" />
      <path d="M11.5 4.5L14 7l-2.5 2.5" />
    </Svg>
  );
}

export function SparkleIcon({ size = 14 }) {
  return (
    <Svg size={size}>
      <path d="M10 2.5l1.6 4.9L16.5 9l-4.9 1.6L10 15.5l-1.6-4.9L3.5 9l4.9-1.6L10 2.5z" />
    </Svg>
  );
}
