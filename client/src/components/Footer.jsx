import { Clock, MapPin, Phone, Star, Utensils } from 'lucide-react';
import { Link } from 'react-router-dom';
import { STORE_INFO } from '../utils/storeBrand';

export default function Footer() {
  return (
    <footer className="bg-[#1F1715] text-[#FAF1E6] mt-16 border-t-4 border-[#B91C1C]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
        <div>
          <div className="flex items-center gap-3 mb-3">
            <img
              src="/logo.jpg"
              alt={`${STORE_INFO.name} logo`}
              className="w-12 h-12 rounded-xl object-cover border border-white/20"
            />
            <h3 className="font-display text-2xl font-bold text-white leading-tight">
              {STORE_INFO.name}
            </h3>
          </div>
          <p className="text-sm text-[#E5D5C5] mb-4">{STORE_INFO.tagline}</p>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 text-amber-300 text-sm font-semibold">
            <Star className="w-4 h-4 fill-amber-300" />
            <span>
              {STORE_INFO.rating} ({STORE_INFO.reviewCount})
            </span>
          </div>
        </div>

        <div className="space-y-3 text-sm text-[#E5D5C5]">
          <h4 className="font-semibold text-white uppercase tracking-wider text-xs">
            Visit & Contact
          </h4>
          <p className="flex items-start gap-2.5">
            <MapPin className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
            <span>{STORE_INFO.address}</span>
          </p>
          <p className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-[#F97316] shrink-0" />
            <span>{STORE_INFO.hours}</span>
          </p>
          <p className="flex items-center gap-2.5">
            <Phone className="w-4 h-4 text-[#F97316] shrink-0" />
            <a href={`tel:${STORE_INFO.phone}`} className="hover:text-white underline">
              {STORE_INFO.phone}
            </a>
          </p>
        </div>

        <div className="space-y-3 text-sm">
          <h4 className="font-semibold text-white uppercase tracking-wider text-xs flex items-center gap-1.5">
            <Utensils className="w-3.5 h-3.5 text-[#F97316]" />
            Service Options
          </h4>
          <div className="flex flex-wrap gap-2">
            {STORE_INFO.serviceOptions.map((option) => (
              <span
                key={option}
                className="px-3 py-1 rounded-full bg-[#B91C1C]/30 border border-[#C2410C]/50 text-amber-100 text-xs font-medium"
              >
                {option}
              </span>
            ))}
          </div>
          <div className="pt-4 flex flex-wrap gap-4 text-xs text-[#D6C3B3]">
            <Link to="/build" className="hover:text-white">
              Custom Pizza Builder
            </Link>
            <Link to="/orders" className="hover:text-white">
              Track Order
            </Link>
            <Link to="/admin/login" className="hover:text-white">
              Admin Portal
            </Link>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10 py-4 px-4 text-center text-xs text-[#B8A596]">
        © {new Date().getFullYear()} {STORE_INFO.name}
      </div>
    </footer>
  );
}
