import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Bookmark,
  Menu,
  X,
  Film,
  Tv,
  PlaySquare,
  Sparkles,
  ChevronDown,
  LogOut,
  Users,
  History,
  Check,
  Flower2,
  Settings,
  Flame,
  Bell,
  HelpCircle,
  BookOpen,
} from 'lucide-react';
import { NavTab, User, UserProfile } from '../types';
import { useI18n } from '../i18n';

interface NavbarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onSearch: (query: string) => void;
  searchQuery: string;
  currentUser: User | null;
  currentProfile: UserProfile | null;
  onOpenAuth: () => void;
  onOpenProfileModal: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
  onSwitchProfile: (profileId: string) => void;
  huakaiEnabled: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  onSelectTab,
  onSearch,
  searchQuery,
  currentUser,
  currentProfile,
  onOpenAuth,
  onOpenProfileModal,
  onOpenSettings,
  onLogout,
  onSwitchProfile,
  huakaiEnabled,
}) => {
  const { t } = useI18n();
  const [isScrolled, setIsScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [bellDropdownOpen, setBellDropdownOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Authentic Netflix Main Navigation Structure
  const navItems: { tab: NavTab; label: string; icon: React.ReactNode }[] = [
    { tab: 'home', label: t('home'), icon: <Sparkles className="w-4 h-4 mr-1.5" /> },
    { tab: 'tv', label: t('tvShows'), icon: <Tv className="w-4 h-4 mr-1.5" /> },
    { tab: 'movies', label: t('movies'), icon: <Film className="w-4 h-4 mr-1.5" /> },
    { tab: 'anime', label: t('anime'), icon: <PlaySquare className="w-4 h-4 mr-1.5" /> },
    { tab: 'netflix', label: t('tabNetflix'), icon: <Flame className="w-4 h-4 mr-1.5 text-[#E50914]" /> },
    { tab: 'variety', label: t('variety'), icon: <Sparkles className="w-4 h-4 mr-1.5" /> },
    { tab: 'books', label: t('books'), icon: <BookOpen className="w-4 h-4 mr-1.5 text-emerald-400" /> },
    { tab: 'huakai', label: t('huakai'), icon: <Flower2 className="w-4 h-4 mr-1.5 text-pink-400" /> },
    { tab: 'mylist', label: t('myList'), icon: <Bookmark className="w-4 h-4 mr-1.5" /> },
  ];

  const visibleNavItems = navItems.filter((item) => item.tab !== 'huakai' || huakaiEnabled);

  const handleMyListClick = () => {
    if (!currentUser) {
      onOpenAuth();
    } else {
      onSelectTab('mylist');
    }
  };

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-40 transition-colors duration-400 safe-top ${
          isScrolled
            ? 'bg-[#141414] shadow-xl'
            : 'bg-gradient-to-b from-black/80 via-black/40 to-transparent'
        }`}
      >
        <div className="max-w-[1920px] mx-auto px-4 sm:px-8 lg:px-12 safe-left safe-right h-16 sm:h-[68px] flex items-center justify-between">
          {/* Left Brand & Navigation */}
          <div className="flex items-center space-x-4 sm:space-x-6 lg:space-x-10">
            {/* Mobile menu trigger */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="sm:hidden p-1.5 text-gray-200 hover:text-white"
              aria-label="Menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>

            {/* Authentic Netflix Logo */}
            <div
              onClick={() => {
                onSelectTab('home');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex items-center cursor-pointer select-none group"
            >
              <span
                className="text-[#E50914] font-black text-2xl sm:text-3xl tracking-wide group-hover:opacity-90 transition-opacity"
                style={{
                  fontFamily: "'Bebas Neue', Impact, 'Arial Black', sans-serif",
                  letterSpacing: '1.5px',
                  display: 'inline-block',
                  transform: 'scaleY(1.05)',
                }}
              >
                NETFLEX
              </span>
            </div>

            {/* Desktop & Tablet Nav Links (Clean Typography Without Emoji Icons, True Netflix Style) */}
            <nav className="hidden sm:flex items-center space-x-4 md:space-x-5 lg:space-x-6 text-[13px] md:text-sm">
              {visibleNavItems.map((item) => (
                <button
                  key={item.tab}
                  onClick={() => {
                    if (item.tab === 'mylist' && !currentUser) {
                      onOpenAuth();
                    } else {
                      onSelectTab(item.tab);
                    }
                  }}
                  className={`transition-colors duration-250 py-1 ${
                    currentTab === item.tab
                      ? 'text-white font-bold'
                      : item.tab === 'huakai'
                      ? 'text-pink-400 hover:text-pink-300 font-semibold'
                      : 'text-[#e5e5e5] hover:text-[#b3b3b3] font-normal'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          {/* Right Actions: Expandable Search, Notifications Bell, Settings, Netflix Profile */}
          <div className="flex items-center space-x-3 sm:space-x-5">
            {/* Expandable Search Bar (True Netflix Experience) */}
            <div className="relative flex items-center">
              {searchOpen ? (
                <div className="flex items-center bg-black/90 border border-white/80 px-2.5 py-1 rounded-[2px] transition-all duration-300 w-36 sm:w-56 md:w-64 shadow-lg">
                  <Search className="w-4 h-4 text-white flex-shrink-0 mr-2" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      onSearch(e.target.value);
                      if (currentTab !== 'search') onSelectTab('search');
                    }}
                    placeholder={t('searchPlaceholder')}
                    className="bg-transparent text-white text-xs sm:text-sm focus:outline-none w-full placeholder:text-gray-400"
                  />
                  {searchQuery ? (
                    <button
                      onClick={() => onSearch('')}
                      className="text-gray-400 hover:text-white ml-1 p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      onClick={() => setSearchOpen(false)}
                      className="text-gray-400 hover:text-white ml-1 p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => {
                    setSearchOpen(true);
                    setTimeout(() => searchInputRef.current?.focus(), 80);
                  }}
                  className="p-1.5 text-gray-200 hover:text-white transition-colors cursor-pointer"
                  aria-label={t('search')}
                  title={t('search')}
                >
                  <Search className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Netflix Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setBellDropdownOpen(!bellDropdownOpen)}
                className="p-1.5 text-gray-200 hover:text-white transition-colors relative cursor-pointer"
                title={t('notificationsTitle')}
                aria-label={t('notificationsTitle')}
              >
                <Bell className="w-5 h-5" />
                <span className="absolute top-1 right-1 w-2 h-2 bg-[#E50914] rounded-full ring-2 ring-[#141414]" />
              </button>

              {bellDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setBellDropdownOpen(false)}
                  />
                  <div className="absolute right-0 mt-3 w-72 sm:w-80 bg-[#141414]/95 border border-white/15 rounded-[4px] shadow-2xl py-2 z-40 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-4 py-2 border-b border-white/10 flex items-center justify-between">
                      <span className="text-xs font-bold text-white uppercase tracking-wider">
                        {t('notificationsHeader')}
                      </span>
                      <span className="text-[10px] text-[#E50914] font-semibold">
                        {t('notificationsUpdatedToday')}
                      </span>
                    </div>
                    <div className="p-3 text-xs text-gray-300 space-y-2.5">
                      <div
                        onClick={() => {
                          onSelectTab('anime');
                          setBellDropdownOpen(false);
                        }}
                        className="p-2 rounded bg-white/5 hover:bg-white/10 transition-colors cursor-pointer flex items-start gap-2.5"
                      >
                        <span className="text-base flex-shrink-0">🌸</span>
                        <div>
                          <p className="text-white font-semibold">{t('notifAnimeTitle')}</p>
                          <p className="text-[11px] text-gray-400 mt-0.5">
                            {t('notifAnimeDesc')}
                          </p>
                        </div>
                      </div>
                      <div
                        onClick={() => {
                          onSelectTab('mylist');
                          setBellDropdownOpen(false);
                        }}
                        className="p-2 rounded bg-white/5 hover:bg-white/10 transition-colors cursor-pointer flex items-start gap-2.5"
                      >
                        <span className="text-base flex-shrink-0">📥</span>
                        <div>
                          <p className="text-white font-semibold">{t('notifOfflineTitle')}</p>
                          <p className="text-[11px] text-gray-400 mt-0.5">
                            {t('notifOfflineDesc')}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Quick Settings Shortcut */}
            <button
              onClick={onOpenSettings}
              className="p-1.5 text-gray-200 hover:text-white transition-colors cursor-pointer"
              title={t('settings')}
              aria-label={t('settings')}
            >
              <Settings className="w-5 h-5" />
            </button>

            {/* Profile Menu or Netflix Sign In Button */}
            {currentUser ? (
              <div className="relative">
                <button
                  onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                  className="flex items-center space-x-1.5 focus:outline-none group"
                >
                  <img
                    src={
                      currentProfile?.avatar ||
                      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces'
                    }
                    alt={currentProfile?.name || 'Profile'}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded object-cover border border-white/20 group-hover:border-white transition-all shadow-md"
                  />
                  <ChevronDown className="w-3.5 h-3.5 text-gray-400 group-hover:text-white transition-transform" />
                </button>

                {/* Netflix Profile Dropdown */}
                {profileDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setProfileDropdownOpen(false)}
                    />
                    <div className="absolute right-0 mt-3 w-56 bg-black/95 border border-white/15 rounded-lg shadow-2xl py-2 z-40 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150">
                      {/* Current user header */}
                      <div className="px-4 py-2 border-b border-white/10">
                        <p className="text-xs text-gray-400">{t('loggedInAs')}</p>
                        <p className="text-sm font-bold text-white truncate">
                          {currentProfile?.name}
                        </p>
                        <p className="text-[11px] text-gray-500 truncate">{currentUser.email}</p>
                      </div>

                      {/* Profile list switch */}
                      <div className="py-1">
                        {currentUser.profiles.map((p) => {
                          const isActive = p.id === currentUser.currentProfileId;
                          return (
                            <button
                              key={p.id}
                              onClick={() => {
                                onSwitchProfile(p.id);
                                setProfileDropdownOpen(false);
                              }}
                              className={`flex items-center justify-between w-full px-4 py-2 text-xs transition-colors ${
                                isActive
                                  ? 'bg-white/10 text-white font-bold'
                                  : 'text-gray-300 hover:bg-white/5 hover:text-white'
                              }`}
                            >
                              <div className="flex items-center space-x-2.5">
                                <img
                                  src={p.avatar}
                                  alt={p.name}
                                  className="w-6 h-6 rounded object-cover"
                                />
                                <span>{p.name}</span>
                              </div>
                              {isActive && <Check className="w-3.5 h-3.5 text-[#E50914]" />}
                            </button>
                          );
                        })}
                      </div>

                      {/* Action links */}
                      <div className="border-t border-white/10 pt-1">
                        <button
                          onClick={() => {
                            setProfileDropdownOpen(false);
                            onOpenProfileModal();
                          }}
                          className="flex items-center w-full px-4 py-2 text-xs text-gray-300 hover:bg-white/5 hover:text-white"
                        >
                          <Users className="w-3.5 h-3.5 mr-2 text-gray-400" />
                          {t('switchProfile')}
                        </button>

                        <button
                          onClick={() => {
                            setProfileDropdownOpen(false);
                            onSelectTab('mylist');
                          }}
                          className="flex items-center w-full px-4 py-2 text-xs text-gray-300 hover:bg-white/5 hover:text-white"
                        >
                          <History className="w-3.5 h-3.5 mr-2 text-gray-400" />
                          {t('myList')}
                        </button>

                        <button
                          onClick={() => {
                            setProfileDropdownOpen(false);
                            onOpenSettings();
                          }}
                          className="flex items-center w-full px-4 py-2 text-xs text-gray-300 hover:bg-white/5 hover:text-white"
                        >
                          <Settings className="w-3.5 h-3.5 mr-2 text-gray-400" />
                          {t('settings')}
                        </button>
                      </div>

                      {/* Sign Out */}
                      <div className="border-t border-white/10 mt-1 pt-1">
                        <button
                          onClick={() => {
                            setProfileDropdownOpen(false);
                            onLogout();
                          }}
                          className="flex items-center w-full px-4 py-2 text-xs text-red-400 hover:bg-red-500/10 hover:text-red-300"
                        >
                          <LogOut className="w-3.5 h-3.5 mr-2" />
                          {t('signOut')}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button
                onClick={onOpenAuth}
                className="bg-[#E50914] hover:bg-[#b80710] text-white text-xs sm:text-sm font-bold px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-md transition-all shadow-md hover:scale-105 active:scale-95"
              >
                {t('signIn')}
              </button>
            )}
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="sm:hidden bg-[#141414]/98 border-b border-white/10 px-4 py-4 space-y-2 backdrop-blur-xl">
            {visibleNavItems.map((item) => (
              <button
                key={item.tab}
                onClick={() => {
                  if (item.tab === 'mylist' && !currentUser) {
                    onOpenAuth();
                  } else {
                    onSelectTab(item.tab);
                  }
                  setMobileMenuOpen(false);
                }}
                className={`flex items-center w-full px-3 py-2.5 rounded-lg text-sm transition-all ${
                  currentTab === item.tab
                    ? 'bg-[#E50914] text-white font-semibold'
                    : 'text-gray-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}

            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenSettings();
              }}
              className="flex items-center w-full px-3 py-2.5 rounded-lg text-sm text-gray-300 hover:bg-white/5 hover:text-white transition-all"
            >
              <Settings className="w-4 h-4 mr-2 text-gray-400" />
              {t('settings')}
            </button>

            {!currentUser && (
              <div className="pt-2">
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth();
                  }}
                  className="w-full bg-[#E50914] text-white font-bold py-2 rounded-lg text-sm"
                >
                  {t('signIn')}
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Mobile Bottom Navigation Bar for Native App Feel */}
      <nav
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#141414]/95 backdrop-blur-lg border-t border-white/10 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom,0px))] flex justify-around shadow-2xl"
        style={{
          transform: 'translate3d(0, 0, 0)',
          WebkitTransform: 'translate3d(0, 0, 0)',
          WebkitBackfaceVisibility: 'hidden',
          backfaceVisibility: 'hidden',
          willChange: 'transform',
        }}
      >
        <button
          onClick={() => onSelectTab('home')}
          className={`flex flex-col items-center py-1 px-2 text-[10px] ${
            currentTab === 'home' ? 'text-[#E50914]' : 'text-gray-400'
          }`}
        >
          <Sparkles className="w-5 h-5 mb-0.5" />
          {t('home')}
        </button>
        <button
          onClick={() => onSelectTab('netflix')}
          className={`flex flex-col items-center py-1 px-2 text-[10px] ${
            currentTab === 'netflix' ? 'text-[#E50914]' : 'text-gray-400'
          }`}
        >
          <Flame className="w-5 h-5 mb-0.5 text-[#E50914]" />
          Netflix
        </button>
        <button
          onClick={() => onSelectTab('movies')}
          className={`flex flex-col items-center py-1 px-2 text-[10px] ${
            currentTab === 'movies' ? 'text-[#E50914]' : 'text-gray-400'
          }`}
        >
          <Film className="w-5 h-5 mb-0.5" />
          {t('movies')}
        </button>
        <button
          onClick={() => onSelectTab('tv')}
          className={`flex flex-col items-center py-1 px-2 text-[10px] ${
            currentTab === 'tv' ? 'text-[#E50914]' : 'text-gray-400'
          }`}
        >
          <Tv className="w-5 h-5 mb-0.5" />
          {t('tvShows')}
        </button>
        <button
          onClick={() => onSelectTab('anime')}
          className={`flex flex-col items-center py-1 px-2 text-[10px] ${
            currentTab === 'anime' ? 'text-[#E50914]' : 'text-gray-400'
          }`}
        >
          <PlaySquare className="w-5 h-5 mb-0.5" />
          {t('anime')}
        </button>
        {huakaiEnabled && (
          <button
            onClick={() => onSelectTab('huakai')}
            className={`flex flex-col items-center py-1 px-2 text-[10px] ${
              currentTab === 'huakai' ? 'text-[#E50914]' : 'text-gray-400'
            }`}
          >
            <Flower2 className="w-5 h-5 mb-0.5" />
            {t('huakai')}
          </button>
        )}
        <button
          onClick={() => {
            onSelectTab('search');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex flex-col items-center py-1 px-2 text-[10px] ${
            currentTab === 'search' ? 'text-[#E50914]' : 'text-gray-400'
          }`}
        >
          <Search className="w-5 h-5 mb-0.5" />
          {t('search')}
        </button>
        <button
          onClick={handleMyListClick}
          className={`flex flex-col items-center py-1 px-2 text-[10px] ${
            currentTab === 'mylist' ? 'text-[#E50914]' : 'text-gray-400'
          }`}
        >
          <Bookmark className="w-5 h-5 mb-0.5" />
          {t('myList')}
        </button>
      </nav>
    </>
  );
};
