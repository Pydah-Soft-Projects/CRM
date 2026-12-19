import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, ChevronDown, Users, Home, ClipboardCheck, UserCircle, CreditCard, Box, Bus, ReceiptText, LogOut, BookOpen, UserPlus, UserCheck, GraduationCap, Library, Wrench } from 'lucide-react';
import { useState, useRef } from 'react';
import { createPortal } from 'react-dom';

const PORTAL_ICON_MAP = {
  'admissions-crm': { icon: Users, color: '#0ea5e9' },
  'student-portal': { icon: UserCircle, color: '#f59e0b' },
  'fee-management': { icon: ReceiptText, color: '#00a6ffff' },
  'transport-management': { icon: Bus, color: '#0f73ffff' },
  'hostel-automation': { icon: Home, color: '#6366f1' },
  'hrms': { icon: CreditCard, color: '#5372ffff' },
  'academic-portal': { icon: BookOpen, color: '#8b5cf6' },
  'examination-portal': { icon: ClipboardCheck, color: '#ea580c' },
  'stationary-management': { icon: Box, color: '#4f46e5' },
  'staff-recruitment': { icon: UserPlus, color: '#0891b2' },
  'sams': { icon: UserCheck, color: '#0f766e' },
  'crt-portal': { icon: GraduationCap, color: '#4f46e5' },
  'library-management': { icon: Library, color: '#b45309' },
  'maintenance-portal': { icon: Wrench, color: '#0ea5e9' }
};

