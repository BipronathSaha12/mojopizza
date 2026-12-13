import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ChefHat,
  Clock,
  LogOut,
  Menu,
  Package,
  Phone,
  ShoppingBag,
  Star,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { STORE_INFO } from '../utils/storeBrand';

export default function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { itemCount } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close mobile drawer automatically on navigation or Escape key
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  const desktopLinkClass = ({ isActive }) =>
    `px-3 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${
      isActive
        ? 'bg-[#B91C1C] text-white'
        : 'text-[#1F1715] hover:bg-[#FAF1E6] hover:text-[#B91C1C]'
    }`;

  const mobileLinkClass = ({ isActive }) =>
    `flex items-center justify-between w-full px-3.5 py-3 rounded-xl text-sm font-semibold transition-colors ${
      isActive
        ? 'bg-[#B91C1C] text-white'
        : 'text-[#1F1715] bg-white/80 border border-[#EADCD0]/70 hover:bg-[#FAF1E6] hover:text-[#B91C1C]'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-[#FDF8F2]/95 backdrop-blur border-b border-[#EADCD0]">
      {/* Store Info Strip */}
      <div className="bg-[#991B1B] text-[#FDF8F2] text-[11px] sm:text-xs py-1.5 px-3 sm:px-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-amber-300 text-amber-300" />
              {STORE_INFO.rating} ({STORE_INFO.reviewCount})
            </span>
            <span className="inline-flex items-center gap-1 text-amber-50/95">
              <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-200" />
              <span className="hidden sm:inline">{STORE_INFO.hours}</span>
              <span className="sm:hidden">11 AM – 2 AM</span>
            </span>
            <span className="hidden md:inline-flex items-center gap-1">
              <Phone className="w-3.5 h-3.5 text-amber-200" />
              {STORE_INFO.phone}
            </span>
          </div>
          <div className="hidden md:flex items-center gap-1.5 text-[11px] font-medium">
            {STORE_INFO.serviceOptions.map((opt) => (
              <span
                key={opt}
                className="px-2 py-0.5 rounded-full bg-white/15 text-amber-50"
              >
                {opt}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Main Nav Bar */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
        <Link to="/" className="flex items-center gap-2.5 min-w-0 flex-1 lg:flex-initial group">
          <img
            src="/logo.jpg"
            alt={`${STORE_INFO.name} logo`}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl object-cover border border-[#EADCD0] shadow-sm shrink-0 group-hover:scale-105 transition-transform"
          />
          <div className="min-w-0">
            <span className="font-display font-bold text-base sm:text-lg xl:text-xl text-[#1F1715] block leading-tight truncate">
              {STORE_INFO.name}
            </span>
            <span className="text-[11px] text-[#9A3412] font-medium hidden sm:block truncate">
              Jessore Rd, North Dumdum, Kolkata
            </span>
          </div>
        </Link>

        {/* Desktop Links (lg+ avoids cramped tablet overflow) */}
        <nav className="hidden lg:flex items-center gap-1">
          {!isAdmin && (
            <>
              <NavLink to="/" end className={desktopLinkClass}>
                Menu
              </NavLink>
              <NavLink to="/build" className={desktopLinkClass}>
                Build Your Pizza
              </NavLink>
              {isAuthenticated && (
                <NavLink to="/orders" className={desktopLinkClass}>
                  My Orders
                </NavLink>
              )}
              <NavLink to="/checkout" className={desktopLinkClass}>
                <span className="inline-flex items-center gap-1.5">
                  <ShoppingBag className="w-4 h-4" />
                  Cart
                  {itemCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[11px] rounded-full bg-[#D97706] text-white font-bold">
                      {itemCount}
                    </span>
                  )}
                </span>
              </NavLink>
            </>
          )}

          {isAdmin && (
            <>
              <NavLink to="/admin/inventory" className={desktopLinkClass}>
                <span className="inline-flex items-center gap-1.5">
                  <Package className="w-4 h-4" />
                  Inventory
                </span>
              </NavLink>
              <NavLink to="/admin/orders" className={desktopLinkClass}>
                <span className="inline-flex items-center gap-1.5">
                  <ChefHat className="w-4 h-4" />
                  Kitchen Orders
                </span>
              </NavLink>
            </>
          )}
        </nav>

        {/* Desktop Auth Actions */}
        <div className="hidden lg:flex items-center gap-2 shrink-0">
          {isAuthenticated ? (
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold px-2.5 py-1.5 rounded-full bg-[#FAF1E6] border border-[#EADCD0] text-[#1F1715] inline-flex items-center gap-1.5 max-w-[200px]">
                <UserCheck className="w-3.5 h-3.5 text-[#B91C1C] shrink-0" />
                <span className="truncate">{user?.name}</span>
                {isAdmin && (
                  <span className="text-[10px] uppercase tracking-wider bg-[#B91C1C] text-white px-1.5 py-0.5 rounded shrink-0">
                    Admin
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] transition-colors whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="px-3.5 py-2 rounded-lg text-sm font-semibold text-[#1F1715] hover:bg-[#FAF1E6] whitespace-nowrap"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#B91C1C] text-white hover:bg-[#991B1B] shadow-sm whitespace-nowrap"
              >
                Register
              </Link>
              <Link
                to="/admin/login"
                className="px-3 py-2 rounded-lg text-xs font-semibold border border-[#EADCD0] text-[#6B5B53] hover:text-[#B91C1C] hover:border-[#B91C1C]/40 whitespace-nowrap"
              >
                Admin
              </Link>
            </div>
          )}
        </div>

        {/* Mobile/Tablet Quick Actions + Hamburger */}
        <div className="flex lg:hidden items-center gap-1.5 shrink-0">
          {!isAdmin && (
            <Link
              to="/checkout"
              aria-label={`Cart (${itemCount} items)`}
              className="relative p-2.5 rounded-xl bg-[#FAF1E6] border border-[#EADCD0] text-[#1F1715] hover:text-[#B91C1C]"
            >
              <ShoppingBag className="w-5 h-5" />
              {itemCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[#B91C1C] text-white text-[11px] font-bold flex items-center justify-center">
                  {itemCount}
                </span>
              )}
            </Link>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="p-2.5 rounded-xl border border-[#EADCD0] bg-white text-[#1F1715] hover:bg-[#FAF1E6]"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#EADCD0] bg-[#FDF8F2] px-4 py-4 space-y-3 max-h-[calc(100vh-6rem)] overflow-y-auto shadow-lg">
          {isAuthenticated && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#FAF1E6] border border-[#EADCD0]">
              <div className="flex items-center gap-2 min-w-0">
                <UserCheck className="w-4 h-4 text-[#B91C1C] shrink-0" />
                <span className="text-xs font-bold text-[#1F1715] truncate">
                  {user?.name}
                </span>
              </div>
              <span className="text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-[#B91C1C] text-white shrink-0">
                {isAdmin ? 'Admin' : 'Customer'}
              </span>
            </div>
          )}

          <nav className="space-y-2">
            {!isAdmin ? (
              <>
                <NavLink
                  to="/"
                  end
                  className={mobileLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  <span>Menu &amp; Varieties</span>
                </NavLink>
                <NavLink
                  to="/build"
                  className={mobileLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  <span>Build Your Pizza (4 Steps)</span>
                </NavLink>
                {isAuthenticated && (
                  <NavLink
                    to="/orders"
                    className={mobileLinkClass}
                    onClick={() => setMobileOpen(false)}
                  >
                    <span>My Orders &amp; Live Tracker</span>
                  </NavLink>
                )}
                <NavLink
                  to="/checkout"
                  className={mobileLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  <span className="inline-flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4" />
                    Cart &amp; Checkout
                  </span>
                  {itemCount > 0 && (
                    <span className="px-2 py-0.5 text-xs rounded-full bg-[#D97706] text-white font-bold">
                      {itemCount}
                    </span>
                  )}
                </NavLink>
              </>
            ) : (
              <>
                <NavLink
                  to="/admin/inventory"
                  className={mobileLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  <span className="inline-flex items-center gap-2">
                    <Package className="w-4 h-4" />
                    Inventory Management
                  </span>
                </NavLink>
                <NavLink
                  to="/admin/orders"
                  className={mobileLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  <span className="inline-flex items-center gap-2">
                    <ChefHat className="w-4 h-4" />
                    Kitchen Orders
                  </span>
                </NavLink>
              </>
            )}
          </nav>

          <div className="pt-3 border-t border-[#EADCD0] flex flex-col sm:flex-row gap-2">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2.5 px-4 rounded-xl bg-[#FEE2E2] text-[#B91C1C] font-semibold text-sm inline-flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center py-2.5 px-4 rounded-xl border border-[#EADCD0] bg-white font-semibold text-sm"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center py-2.5 px-4 rounded-xl bg-[#B91C1C] text-white font-semibold text-sm"
                >
                  Register
                </Link>
                <Link
                  to="/admin/login"
                  onClick={() => setMobileOpen(false)}
                  className="sm:flex-1 text-center py-2.5 px-4 rounded-xl text-xs font-semibold text-[#6B5B53] bg-white border border-[#EADCD0]"
                >
                  Admin Portal
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
