import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useOutletContext, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronDown, Settings, LayoutGrid, Rows3 } from 'lucide-react';
import PostCard from '../components/discover/PostCard';
import DiscussionCard from '../components/discover/DiscussionCard';
import KnowledgeCard from '../components/discover/KnowledgeCard';
import FeedSkeleton from '../components/discover/FeedSkeleton';
import { apiGet } from '../api/client';
import { useAuth } from '../hooks/useAuth';

const CONTENT_TYPES = ['All', 'Posts', 'Discussions', 'Knowledge'];
const FEED_MODES = ['For you', 'Following', 'Latest', 'Trending'];
const SORT_OPTIONS = [
  { value: 'trending', label: 'Trending' },
  { value: 'newest', label: 'Newest' },
  { value: 'saved', label: 'Most Saved' },
];

export default function DiscoverView() {
  const outletCtx = useOutletContext?.() || {};
  const {
    searchQuery = '',
    searchScope,
    setSearchScope,
    feedLayout = 'single',
    toggleFeedLayout,
  } = outletCtx;

  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState('For you');
  const [localTypeFilter, setLocalTypeFilter] = useState('All');
  const contentTypeFilter = searchScope || localTypeFilter;
  const setContentTypeFilter = setSearchScope || setLocalTypeFilter;

  const [sortBy, setSortBy] = useState('trending');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);

  const [feedState, setFeedState] = useState({
    key: null,
    items: [],
    error: null,
    authRequired: false,
  });
  const [dismissedError, setDismissedError] = useState(false);
  const [focusedPostId, setFocusedPostId] = useState(null);
  const [pinnedPost, setPinnedPost] = useState(null);

  const filterMenuRef = useRef(null);
  const settingsMenuRef = useRef(null);

  const requestKey = `${activeTab}:${user?.id || 'guest'}`;
  const isFollowingGuest = activeTab === 'Following' && !user;
  const loading = !isFollowingGuest && feedState.key !== requestKey;
  const feedItems = useMemo(
    () => (feedState.key === requestKey ? feedState.items : []),
    [feedState.key, feedState.items, requestKey]
  );
  const error = dismissedError ? null : feedState.error;
  const authRequired = isFollowingGuest || (feedState.key === requestKey && feedState.authRequired);

  useEffect(() => {
    const handleOutside = (e) => {
      if (filterMenuRef.current && !filterMenuRef.current.contains(e.target)) {
        setFilterMenuOpen(false);
      }
      if (settingsMenuRef.current && !settingsMenuRef.current.contains(e.target)) {
        setSettingsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Support deep link ?postId=... by opening its inline comments directly on the card
  useEffect(() => {
    const postId = searchParams.get('postId');
    if (!postId) return undefined;
    let active = true;
    apiGet(`/posts/${postId}`)
      .then((response) => {
        if (!active) return;
        const post = response?.post || response;
        if (post?.id) {
          setFocusedPostId(post.id);
          setPinnedPost({ ...post, type: 'post' });
        }
        setSearchParams(
          (current) => {
            const next = new URLSearchParams(current);
            next.delete('postId');
            return next;
          },
          { replace: true }
        );
      })
      .catch((err) => {
        if (active) {
          setDismissedError(false);
          setFeedState((prev) => ({
            ...prev,
            error: err.message || 'Unable to open the original Post.',
          }));
        }
      });
    return () => {
      active = false;
    };
  }, [searchParams, setSearchParams]);

  // Fetch unified feed items
  useEffect(() => {
    if (isFollowingGuest) return undefined;
    let isMounted = true;
    const modeParam = activeTab.toLowerCase().replace(' ', '-');

    apiGet(`/feed?filter=${modeParam}&page=1&limit=50`)
      .then((res) => {
        if (!isMounted) return;
        setDismissedError(false);
        setFeedState({
          key: requestKey,
          items: res?.items || [],
          error: null,
          authRequired: false,
        });
      })
      .catch((err) => {
        if (!isMounted) return;
        const isAuthErr = err.status === 401 || err.code === 'AUTHENTICATION_REQUIRED';
        setDismissedError(false);
        setFeedState({
          key: requestKey,
          items: [],
          error: isAuthErr ? null : err.message || 'Failed to load feed',
          authRequired: isAuthErr,
        });
      });

    return () => {
      isMounted = false;
    };
  }, [activeTab, isFollowingGuest, requestKey]);

  const handlePostUpdated = useCallback((updatedPost) => {
    if (updatedPost?.status === 'deleted') {
      setFeedState((prev) => ({
        ...prev,
        items: prev.items.filter((item) => item.id !== updatedPost.id),
      }));
      setPinnedPost((prev) => (prev?.id === updatedPost.id ? null : prev));
      return;
    }
    setFeedState((prev) => ({
      ...prev,
      items: prev.items.map((feedItem) =>
        feedItem.id === updatedPost.id ? { ...feedItem, ...updatedPost } : feedItem
      ),
    }));
  }, []);

  const handlePostDeleted = useCallback((postId) => {
    setFeedState((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== postId),
    }));
    setPinnedPost((prev) => (prev?.id === postId ? null : prev));
  }, []);

  // Filter items based on content-type and search query
  const filteredItems = useMemo(() => {
    return feedItems.filter((item) => {
      if (contentTypeFilter === 'Posts' && item.type !== 'post') return false;
      if (contentTypeFilter === 'Discussions' && item.type !== 'discussion') return false;
      if (contentTypeFilter === 'Knowledge' && item.type !== 'knowledge') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const titleStr = typeof item.title === 'string' ? item.title : '';
        const bodyStr =
          typeof item.body === 'string'
            ? item.body
            : typeof item.content === 'string'
            ? item.content
            : '';
        const summaryStr = typeof item.summary === 'string' ? item.summary : '';
        const authorStr = typeof item.authorName === 'string' ? item.authorName : '';

        const titleMatch = titleStr.toLowerCase().includes(q);
        const bodyMatch = bodyStr.toLowerCase().includes(q) || summaryStr.toLowerCase().includes(q);
        const authorMatch = authorStr.toLowerCase().includes(q);
        if (!titleMatch && !bodyMatch && !authorMatch) return false;
      }

      return true;
    });
  }, [feedItems, contentTypeFilter, searchQuery]);

  const combinedFeed = useMemo(() => {
    const combined = [...filteredItems];

    let sorted;
    if (sortBy === 'newest' || activeTab === 'Latest') {
      sorted = combined.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    } else if (sortBy === 'saved') {
      sorted = combined.sort((a, b) => (b.savesCount || b.saveCount || 0) - (a.savesCount || a.saveCount || 0));
    } else {
      const getScore = (item) => {
        const likes = item.likeCount || item.votes || item.helpfulVotes || 0;
        const comments = item.commentCount || item.commentsCount || item.contributionCount || 0;
        return likes * 2 + comments * 3;
      };
      sorted = combined.sort((a, b) => getScore(b) - getScore(a));
    }

    if (pinnedPost && !sorted.some((item) => item.id === pinnedPost.id)) {
      return [pinnedPost, ...sorted];
    }
    return sorted;
  }, [filteredItems, sortBy, activeTab, pinnedPost]);

  return (
    <div className="w-full">
      {error && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setDismissedError(true)}
            className="font-bold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Discover Header */}
      <div className="lantern-feed-head">
        <h1 className="lantern-feed-title">Discover</h1>

        <div className="lantern-feed-tools">
          <div className="relative" ref={filterMenuRef}>
            <button
              type="button"
              onClick={() => setFilterMenuOpen((prev) => !prev)}
              className="lantern-select-btn cursor-pointer"
              aria-haspopup="listbox"
              aria-expanded={filterMenuOpen}
            >
              <span>{contentTypeFilter}</span>
              <ChevronDown className="w-[17px] h-[17px]" strokeWidth={2} />
            </button>

            {filterMenuOpen && (
              <div
                className="absolute right-0 top-full mt-1.5 w-44 rounded-xl border p-1.5 z-30"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  boxShadow: 'var(--shadow-md)',
                }}
              >
                {CONTENT_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setContentTypeFilter(type);
                      setFilterMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-[14px] font-medium transition-colors cursor-pointer"
                    style={{
                      backgroundColor: contentTypeFilter === type ? 'var(--accent-soft)' : 'transparent',
                      color: contentTypeFilter === type ? 'var(--accent-ink)' : 'var(--ink)',
                      fontWeight: contentTypeFilter === type ? 600 : 500,
                    }}
                  >
                    {type}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative" ref={settingsMenuRef}>
            <button
              type="button"
              onClick={() => setSettingsMenuOpen((prev) => !prev)}
              className="lantern-icon-btn cursor-pointer"
              aria-label="Discover settings"
              title="Discover settings"
            >
              <Settings className="w-[21px] h-[21px]" strokeWidth={1.7} />
            </button>

            {settingsMenuOpen && (
              <div
                className="absolute right-0 top-full mt-1.5 w-56 rounded-xl border p-2.5 z-30 space-y-3"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  boxShadow: 'var(--shadow-md)',
                }}
              >
                <div>
                  <div
                    className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--muted)' }}
                  >
                    Feed Stream
                  </div>
                  <div className="space-y-0.5">
                    {FEED_MODES.map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setActiveTab(mode);
                          setSettingsMenuOpen(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-[13.5px] transition-colors cursor-pointer"
                        style={{
                          backgroundColor: activeTab === mode ? 'var(--accent-soft)' : 'transparent',
                          color: activeTab === mode ? 'var(--accent-ink)' : 'var(--ink)',
                          fontWeight: activeTab === mode ? 600 : 500,
                        }}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t pt-2.5" style={{ borderColor: 'var(--border)' }}>
                  <div
                    className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--muted)' }}
                  >
                    Sort By
                  </div>
                  <div className="space-y-0.5">
                    {SORT_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setSortBy(opt.value);
                          setSettingsMenuOpen(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-[13.5px] transition-colors cursor-pointer"
                        style={{
                          backgroundColor: sortBy === opt.value ? 'var(--accent-soft)' : 'transparent',
                          color: sortBy === opt.value ? 'var(--accent-ink)' : 'var(--ink)',
                          fontWeight: sortBy === opt.value ? 600 : 500,
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {toggleFeedLayout && (
            <button
              type="button"
              onClick={toggleFeedLayout}
              className="lantern-icon-btn cursor-pointer"
              aria-label={feedLayout === 'grid' ? 'Switch to single column view' : 'Switch to multi-column grid view'}
              title={feedLayout === 'grid' ? 'Single column view' : 'Multi-column grid view'}
            >
              {feedLayout === 'grid' ? (
                <Rows3 className="w-[19px] h-[19px]" strokeWidth={1.8} />
              ) : (
                <LayoutGrid className="w-[19px] h-[19px]" strokeWidth={1.8} />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Central Stream or Multi-Column Grid */}
      {loading ? (
        <FeedSkeleton
          count={feedLayout === 'grid' ? 3 : 1}
          className={feedLayout === 'grid' ? 'lantern-grid' : ''}
        />
      ) : authRequired ? (
        <div
          className="py-16 text-center space-y-3 rounded-2xl border p-8"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <h3 className="text-base font-semibold" style={{ color: 'var(--ink)' }}>
            Sign in to see your following feed
          </h3>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            Follow thinkers, builders, and community leaders to build your custom stream.
          </p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer text-white"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            Sign In
          </button>
        </div>
      ) : combinedFeed.length === 0 ? (
        <div
          className="py-16 text-center space-y-2 rounded-2xl border border-dashed p-8"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
        >
          <h3 className="text-base font-semibold" style={{ color: 'var(--ink)' }}>
            No items found
          </h3>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            Share a post or start a discussion to kick things off!
          </p>
        </div>
      ) : (
        <div className={feedLayout === 'grid' ? 'lantern-grid' : ''}>
          {combinedFeed.map((item) => {
            if (item.feedItemType === 'knowledge' || item.type === 'knowledge') {
              return (
                <KnowledgeCard
                  key={`know-${item.id}`}
                  article={item}
                  onOpenReader={(art) => navigate(`/knowledge/${art.id}`)}
                />
              );
            } else if (item.feedItemType === 'discussion' || item.type === 'discussion') {
              return (
                <DiscussionCard
                  key={`disc-${item.id}`}
                  discussion={item}
                  onOpenDetail={(disc) => navigate(`/discussions/${disc.id}`)}
                />
              );
            } else {
              return (
                <PostCard
                  key={`post-${item.id}`}
                  post={item}
                  initialCommentsOpen={focusedPostId === item.id}
                  onPostUpdated={handlePostUpdated}
                  onPostDeleted={handlePostDeleted}
                />
              );
            }
          })}
        </div>
      )}
    </div>
  );
}
