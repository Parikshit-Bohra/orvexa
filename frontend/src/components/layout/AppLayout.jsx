import { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import {
  Plus,
  Compass,
  BookOpen,
  Layers,
  User,
  Bell,
  Search,
  Globe,
  ChevronDown,
  Sun,
  Moon,
  MessageSquare,
  FileText,
  LogOut,
} from 'lucide-react';
import LeftSidebar from './LeftSidebar';
import RightSidebar from './RightSidebar';
import CreateModal from '../common/CreateModal';
import GuestGateModal from '../auth/GuestGateModal';
import Avatar from '../common/Avatar';
import { apiGet, setOnGuestPreviewExpired } from '../../api/client';
import { useAuth } from '../../hooks/useAuth';
import { FeedLayoutProvider } from '../../context/FeedLayoutContext';

const SEARCH_SCOPES = ['All', 'Posts', 'Discussions', 'Knowledge'];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [menuState, setMenuState] = useState({ path: '', openMenu: null });
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createDefaultType, setCreateDefaultType] = useState('Post');
  const [createCircleId, setCreateCircleId] = useState(null);
  const [createModalNonce, setCreateModalNonce] = useState(0);
  const [toastMessage, setToastMessage] = useState('');
  const [guestGateOpen, setGuestGateOpen] = useState(false);
  const [leftSidebarPinned, setLeftSidebarPinned] = useState(false);
  const [rightSidebarPinned, setRightSidebarPinned] = useState(false);
  const [newButtonCompact, setNewButtonCompact] = useState(false);
  const [searchMaxWidth, setSearchMaxWidth] = useState(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState('All');
  const [unreadCount, setUnreadCount] = useState(0);

  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem('orvexa_dark_mode') === 'true';
  });
  const [feedLayout, setFeedLayout] = useState(() => {
    return localStorage.getItem('orvexa_feed_layout') === 'grid' ? 'grid' : 'single';
  });

  const toggleFeedLayout = useCallback(() => {
    setFeedLayout((prev) => {
      const next = prev === 'grid' ? 'single' : 'grid';
      localStorage.setItem('orvexa_feed_layout', next);
      return next;
    });
  }, []);

  const newMenuRef = useRef(null);
  const scopeMenuRef = useRef(null);
  const topbarRef = useRef(null);
  const searchRef = useRef(null);
  const topbarActionsRef = useRef(null);
  const profileMenuRef = useRef(null);

  const activeMenu = menuState.path === location.pathname ? menuState.openMenu : null;
  const newMenuOpen = activeMenu === 'new';
  const scopeMenuOpen = activeMenu === 'scope';

  const setOpenMenu = (name) => {
    setMenuState((prev) => ({
      path: location.pathname,
      openMenu: prev.path === location.pathname && prev.openMenu === name ? null : name,
    }));
  };

  const closeMenus = () => setMenuState({ path: location.pathname, openMenu: null });

  const handleSignOut = async () => {
    setProfileMenuOpen(false);
    await logout();
    navigate('/');
  };

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('orvexa_dark_mode', 'true');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('orvexa_dark_mode', 'false');
    }
  }, [darkMode]);

  const toggleDarkMode = () => setDarkMode((prev) => !prev);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
      if (
        newMenuRef.current &&
        !newMenuRef.current.contains(e.target) &&
        scopeMenuRef.current &&
        !scopeMenuRef.current.contains(e.target)
      ) {
        setMenuState((prev) =>
          prev.openMenu === 'new' || prev.openMenu === 'scope'
            ? { ...prev, openMenu: null }
            : prev
        );
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useLayoutEffect(() => {
    const updateNewButtonLayout = () => {
      const searchBounds = searchRef.current?.getBoundingClientRect();
      const studioBounds = topbarActionsRef.current
        ?.querySelector('.lantern-pill-upgrade')
        ?.getBoundingClientRect();
      if (!searchBounds || !studioBounds) return;

      if (window.matchMedia('(max-width: 900px)').matches || searchBounds.width === 0) {
        setNewButtonCompact(false);
        setSearchMaxWidth(null);
        return;
      }

      const availableWidth = Math.max(
        0,
        Math.floor((studioBounds.left - searchBounds.left - searchBounds.width / 2 - 12) * 2)
      );
      const compact = newButtonCompact ? availableWidth < 640 : availableWidth < 560;
      setNewButtonCompact(compact);
      setSearchMaxWidth(Math.min(560, availableWidth));
    };

    updateNewButtonLayout();
    const observer = new ResizeObserver(updateNewButtonLayout);
    [topbarRef.current, searchRef.current, topbarActionsRef.current]
      .filter(Boolean)
      .forEach((element) => observer.observe(element));
    window.addEventListener('resize', updateNewButtonLayout);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateNewButtonLayout);
    };
  }, [leftSidebarPinned, rightSidebarPinned, newButtonCompact]);

  useEffect(() => {
    let active = true;
    if (!user) return undefined;
    apiGet('/notifications')
      .then((res) => {
        if (active) setUnreadCount(Number(res?.unreadCount) || 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, location.pathname]);

  const displayedUnreadCount = user ? unreadCount : 0;

  useEffect(() => {
    setOnGuestPreviewExpired(() => {
      if (!user) {
        setGuestGateOpen(true);
      }
    });
  }, [user]);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 2500);
  }, []);

  const handleOpenCreate = (type = 'Post', circleId = null) => {
    closeMenus();
    if (!user) {
      navigate('/login', { state: { from: location, message: 'Please log in to create content.' } });
      return;
    }
    setCreateDefaultType(type);
    setCreateCircleId(circleId);
    setCreateModalNonce((previous) => previous + 1);
    setCreateModalOpen(true);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (location.pathname !== '/app' && location.pathname !== '/discover') {
      navigate('/app');
    }
  };

  const isFeedRoute = location.pathname === '/app' || location.pathname === '/discover';
  const isLibraryRoute = location.pathname === '/library';

  // Track sidebar hover state for blur effect
  const [leftSidebarHovered, setLeftSidebarHovered] = useState(false);
  const [rightSidebarHovered, setRightSidebarHovered] = useState(false);
  const sidebarHovered = leftSidebarHovered || rightSidebarHovered;

  return (
    <FeedLayoutProvider
      feedLayout={feedLayout}
      toggleFeedLayout={toggleFeedLayout}
      setFeedLayout={setFeedLayout}
    >
      <div
        className={`min-h-screen transition-colors duration-200 ${darkMode ? 'dark' : ''} ${
          isFeedRoute ? 'discover-layout' : ''
        } pb-16 md:pb-0`}
        style={{ backgroundColor: 'var(--bg)', color: 'var(--ink)', fontFamily: 'var(--font)' }}
      >
        {/* Sidebar hover blur overlay */}
        {sidebarHovered && (
          <div
            className="fixed inset-0 z-20 pointer-events-none"
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.08)',
              backdropFilter: 'blur(2px)',
              WebkitBackdropFilter: 'blur(2px)',
              transition: 'opacity 0.3s ease',
            }}
            aria-hidden="true"
          />
        )}
      {/* Topbar with Centered Search */}
      <header
        className="lantern-topbar"
        ref={topbarRef}
        style={{
          '--feed-center-offset': `${((leftSidebarPinned ? 264 : 72) - (rightSidebarPinned ? 316 : 72)) / 2}px`,
          '--feed-center-offset-left-only': `${(leftSidebarPinned ? 264 : 72) / 2}px`,
        }}
      >
        <div className="lantern-topbar-brand flex items-center gap-2.5 flex-none">
          <Link to="/" className="lantern-brand group">
            <img
              src="/orvexa-logo.png"
              alt="Orvexa"
              className="w-7 h-7 rounded-none object-contain transition-transform duration-200 group-hover:scale-105"
            />
            <span className="lantern-brand-name">orvexa</span>
          </Link>
        </div>

        {/* Centered Search Bar */}
        <form
          ref={searchRef}
          className="lantern-search"
          role="search"
          onSubmit={handleSearchSubmit}
          style={searchMaxWidth ? { maxWidth: `${searchMaxWidth}px` } : undefined}
        >
          <Search
            className="w-[17px] h-[17px] shrink-0"
            style={{ color: 'var(--muted)' }}
            strokeWidth={2}
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search posts, discussions, creators and knowledge"
            aria-label="Search Orvexa"
          />
          <div className="relative" ref={scopeMenuRef}>
            <button
              type="button"
              onClick={() => setOpenMenu('scope')}
              className="lantern-search-scope cursor-pointer py-1"
              title={`Filter scope: ${searchScope}`}
            >
              <Globe className="w-[17px] h-[17px]" strokeWidth={1.7} />
              <ChevronDown className="w-4 h-4" strokeWidth={2} />
            </button>
            {scopeMenuOpen && (
              <div
                className="absolute right-0 top-full mt-2 w-40 rounded-xl p-1.5 shadow-xl z-50 border"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  boxShadow: 'var(--shadow-md)',
                }}
              >
                {SEARCH_SCOPES.map((scope) => (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => {
                      setSearchScope(scope);
                      closeMenus();
                      if (!isFeedRoute) navigate('/app');
                    }}
                    className={`w-full text-left px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                      searchScope === scope ? 'font-semibold' : ''
                    }`}
                    style={{
                      backgroundColor: searchScope === scope ? 'var(--accent-soft)' : 'transparent',
                      color: searchScope === scope ? 'var(--accent-ink)' : 'var(--ink-2)',
                    }}
                  >
                    {scope}
                  </button>
                ))}
              </div>
            )}
          </div>
        </form>

        {/* Topbar Actions */}
        <div className="lantern-topbar-actions" ref={topbarActionsRef}>
          <Link to="/knowledge/studio" className="lantern-pill-upgrade">
            Go Studio
          </Link>

          <button
            type="button"
            onClick={toggleDarkMode}
            className="lantern-icon-btn cursor-pointer"
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            title={darkMode ? 'Light mode' : 'Dark mode'}
          >
            {darkMode ? <Sun className="w-[19px] h-[19px]" strokeWidth={1.8} /> : <Moon className="w-[19px] h-[19px]" strokeWidth={1.8} />}
          </button>

          <Link
            to="/notifications"
            className="lantern-icon-btn relative"
            aria-label="Notifications"
            title="Notifications"
          >
            <Bell className="w-[19px] h-[19px]" strokeWidth={1.8} />
            {displayedUnreadCount > 0 && (
              <span
                className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full"
                style={{ backgroundColor: 'var(--accent)' }}
              />
            )}
          </Link>

          {/* New dropdown button */}
          <div className="relative lantern-new-menu" ref={newMenuRef}>
            <button
              type="button"
              onClick={() => setOpenMenu('new')}
              className={`lantern-btn-new cursor-pointer ${newButtonCompact ? 'is-compact' : ''}`}
              aria-label="Create new item"
              title="Create new item"
            >
              <span className="lantern-btn-new-label">New</span>
              <ChevronDown className="lantern-btn-new-chevron w-4 h-4" strokeWidth={2.2} />
              <Plus className="lantern-btn-new-icon w-5 h-5 stroke-[2.5]" />
            </button>

            {newMenuOpen && (
              <div
                className="absolute right-0 top-full mt-2 w-48 rounded-xl p-1.5 shadow-xl z-50 border"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  boxShadow: 'var(--shadow-md)',
                }}
              >
                <button
                  type="button"
                  onClick={() => handleOpenCreate('Post')}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] font-medium hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                  style={{ color: 'var(--ink)' }}
                >
                  <FileText className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                  <span>New Post</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCreate('Discussion')}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] font-medium hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                  style={{ color: 'var(--ink)' }}
                >
                  <MessageSquare className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                  <span>New Discussion</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCreate('Circle')}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] font-medium hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                  style={{ color: 'var(--ink)' }}
                >
                  <Layers className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                  <span>New Circle</span>
                </button>
                <Link
                  to="/knowledge/studio"
                  onClick={closeMenus}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] font-medium hover:bg-black/5 dark:hover:bg-white/5"
                  style={{ color: 'var(--ink)' }}
                >
                  <BookOpen className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                  <span>Knowledge Studio</span>
                </Link>
              </div>
            )}
          </div>

          {user ? (
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                className="lantern-user-pill cursor-pointer"
                onClick={() => setProfileMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                aria-label="Open account menu"
              >
                <span>{user.displayName || user.username || 'Profile'}</span>
                <Avatar
                  src={user.avatar}
                  initials={user.initials || 'OP'}
                  color={user.avatarColor || 'purple'}
                  size="w-7 h-7 text-[11px]"
                />
              </button>
              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-50 mt-2 w-48 rounded-xl border p-1.5 shadow-xl"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-md)' }}
                >
                  <Link
                    to="/profile"
                    role="menuitem"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-semibold hover:bg-black/5 dark:hover:bg-white/5"
                    style={{ color: 'var(--ink)' }}
                  >
                    <User className="h-4 w-4" />
                    <span>My Profile</span>
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleSignOut}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="lantern-user-pill">
              <span>Sign In</span>
              <Avatar initials="?" color="dark" size="w-7 h-7 text-[11px]" />
            </Link>
          )}
        </div>
      </header>

      {/* Main Shell */}
      <div className="lantern-shell">
        <LeftSidebar
          onOpenCreate={() => handleOpenCreate('Post')}
          onCloseMobile={closeMenus}
          onPinnedChange={setLeftSidebarPinned}
          onMouseEnter={() => setLeftSidebarHovered(true)}
          onMouseLeave={() => setLeftSidebarHovered(false)}
        />

        <main className={`lantern-main ${isFeedRoute ? 'lantern-main-discover' : ''}`}>
          <div className={
            isLibraryRoute
              ? 'w-full max-w-none min-w-0'
              : isFeedRoute && feedLayout !== 'grid'
                ? 'lantern-feed'
                : 'w-full max-w-5xl min-w-0'
          }>
            <Outlet
              context={{
                onOpenCreate: handleOpenCreate,
                showToast,
                darkMode,
                toggleDarkMode,
                feedLayout,
                setFeedLayout,
                toggleFeedLayout,
                searchQuery,
                setSearchQuery,
                searchScope,
                setSearchScope,
              }}
            />
          </div>
        </main>

        {!isLibraryRoute && (
          <RightSidebar
            onOpenCreateIdea={() => handleOpenCreate('Discussion')}
            onOpenCreateCircle={() => handleOpenCreate('Circle')}
            onPinnedChange={setRightSidebarPinned}
            onMouseEnter={() => setRightSidebarHovered(true)}
            onMouseLeave={() => setRightSidebarHovered(false)}
          />
        )}
      </div>

      {/* Mobile Bottom Quick-Action Bar */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 backdrop-blur-md border-t px-3 py-2 grid grid-cols-4 items-center shadow-lg"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--surface) 94%, transparent)',
          borderColor: 'var(--border)',
        }}
      >
        <Link
          to="/app"
          className="flex flex-col items-center gap-0.5 py-1 px-2"
          style={{ color: 'var(--ink-2)' }}
        >
          <Compass className="w-4 h-4" />
          <span className="text-[10px] font-semibold">Discover</span>
        </Link>
        <Link
          to="/knowledge"
          className="flex flex-col items-center gap-0.5 py-1 px-2"
          style={{ color: 'var(--ink-2)' }}
        >
          <BookOpen className="w-4 h-4" />
          <span className="text-[10px] font-semibold">Knowledge</span>
        </Link>
        <button
          type="button"
          onClick={() => handleOpenCreate('Post')}
          className="w-10 h-10 rounded-xl flex items-center justify-center justify-self-center -mt-4 shadow-md cursor-pointer transition-transform active:scale-95"
          style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
          aria-label="Create new item"
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
        </button>
        <Link
          to="/circles"
          className="flex flex-col items-center gap-0.5 py-1 px-2"
          style={{ color: 'var(--ink-2)' }}
        >
          <Layers className="w-4 h-4" />
          <span className="text-[10px] font-semibold">Circles</span>
        </Link>
      </nav>

      {/* Universal Create Modal */}
      <CreateModal
        key={createModalNonce}
        isOpen={createModalOpen}
        defaultType={createDefaultType}
        defaultCircleId={createCircleId}
        onClose={() => setCreateModalOpen(false)}
        onItemCreated={(item, type) => {
          showToast(`${type} published successfully!`);
          window.location.reload();
        }}
      />

      {/* Guest Preview Expiry Gate Modal */}
      <GuestGateModal
        isOpen={guestGateOpen}
        onClose={() => setGuestGateOpen(false)}
      />

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div
          className="fixed bottom-16 md:bottom-6 left-1/2 -translate-x-1/2 px-5 py-2.5 rounded-xl text-xs font-semibold shadow-2xl z-50"
          style={{ backgroundColor: 'var(--btn-dark)', color: 'var(--btn-dark-ink)' }}
        >
          {toastMessage}
        </div>
      )}
    </div>
  </FeedLayoutProvider>
);
}
