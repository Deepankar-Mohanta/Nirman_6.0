import type { DonationListing } from '../types/platform';

interface DonationThumbnailProps {
  listing: Pick<DonationListing, 'imageUrl' | 'thumbnailKey' | 'title' | 'category'>;
  className?: string;
}

export function DonationThumbnail({ listing, className = '' }: DonationThumbnailProps) {
  if (listing.imageUrl) {
    return (
      <img
        src={listing.imageUrl}
        alt={listing.title}
        referrerPolicy="no-referrer"
        className={`object-cover bg-[#F1EFE7] ${className}`}
      />
    );
  }

  switch (listing.thumbnailKey) {
    case 'rice':
      return (
        <div
          className={`flex items-center justify-center bg-gradient-to-br from-[#F5EFE0] to-[#E8DEC5] ${className}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 120 76" className="w-full h-full">
            <rect width="120" height="76" fill="#F2EAD5" />
            <ellipse cx="60" cy="54" rx="40" ry="12" fill="#D5C5A3" />
            <path d="M24 38c0 16 16 26 36 26s36-10 36-26H24Z" fill="#FFFFFF" stroke="#D7D2C3" strokeWidth="2" />
            <ellipse cx="60" cy="37" rx="34" ry="12" fill="#FFF8E3" />
            <circle cx="48" cy="34" r="3" fill="#E67E22" />
            <circle cx="62" cy="32" r="2.8" fill="#2E7D32" />
            <circle cx="71" cy="36" r="3" fill="#E67E22" />
            <circle cx="55" cy="39" r="2.5" fill="#2E7D32" />
            <circle cx="66" cy="40" r="2.5" fill="#F1C40F" />
          </svg>
        </div>
      );
    case 'books':
      return (
        <div
          className={`flex items-center justify-center bg-gradient-to-br from-[#F4F2EC] to-[#E7E3D8] ${className}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 120 76" className="w-full h-full">
            <rect width="120" height="76" fill="#F4F1E8" />
            <rect x="24" y="48" width="72" height="12" rx="2" fill="#1B5E3A" />
            <rect x="28" y="50" width="64" height="8" rx="1" fill="#F7F5EE" />
            <rect x="26" y="34" width="68" height="12" rx="2" fill="#2A7B9B" />
            <rect x="30" y="36" width="60" height="8" rx="1" fill="#F7F5EE" />
            <rect x="24" y="20" width="70" height="12" rx="2" fill="#0B4F28" />
            <rect x="28" y="22" width="62" height="8" rx="1" fill="#F7F5EE" />
          </svg>
        </div>
      );
    case 'clothes':
      return (
        <div
          className={`flex items-center justify-center bg-gradient-to-br from-[#EFECE2] to-[#E3DFD3] ${className}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 120 76" className="w-full h-full">
            <rect width="120" height="76" fill="#EFECE3" />
            <rect x="22" y="48" width="76" height="13" rx="4" fill="#9E3B56" />
            <rect x="24" y="34" width="72" height="13" rx="4" fill="#3B6E8C" />
            <rect x="22" y="20" width="76" height="13" rx="4" fill="#4C86A8" />
            <path d="M24 26h72M26 40h68M24 54h72" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" strokeDasharray="3 3" />
          </svg>
        </div>
      );
    case 'phone':
      return (
        <div
          className={`flex items-center justify-center bg-gradient-to-br from-[#DFC9A6] to-[#C8A878] ${className}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 120 76" className="w-full h-full">
            <rect width="120" height="76" fill="#CFAF82" />
            <rect x="0" y="54" width="120" height="22" fill="#B58E5C" />
            <rect x="44" y="13" width="32" height="52" rx="5" fill="#1C2421" stroke="#36423D" strokeWidth="1.5" />
            <rect x="47" y="18" width="26" height="41" rx="2.5" fill="#2A3A34" />
            <circle cx="60" cy="15.5" r="1" fill="#6E7F78" />
          </svg>
        </div>
      );
    default:
      return (
        <div
          className={`flex items-center justify-center ${
            listing.category === 'food'
              ? 'bg-gradient-to-br from-[#EAF6EB] to-[#D6EED9] text-[#0B4F28]'
              : 'bg-gradient-to-br from-[#F2EFE4] to-[#E6E0CE] text-[#0B4F28]'
          } ${className}`}
          aria-hidden="true"
        >
          {listing.category === 'food' ? (
            <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" className="w-9 h-9">
              <path d="M10 25h28a14 14 0 0 1-28 0Z" />
              <path d="M18 17c0-2 2-3 2-5M24 17c0-2 2-3 2-5M30 17c0-2 2-3 2-5" strokeLinecap="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" className="w-9 h-9">
              <path d="M24 8 38 15v18L24 40 10 33V15l14-7Z" />
              <path d="M10 15l14 7 14-7M24 22v18" />
            </svg>
          )}
        </div>
      );
  }
}
