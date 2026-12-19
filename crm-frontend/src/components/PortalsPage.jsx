import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ArrowRight, Lock, LogOut, Sparkles, Loader2,
    AlertCircle, ArrowUpRight, Search, ShieldCheck, X,
    BookOpen, Users, ClipboardCheck, ReceiptText, Home, CreditCard,
    UserCircle, Box, Bus, UserPlus, UserCheck, GraduationCap,
    Library, Wrench, Layers
} from 'lucide-react';

const PORTAL_ICON_MAP = {
    'academic-portal': BookOpen,
    'admissions-crm': Users,
    'examination-portal': ClipboardCheck,
    'fee-management': ReceiptText,
    'hostel-automation': Home,
    'hrms': CreditCard,
    'student-portal': UserCircle,
    'stationary-management': Box,
    'transport-management': Bus,
    'staff-recruitment': UserPlus,
    'sams': UserCheck,
    'crt-portal': GraduationCap,
    'library-management': Library,
    'maintenance-portal': Wrench
};

const PortalsPage = ({ user, portals = [], organization = null, loadingPortals = false, onBack, onPortalClick, onLoginClick, onLogout, launchingPortalId, launchError }) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [showLogoutModal, setShowLogoutModal] = useState(false);

    const portalDetails = useMemo(() => {
        return portals.map((portal) => {
            const portalId = portal.portalId || portal.id;
            return {
                ...portal,
                portalId,
                icon: PORTAL_ICON_MAP[portalId] || Layers,
                color: portal.color || '#071C46'
            };
        });
    }, [portals]);

    // Check authorization for a portal - strictly HRMS super_admin has access to all portals
    const isPortalAuthorized = (portalId) => {
        if (!user) return true; // when viewing public catalog without logging in
        if (user.isSuperAdmin === true || (user.databaseSource === 'hrms' && (user.role === 'super_admin' || user.role === 'superadmin'))) return true;
        return Array.isArray(user.portals) && user.portals.includes(portalId);
    };

    // Strictly resolve portals accessible to this user
    const accessiblePortals = useMemo(() => {
        if (!user) return portalDetails;
        return portalDetails.filter((portal) => isPortalAuthorized(portal.portalId));
    }, [user, portalDetails]);

    // Apply search filter if query is typed
    const filteredPortals = useMemo(() => {
        if (!searchQuery.trim()) return accessiblePortals;
        return accessiblePortals.filter((portal) =>
            portal.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            portal.category.toLowerCase().includes(searchQuery.toLowerCase())
        );
    }, [accessiblePortals, searchQuery]);

    return (
        <div className="min-h-screen bg-[#F7F9FC] relative overflow-hidden font-['Poppins',sans-serif]" style={{
            paddingTop: 'clamp(75px, 10vw, 95px)',
            paddingBottom: 'clamp(3rem, 6vw, 5rem)'
        }}>
            {/* Professional Corporate Background Grid & Ambiance */}
            <div
                className="absolute inset-0 pointer-events-none opacity-50"
                style={{
                    backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.3) 1.2px, transparent 1.2px)',
                    backgroundSize: '24px 24px'
                }}
            />
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
                <div
                    className="absolute -top-[15%] left-[10%] w-[550px] h-[450px] rounded-full blur-[140px] opacity-[0.08]"
                    style={{ backgroundColor: '#00C5B5' }}
                />
                <div
                    className="absolute top-[25%] -right-[5%] w-[500px] h-[500px] rounded-full blur-[150px] opacity-[0.07]"
                    style={{ backgroundColor: '#0284c7' }}
                />
                <div
                    className="absolute bottom-[5%] left-[5%] w-[450px] h-[450px] rounded-full blur-[130px] opacity-[0.06]"
                    style={{ backgroundColor: '#7c3aed' }}
                />
            </div>

            <div className="section-container px-4 sm:px-8 lg:px-12 relative z-10 max-w-7xl mx-auto">
                {/* Authenticated Dashboard Header - Neatly aligned, non-card layout */}
                {user ? (
                    <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3 }}
                        className="mb-8 sm:mb-10"
                    >
                        {/* Profile Bar */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 sm:pb-5 border-b border-slate-200/80">
                            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                                {/* Profile Photo: replaced to navbar menu button on mobile, shown on sm: and up */}
                                <div className="hidden sm:block shrink-0">
                                    {user.profilePhoto ? (
                                        <img
                                            src={user.profilePhoto}
                                            alt={user.name || user.username || 'User'}
                                            className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border-2 border-[#00C5B5]/40 shadow-sm"
                                            referrerPolicy="no-referrer"
                                            onError={(e) => {
                                                e.currentTarget.style.display = 'none';
                                                if (e.currentTarget.nextSibling) {
                                                    e.currentTarget.nextSibling.style.display = 'flex';
                                                }
                                            }}
                                        />
                                    ) : null}
                                    <div className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-[#071C46] to-[#00C5B5] flex items-center justify-center text-white text-lg sm:text-xl font-black shadow-md ${user.profilePhoto ? 'hidden' : ''}`}>
                                        {(user.name || user.username || 'U').charAt(0).toUpperCase()}
                                    </div>
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-lg sm:text-sm font-bold text-[#009E91] tracking-tight leading-tight mb-0.5">
                                        Welcome,
                                    </p>
                                    <h1 className="text-[13px] sm:text-xl md:text-2xl font-bold sm:font-black text-slate-800 sm:text-slate-900 tracking-tight leading-tight truncate">
                                        {user.name || user.username || (organization?.organizationName ? `${organization.organizationName} Member` : 'Campus Member')}
                                    </h1>
                                    <p className="flex text-slate-500 text-[11px] sm:text-sm mt-0.5 font-medium items-center gap-1.5 truncate">
                                        <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                                        <span className="truncate">
                                            <span className="hidden sm:inline">Authenticated Session · </span>
                                            {user.email || user.username}
                                        </span>
                                    </p>
                                </div>
                            </div>

                            {/* Session stats */}
                            <div className="flex items-center gap-2.5 self-stretch sm:self-auto justify-start sm:justify-end flex-wrap">
                                <div className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-xs">
                                    <ShieldCheck size={15} className="text-emerald-600 shrink-0" />
                                    <span>{accessiblePortals.length} Your Authorized Applications</span>
                                </div>
                            </div>
                        </div>

                        {/* Category Subtitle */}
                        <div className="pt-4 sm:pt-5 flex items-center justify-between">
                            <div className="text-xs sm:text-sm font-extrabold text-slate-800 flex items-center gap-2">
                               
                           
                            </div>
                        </div>
                    </motion.div>
                ) : (
                    /* Logged-Out Header - Clean heading and search */
                    <div className="mb-6 sm:mb-10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 pb-4 sm:pb-5 border-b border-slate-200/80">
                        <h1 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 tracking-tight text-center sm:text-left">
                            Campus Applications & Portals
                        </h1>

                        {/* Search Bar - Full width on mobile */}
                        <div className="relative w-full sm:w-72">
                            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search portals..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200/90 focus:border-[#00C5B5] focus:ring-2 focus:ring-[#00C5B5]/20 text-sm font-medium outline-none transition-all bg-white shadow-xs"
                            />
                        </div>
                    </div>
                )}

                {/* Error Banner */}
                {launchError && (
                    <motion.div
                        initial={{ opacity: 0, y: -5 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-3 shadow-sm text-sm font-semibold"
                    >
                        <AlertCircle size={18} className="text-red-600 shrink-0" />
                        <span>{launchError}</span>
                    </motion.div>
                )}

                {/* Applications Grid: Strictly the user's accessible portals */}
                {loadingPortals ? (
                    <div className="text-center py-16 bg-white rounded-3xl border border-slate-200">
                        <Loader2 size={36} className="mx-auto text-[#009E91] animate-spin mb-3" />
                        <h3 className="text-base font-bold text-slate-800">Loading applications...</h3>
                        <p className="text-slate-500 text-xs sm:text-sm mt-1">
                            Fetching configured portals for your organization.
                        </p>
                    </div>
                ) : filteredPortals.length === 0 ? (
                    <div className="text-center py-16 bg-white rounded-3xl border border-slate-200">
                        <Lock size={40} className="mx-auto text-slate-300 mb-3" />
                        <h3 className="text-base font-bold text-slate-800">No applications found</h3>
                        <p className="text-slate-500 text-xs sm:text-sm mt-1 max-w-sm mx-auto">
                            {user
                                ? 'No assigned portals matched your search query.'
                                : 'No portals available at this time.'}
                        </p>
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                className="mt-3 text-xs font-bold text-[#009E91] hover:underline cursor-pointer"
                            >
                                Clear search
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4.5 items-stretch">
                        {filteredPortals.map((portal, index) => {
                            const isLaunching = launchingPortalId === portal.portalId;

                            return (
                                <PortalAppCard
                                    key={portal.portalId}
                                    portal={portal}
                                    index={index}
                                    totalCount={filteredPortals.length}
                                    user={user}
                                    isLaunching={isLaunching}
                                    onPortalClick={onPortalClick}
                                    onLoginClick={onLoginClick}
                                />
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Sign Out Confirmation Modal */}
            <AnimatePresence>
                {showLogoutModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                        {/* Backdrop */}
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setShowLogoutModal(false)}
                            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm cursor-pointer"
                        />

                        {/* Modal Dialog */}
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 10 }}
                            transition={{ duration: 0.2 }}
                            className="relative bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl border border-slate-200/90 z-10 overflow-hidden"
                        >
                            <button
                                onClick={() => setShowLogoutModal(false)}
                                className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                                aria-label="Close"
                            >
                                <X size={18} />
                            </button>

                            <div className="flex items-start gap-4">
                                <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-100 text-red-600 flex items-center justify-center shrink-0">
                                    <LogOut size={22} className="translate-x-0.5" />
                                </div>
                                <div className="pr-6">
                                    <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                                        Sign Out Confirmation
                                    </h3>
                                    <p className="text-slate-500 text-sm mt-1.5 leading-relaxed">
                                        Are you sure you want to sign out of your Campo CRM session?
                                    </p>
                                </div>
                            </div>

                            <div className="mt-6 flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 sm:gap-3 pt-4 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setShowLogoutModal(false)}
                                    style={{ backgroundColor: '#f1f5f9', color: '#334155' }}
                                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl font-bold text-sm transition-colors cursor-pointer border border-slate-200"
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
                                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl font-bold text-sm shadow-md shadow-red-600/25 transition-all cursor-pointer flex items-center justify-center gap-2"
                                >
                                    <LogOut size={16} style={{ color: '#ffffff' }} />
                                    <span style={{ color: '#ffffff' }}>Yes, Sign Out</span>
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
};

const PortalAppCard = ({
    portal,
    index = 0,
    totalCount = 6,
    user,
    isLaunching,
    onPortalClick,
    onLoginClick
}) => {
    const handleCardClick = (e) => {
        e.preventDefault();
        if (!user) {
            if (onLoginClick) onLoginClick();
            return;
        }
        if (onPortalClick) {
            onPortalClick(portal);
        }
    };

    const IconComponent = portal.icon || Layers;

    return (
        <motion.div
            whileHover={{ y: -3 }}
            transition={{ duration: 0.2 }}
            onClick={handleCardClick}
            className="group bg-white rounded-2xl border border-slate-200/90 hover:border-[#00C5B5] shadow-[0_1px_2px_rgba(7,28,70,0.04),0_8px_24px_-10px_rgba(7,28,70,0.08)] hover:shadow-[0_16px_36px_-10px_rgba(7,28,70,0.14)] cursor-pointer flex flex-col h-full w-full p-3.5 sm:p-5 transition-all duration-300"
        >
            {/* Campo Icon & Heading Header */}
            <div className="flex items-center gap-3 mb-2.5 sm:mb-3">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-100/90 text-[#071C46] group-hover:bg-[#071C46] group-hover:text-white flex items-center justify-center transition-colors duration-200 shrink-0">
                    <IconComponent className="w-5 h-5 sm:w-5.5 sm:h-5.5" />
                </div>
                <h3 className="text-xs sm:text-[15px] font-bold text-[#071C46] tracking-tight group-hover:text-[#009E91] transition-colors leading-snug line-clamp-2">
                    {portal.title}
                </h3>
            </div>

            {/* Structured Content & Launch Button */}
            <div className="flex flex-col flex-1">
                <div>
                    {/* Mobile-Only Launch button */}
                    <div className="flex sm:hidden flex-col gap-2 mt-1">
                        <div className="w-full">
                            {isLaunching ? (
                                <div className="w-full py-1.5 px-2 rounded-lg font-bold text-[11px] flex items-center justify-center gap-1 border border-[#00C5B5]/40 bg-teal-50 text-[#009E91]">
                                    <Loader2 size={11} className="animate-spin" />
                                    <span>Launching...</span>
                                </div>
                            ) : (
                                <div className="relative overflow-hidden w-full py-1.5 px-2 rounded-lg font-semibold text-[11px] flex items-center justify-center bg-[#071C46] text-white shadow-xs transition-all active:scale-95">
                                    <span className="tracking-wide relative z-10 whitespace-nowrap">
                                        {user ? 'Launch' : 'Sign In'}
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Desktop-Only Description: Hidden on mobile */}
                    <p className="hidden sm:block text-xs text-slate-500 font-normal leading-relaxed line-clamp-2 min-h-[2.25rem]">
                        {portal.description}
                    </p>
                </div>

                {/* Desktop 1-Click Launch Button */}
                <div className="hidden sm:block mt-auto pt-3.5 mt-4 border-t border-slate-100">
                    {isLaunching ? (
                        <div className="w-full py-2 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 border border-[#00C5B5]/40 bg-teal-50 text-[#009E91]">
                            <Loader2 size={13} className="animate-spin" />
                            <span>Launching SSO...</span>
                        </div>
                    ) : (
                        <div className="w-full py-2 px-3.5 rounded-xl font-semibold text-xs flex items-center justify-between bg-[#071C46] group-hover:bg-[#0B2452] text-white shadow-xs transition-all duration-200 cursor-pointer">
                            <span className="tracking-wide">
                                {user ? 'Launch Application' : 'Sign In to Launch'}
                            </span>
                            {user ? (
                                <ArrowUpRight
                                    size={14}
                                    className="text-[#00C5B5] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0"
                                />
                            ) : (
                                <ArrowRight
                                    size={14}
                                    className="text-[#00C5B5] group-hover:translate-x-0.5 transition-transform shrink-0"
                                />
                            )}
                        </div>
                    )}
                </div>
            </div>
        </motion.div>
    );
};

export default PortalsPage;