const Navbar = ({ user, portals = [], onNavigate, onPortalClick, onLogout, onOpenInstall }) => {
  const solutions = portals.map((portal) => {
    const portalId = portal.portalId || portal.id;
    const iconMeta = PORTAL_ICON_MAP[portalId] || { icon: Box, color: portal.color || '#2563eb' };
    return {
      title: portal.title,
      category: portal.category || 'Campus Portals',
      desc: portal.description || portal.category || '',
      url: portal.url,
      icon: iconMeta.icon,
      color: portal.color || iconMeta.color,
      portalId
    };
  });
  const [isMegaMenuOpen, setIsMegaMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const closeTimeoutRef = useRef(null);

  const handleMmEnter = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    setIsMegaMenuOpen(true);
  };

  const handleMmLeave = () => {
    closeTimeoutRef.current = setTimeout(() => {
      setIsMegaMenuOpen(false);
    }, 200);
  };

  return (
    <nav className="glass fixed top-0 w-full z-[1000] border-b font-['Poppins',sans-serif]" style={{ borderColor: 'var(--color-border-soft)', paddingTop: 'clamp(1rem, 2.5vw, 1.25rem)', paddingBottom: 'clamp(1rem, 2.5vw, 1.25rem)' }}>
      <div className="section-container flex justify-between items-center">
        <div
          className="flex items-center cursor-pointer"
          onClick={() => onNavigate(user ? 'portals' : 'home')}
        >
          <img
            src="/campo-logos/campo-logo-dark-text.png"
            alt="Campo Logo"
            className="h-[clamp(32px,3.8vw,42px)] w-auto object-contain"
          />
        </div>

        {/* Desktop Menu */}
        <div className="desktop-menu flex items-center" style={{ gap: 'clamp(1.75rem, 4.5vw, 2.5rem)' }}>
          <a
            href="#home"
            className="font-medium transition-colors"
            style={{
              color: 'var(--color-text-muted)',
              paddingTop: 'clamp(0.5rem, 1.2vw, 0.625rem)',
              paddingBottom: 'clamp(0.5rem, 1.2vw, 0.625rem)',
              paddingLeft: 'clamp(0.5rem, 1.2vw, 0.625rem)',
              paddingRight: 'clamp(0.5rem, 1.2vw, 0.625rem)'
            }}
            onMouseEnter={(e) => e.target.style.color = '#009E91'}
            onMouseLeave={(e) => e.target.style.color = 'var(--color-text-muted)'}
            onClick={(e) => {
              e.preventDefault();
              onNavigate('home');
            }}
          >
            Home
          </a>

          {/* Solutions Dropdown / Mega Menu Trigger */}
          <div
            className="relative"
            onMouseEnter={handleMmEnter}
            onMouseLeave={handleMmLeave}
          >
            <button
              className="font-medium flex items-center transition-colors duration-200 cursor-pointer"
              style={{
                color: isMegaMenuOpen ? '#009E91' : 'var(--color-text-muted)',
                gap: 'clamp(0.375rem, 0.8vw, 0.5rem)',
                paddingTop: 'clamp(0.5rem, 1.2vw, 0.625rem)',
                paddingBottom: 'clamp(0.5rem, 1.2vw, 0.625rem)',
                paddingLeft: 'clamp(0.5rem, 1.2vw, 0.625rem)',
                paddingRight: 'clamp(0.5rem, 1.2vw, 0.625rem)'
              }}
              onClick={() => onNavigate('portals')}
            >
              Our Portals <ChevronDown size={16} />
            </button>

            <AnimatePresence>
              {isMegaMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.98, x: '-50%' }}
                  animate={{ opacity: 1, y: 0, scale: 1, x: '-50%' }}
                  exit={{ opacity: 0, y: 8, scale: 0.98, x: '-50%' }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  style={{ left: '50%' }}
                  className="absolute top-full mt-3 w-[min(860px,92vw)] rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_24px_64px_rgba(7,28,70,0.14)] ring-1 ring-black/5 z-[2000] max-h-[calc(100vh-120px)] overflow-y-auto text-left"
                >
                  {solutions.length === 0 ? (
                    <div className="py-6 text-center text-sm text-slate-500">
                      No portals configured for this organization yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                      {Object.entries(
                        solutions.reduce((acc, item) => {
                          const cat = item.category || 'Campus Portals';
                          if (!acc[cat]) acc[cat] = [];
                          acc[cat].push(item);
                          return acc;
                        }, {})
                      ).map(([categoryName, items]) => (
                        <div key={categoryName} className="flex flex-col">
                          <div className="pb-2.5 mb-2 border-b border-slate-100">
                            <h4 className="text-[13.5px] font-bold text-[#071C46] tracking-tight leading-snug">
                              {categoryName}
                            </h4>
                          </div>
                          <div className="space-y-1">
                            {items.map((item, idx) => (
                              <a
                                key={item.portalId || idx}
                                href={item.url || '#'}
                                onClick={(e) => {
                                  e.preventDefault();
                                  setIsMegaMenuOpen(false);
                                  if (onPortalClick) onPortalClick(item);
                                }}
                                className="w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-slate-700 hover:text-[#071C46] hover:bg-slate-50 transition-all group cursor-pointer"
                              >
                                <div className="p-2 rounded-lg bg-slate-100/90 text-slate-600 group-hover:bg-[#071C46] group-hover:text-white transition-colors shrink-0">
                                  <item.icon className="h-4 w-4" />
                                </div>
                                <span className="text-[13.5px] font-medium text-slate-800 group-hover:text-[#071C46] truncate">
                                  {item.title}
                                </span>
                              </a>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <a
            href="#about"
            className="font-medium transition-colors"
            style={{
              color: 'var(--color-text-muted)',
              paddingTop: 'clamp(0.5rem, 1.2vw, 0.625rem)',
              paddingBottom: 'clamp(0.5rem, 1.2vw, 0.625rem)',
              paddingLeft: 'clamp(0.5rem, 1.2vw, 0.625rem)',
              paddingRight: 'clamp(0.5rem, 1.2vw, 0.625rem)'
            }}
            onMouseEnter={(e) => e.target.style.color = '#009E91'}
            onMouseLeave={(e) => e.target.style.color = 'var(--color-text-muted)'}
          >
            About Us
          </a>
          <button
            onClick={onOpenInstall}
            style={{
              border: '2px solid #2563eb',
              backgroundColor: '#ffffff'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = '#1d4ed8';
              e.currentTarget.style.backgroundColor = '#eff6ff';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = '#2563eb';
              e.currentTarget.style.backgroundColor = '#ffffff';
            }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-blue-600 transition-all font-bold text-xs cursor-pointer shadow-xs"
            title="Download & Install Campo CRM App"
          >
            <img src="/CRM-APP-logo.png" alt="App Logo" className="w-4 h-4 rounded-xs object-contain" />
            <span className="font-bold tracking-tight text-blue-600">Download App</span>
          </button>

          {user ? (
            <div className="flex items-center gap-3">
              <button
                onClick={() => onNavigate('portals')}
                className="flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-teal-50 border border-[#00C5B5]/35 text-[#071C46] font-bold text-xs sm:text-sm hover:bg-teal-100/70 transition-colors cursor-pointer"
              >
                {user.profilePhoto ? (
                  <img
                    src={user.profilePhoto}
                    alt={user.name || user.username || 'User'}
                    className="w-7 h-7 rounded-full object-cover shrink-0 border border-[#00C5B5]/60 shadow-xs"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      if (e.currentTarget.nextSibling) {
                        e.currentTarget.nextSibling.style.display = 'flex';
                      }
                    }}
                  />
                ) : null}
                <div
                  className={`w-7 h-7 rounded-full bg-[#071C46] text-white flex items-center justify-center font-black text-xs shrink-0 ${user.profilePhoto ? 'hidden' : ''}`}
                >
                  {(user.name || user.username || 'U').charAt(0).toUpperCase()}
                </div>
                <span className="max-w-[150px] truncate">{user.name || user.username}</span>
              </button>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => onNavigate('portals')}
                className="text-white rounded-md font-semibold text-xs sm:text-sm cursor-pointer"
                style={{
                  backgroundColor: '#071C46',
                  boxShadow: 'var(--shadow-soft)',
                  paddingLeft: '1.25rem',
                  paddingRight: '1.25rem',
                  paddingTop: '0.625rem',
                  paddingBottom: '0.625rem'
                }}
              >
                My Portals
              </motion.button>
              {onLogout && (
                <button
                  onClick={() => setShowLogoutModal(true)}
                  title="Sign Out"
                  className="p-2 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <LogOut size={18} />
                </button>
              )}
            </div>
          ) : (
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => onNavigate('login')}
              className="text-white rounded-md font-bold text-xs sm:text-sm cursor-pointer"
              style={{
                backgroundColor: '#071C46',
                boxShadow: 'var(--shadow-soft)',
                paddingLeft: '1.5rem',
                paddingRight: '1.5rem',
                paddingTop: '0.625rem',
                paddingBottom: '0.625rem'
              }}
            >
              Sign In
            </motion.button>
          )}
        </div>

        {/* Mobile Toggle Button */}
        <button
          className="mobile-toggle bg-transparent border-none cursor-pointer flex items-center justify-center rounded-full outline-none focus:outline-none focus-visible:outline-none focus:ring-0 active:outline-none w-9 h-9 p-0"
          style={{
            color: 'var(--color-text-main)',
            width: '36px',
            height: '36px',
            padding: '0',
            outline: 'none',
            border: 'none',
            boxShadow: 'none'
          }}
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          aria-label="Toggle mobile menu"
        >
          {isMobileMenuOpen ? (
            <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-700 border border-slate-200 shadow-xs">
              <X size={18} />
            </div>
          ) : user ? (
            <div className="relative w-9 h-9">
              {user.profilePhoto ? (
                <img
                  src={user.profilePhoto}
                  alt={user.name || user.username || 'User'}
                  className="w-9 h-9 rounded-full object-cover border-2 border-[#00C5B5] shadow-sm"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                    if (e.currentTarget.nextSibling) {
                      e.currentTarget.nextSibling.style.display = 'flex';
                    }
                  }}
                />
              ) : null}
              <div
                className={`w-9 h-9 rounded-full bg-gradient-to-tr from-[#071C46] to-[#00C5B5] text-white font-black text-xs flex items-center justify-center shadow-sm ${user.profilePhoto ? 'hidden' : ''}`}
              >
                {(user.name || user.username || 'U').charAt(0).toUpperCase()}
              </div>
            </div>
          ) : (
            <div className="w-9 h-9 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors">
              <Menu size={22} />
            </div>
          )}
        </button>
      </div>

      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="fixed bg-white border rounded-2xl shadow-[0_10px_30px_rgba(0,0,0,0.15)] z-[999]"
          style={{
            borderColor: 'var(--color-border-soft)',
            top: 'clamp(70px, 12vw, 80px)',
            right: 'clamp(0.75rem, 2.5vw, 1rem)',
            width: 'clamp(285px, 85vw, 325px)',
            maxHeight: 'calc(100vh - clamp(85px, 14vw, 95px))',
            overflowY: 'auto',
            overflowX: 'hidden',
            WebkitOverflowScrolling: 'touch',
            paddingTop: 'clamp(0.875rem, 2vw, 1.125rem)',
            paddingBottom: 'clamp(0.875rem, 2vw, 1.125rem)',
            paddingLeft: 'clamp(0.875rem, 2.5vw, 1rem)',
            paddingRight: 'clamp(0.875rem, 2.5vw, 1rem)'
          }}
        >
          <div className="flex flex-col w-full" style={{ gap: 'clamp(0.5rem, 1.5vw, 0.625rem)', minHeight: 'min-content', width: '100%' }}>
            {/* Top Row: Left Side + Right Side */}
            <div className="flex justify-between items-start gap-2.5 w-full">
              {user ? (
                <div className="flex flex-col gap-1.5 flex-1 min-w-0 pr-1">
                  <div className="flex items-center gap-1.5 p-1 bg-slate-50/80 rounded-lg">
                    {user.profilePhoto ? (
                      <img
                        src={user.profilePhoto}
                        alt={user.name || user.username || 'User'}
                        className="w-7 h-7 rounded-full object-cover shrink-0 border border-[#00C5B5]/60 shadow-xs"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                          if (e.currentTarget.nextSibling) {
                            e.currentTarget.nextSibling.style.display = 'flex';
                          }
                        }}
                      />
                    ) : null}
                    <div
                      className={`w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0 ${user.profilePhoto ? 'hidden' : ''}`}
                    >
                      {(user.name || user.username || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-[11px] font-bold text-slate-800 truncate">{user.name || user.username}</span>
                    </div>
                  </div>
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    className="text-white rounded-lg font-bold py-1.5 px-2 text-center text-[10px] w-full"
                    style={{
                      backgroundColor: '#071C46',
                      boxShadow: 'var(--shadow-soft)',
                    }}
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      onNavigate('portals');
                    }}
                  >
                    Go to My Portals
                  </motion.button>
                </div>
              ) : (
                <div className="flex flex-col gap-1.5 flex-1 min-w-0 pr-1">
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    className="text-white rounded-lg font-bold py-1.5 px-2 text-center text-[11px] w-full"
                    style={{
                      backgroundColor: '#071C46',
                      boxShadow: 'var(--shadow-soft)',
                    }}
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      onNavigate('login');
                    }}
                  >
                    Sign In
                  </motion.button>
                  <button
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      onOpenInstall?.();
                    }}
                    style={{
                      border: '1.5px solid #2563eb',
                      backgroundColor: 'rgba(239, 246, 255, 0.7)'
                    }}
                    className="w-full py-1.5 px-1.5 rounded-lg hover:bg-blue-100 transition-all flex items-center justify-center gap-1.5 text-blue-600 font-bold text-[10px] cursor-pointer shadow-xs"
                  >
                    <img src="/CRM-APP-logo.png" alt="App Logo" className="w-3.5 h-3.5 rounded-xs object-contain" />
                    <span className="truncate">Download & Install App</span>
                  </button>
                </div>
              )}

              {/* Right Side: Home, Our Portals, About Us */}
              <div className="flex flex-col items-start shrink-0 pl-1" style={{ gap: '0.2rem' }}>
                <a
                  href="#home"
                  className="font-medium text-sm text-left"
                  style={{
                    color: 'var(--color-text-muted)',
                    fontSize: 'clamp(0.8125rem, 2vw, 0.875rem)',
                    paddingTop: '0.15rem',
                    paddingBottom: '0.15rem'
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    setIsMobileMenuOpen(false);
                    onNavigate('home');
                  }}
                >
                  Home
                </a>

                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onNavigate('portals');
                  }}
                  className="font-medium text-sm flex items-center justify-start bg-transparent border-none cursor-pointer text-left"
                  style={{
                    color: 'var(--color-text-muted)',
                    fontSize: 'clamp(0.8125rem, 2vw, 0.875rem)',
                    paddingTop: '0.15rem',
                    paddingBottom: '0.15rem'
                  }}
                >
                  Our Portals
                </button>

                <a
                  href="#about"
                  className="font-medium text-sm text-left"
                  style={{
                    color: 'var(--color-text-muted)',
                    fontSize: 'clamp(0.8125rem, 2vw, 0.875rem)',
                    paddingTop: '0.15rem',
                    paddingBottom: '0.15rem'
                  }}
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onNavigate('home');
                  }}
                >
                  About Us
                </a>
              </div>
            </div>

            {/* Download App & Sign Out Section - Only rendered when logged in */}
            {user && (
              <div className="flex flex-col gap-1.5 w-full pt-1.5 border-t border-slate-100">
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenInstall?.();
                  }}
                  style={{
                    border: '1.5px solid #2563eb',
                    backgroundColor: 'rgba(239, 246, 255, 0.7)'
                  }}
                  className="w-full py-1.5 px-2.5 rounded-lg hover:bg-blue-100 transition-all flex items-center justify-center gap-1.5 text-blue-600 font-bold text-[11px] cursor-pointer shadow-xs"
                >
                  <img src="/CRM-APP-logo.png" alt="App Logo" className="w-4 h-4 rounded-xs object-contain" />
                  <span>Download & Install App</span>
                </button>

                {onLogout && (
                  <button
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      setShowLogoutModal(true);
                    }}
                    className="w-full py-1.5 rounded-lg border border-red-200 text-red-600 font-bold text-[11px] flex items-center justify-center gap-1.5 hover:bg-red-50 cursor-pointer"
                  >
                    <LogOut size={12} />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* Logout Confirmation Modal */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {showLogoutModal && (
            <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 overflow-y-auto">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowLogoutModal(false)}
                className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm cursor-pointer"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.2 }}
                className="relative bg-white rounded-2xl sm:rounded-3xl p-5 sm:p-7 max-w-sm sm:max-w-md w-full shadow-2xl border border-slate-200/90 z-10 overflow-hidden my-auto"
              >
                <button
                  onClick={() => setShowLogoutModal(false)}
                  className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                  aria-label="Close"
                >
                  <X size={18} />
                </button>

                <div className="flex items-center sm:items-start gap-3.5 sm:gap-4">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-red-50 border border-red-100 text-red-600 flex items-center justify-center shrink-0">
                    <LogOut size={20} className="translate-x-0.5" />
                  </div>
                  <div className="pr-5 flex-1">
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug">
                      Sign Out Confirmation
                    </h3>
                    <p className="hidden sm:block text-slate-500 text-xs sm:text-sm mt-1 sm:mt-1.5 leading-relaxed">
                      Are you sure you want to sign out of your Campo CRM session?
                    </p>
                  </div>
                </div>

                <div className="mt-5 sm:mt-6 flex items-center gap-2.5 sm:gap-3 pt-3.5 sm:pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowLogoutModal(false)}
                    style={{ backgroundColor: '#f1f5f9', color: '#334155' }}
                    className="hidden sm:inline-flex sm:flex-1 items-center justify-center px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-colors cursor-pointer border border-slate-200 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowLogoutModal(false);
                      if (onLogout) onLogout();
                    }}
                    style={{ backgroundColor: '#dc2626', color: '#ffffff' }}
                    className="w-full sm:flex-1 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-md shadow-red-600/25 transition-all cursor-pointer flex items-center justify-center gap-2 hover:bg-red-700"
                  >
                    <LogOut size={15} style={{ color: '#ffffff' }} />
                    <span style={{ color: '#ffffff' }}>Yes, Sign Out</span>
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </nav>
  );
};

export default Navbar;
