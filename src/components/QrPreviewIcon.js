// Reusable decorative QR vector used on the landing page, shop storefront, and dashboard.
export default function QrPreviewIcon({ size = 96 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <rect x="4" y="4" width="20" height="20" rx="3" stroke="#026872" strokeWidth="4" />
      <rect x="10" y="10" width="8" height="8" rx="1" fill="#026872" />
      <rect x="40" y="4" width="20" height="20" rx="3" stroke="#026872" strokeWidth="4" />
      <rect x="46" y="10" width="8" height="8" rx="1" fill="#026872" />
      <rect x="4" y="40" width="20" height="20" rx="3" stroke="#026872" strokeWidth="4" />
      <rect x="10" y="46" width="8" height="8" rx="1" fill="#026872" />
      <rect x="30" y="6" width="5" height="5" rx="1" fill="#026872" />
      <rect x="30" y="16" width="5" height="9" rx="1" fill="#fd6364" />
      <rect x="6" y="30" width="9" height="5" rx="1" fill="#026872" />
      <rect x="20" y="30" width="14" height="5" rx="1" fill="#026872" />
      <rect x="40" y="30" width="7" height="5" rx="1" fill="#fd6364" />
      <rect x="52" y="30" width="8" height="8" rx="1" fill="#026872" />
      <rect x="30" y="40" width="8" height="8" rx="1" fill="#026872" />
      <rect x="44" y="43" width="6" height="6" rx="1" fill="#026872" />
      <rect x="54" y="44" width="6" height="16" rx="1" fill="#026872" />
      <rect x="30" y="53" width="18" height="7" rx="1" fill="#026872" />
    </svg>
  );
}
