import { useState, useRef, useEffect, useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Send,
  Heart,
  MessageCircle,
  Bookmark,
  Flag,
  MoreVertical,
  Copy,
  ExternalLink,
  Edit3,
  Trash2,
  GitBranch,
  Sparkles,
  X,
} from 'lucide-react';
import Avatar from '../common/Avatar';
import ReportModal from '../common/ReportModal';
import InlinePostComments from './InlinePostComments';
import { apiGet, apiPost } from '../../api/client';
import FeedLayoutContext from '../../context/FeedLayoutContext';

function formatRelativeShort(dateInput) {
  if (!dateInput) return 'recently';
  const now = Date.now();
  const then = new Date(dateInput).getTime();
  if (Number.isNaN(then)) return 'recently';
  const diffSec = Math.max(0, Math.floor((now - then) / 1000));
  if (diffSec < 60) return 'now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo`;
  const years = Math.floor(days / 365);
  return `${years}y`;
}

function formatRelativeAgo(dateInput) {
  const short = formatRelativeShort(dateInput);
  if (short === 'now' || short === 'recently') return short;
  return `${short} ago`;
}

function formatNumber(num) {
  const n = Number(num) || 0;
  return n.toLocaleString();
}

const TYPE_BADGE_STYLES = {
  post: {
    label: 'Post',
    bg: '#fff3eb',
    color: '#c65d59',
    darkBg: 'rgba(230, 108, 104, 0.16)',
    darkColor: '#fda4af',
  },
  discussion: {
    label: 'Discussion',
    bg: '#f5f3ff',
    color: '#6d28d9',
    darkBg: 'rgba(124, 58, 237, 0.18)',
    darkColor: '#c4b5fd',
  },
  knowledge: {
    label: 'Knowledge',
    bg: '#ecfdf5',
    color: '#047857',
    darkBg: 'rgba(16, 185, 129, 0.16)',
    darkColor: '#6ee7b7',
  },
};

// Instagram-style Modal Component for Posts in Grid Layout
function PostModal({
  post,
  isOpen,
  onClose,
  onLike,
  onSave,
}) {
  const [loadedImageUrl, setLoadedImageUrl] = useState('');
  const [errorImageUrl, setErrorImageUrl] = useState('');
  const [replies, setReplies] = useState(null);
  const [loadingReplies, setLoadingReplies] = useState(true);
  const [override, setOverride] = useState(null);
  const commentsContainerRef = useRef(null);

  const activeOverride = override?.id === post.id ? override : null;
  const likes = activeOverride?.likes ?? (post.likeCount || 0);
  const liked = activeOverride?.liked ?? Boolean(post.hasLiked || post.isLiked);
  const saved = activeOverride?.saved ?? Boolean(post.isSaved || post.saved);
  const commentCount = activeOverride?.commentCount ?? (replies !== null ? replies.length : post.commentCount ?? post.commentsCount ?? 0);

  useEffect(() => {
    if (!isOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    let active = true;
    if (replies === null) {
      const fetchReplies = async () => {
        try {
          const res = await apiGet(`/posts/${post.id}`);
          if (!active) return;
          const fetchedReplies = res?.replies || [];
          setReplies(fetchedReplies);
          if (res?.post) {
            setOverride({
              id: post.id,
              likes: res.post.likeCount ?? likes,
              liked: Boolean(res.post.hasLiked ?? res.post.isLiked),
              saved: Boolean(res.post.saved ?? res.post.isSaved),
              commentCount: fetchedReplies.length,
            });
          }
        } catch {
          if (active) setReplies((prev) => prev || []);
        } finally {
          if (active) setLoadingReplies(false);
        }
      };
      void fetchReplies();
    }
    return () => {
      active = false;
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, replies, post.id, likes]);

  const handleLike = async () => {
    try {
      const res = await apiPost(`/posts/${post.id}/like`, {});
      const nextLiked = Boolean(res.hasLiked ?? res.isLiked);
      setOverride({ id: post.id, likes: res.likeCount, liked: nextLiked, saved, commentCount });
      onLike?.();
    } catch {
      setOverride({
        id: post.id,
        likes: liked ? Math.max(0, likes - 1) : likes + 1,
        liked: !liked,
        saved,
        commentCount,
      });
    }
  };

  const handleSave = async () => {
    try {
      const res = await apiPost(`/posts/${post.id}/save`, {});
      const nextSaved = Boolean(res.saved);
      setOverride({ id: post.id, likes, liked, saved: nextSaved, commentCount });
      onSave?.();
    } catch {
      setOverride({ id: post.id, likes, liked, saved: !saved, commentCount });
    }
  };

  const handleShareClick = (e) => {
    e.stopPropagation();
    if (navigator.clipboard) {
      const sharePath = `/app?postId=${post.id}`;
      navigator.clipboard.writeText(`${window.location.origin}${sharePath}`).catch(() => {});
    }
  };

  const profileHref = post.authorUsername ? `/profile/${post.authorUsername}` : null;
  const typeBadge = TYPE_BADGE_STYLES[post.targetType || 'post'] || TYPE_BADGE_STYLES.post;
  const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const relativeAgo = formatRelativeAgo(post.createdAt);
  const imgLoaded = Boolean(post.imageUrl) && loadedImageUrl === post.imageUrl;
  const imgError = Boolean(post.imageUrl) && errorImageUrl === post.imageUrl;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Post">
      {/* Backdrop */}
      <div
        className="absolute inset-0"
        style={{ backgroundColor: 'rgba(0, 0, 0, 0.8)', backdropFilter: 'blur(4px)' }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Content - Instagram Style */}
      <div className="relative flex flex-col md:flex-row h-[min(90vh,760px)] w-full max-w-6xl overflow-hidden rounded-xl" style={{ backgroundColor: 'var(--surface)' }}>
        {/* Left Side - Post Media */}
        <div
          className="relative w-full md:flex-[0_0_58%] h-[38vh] md:h-full shrink-0"
          style={{ backgroundColor: isDark ? '#000' : '#fff' }}
          role={!post.imageUrl || imgError ? 'img' : undefined}
          aria-label={!post.imageUrl || imgError ? 'No image available' : undefined}
        >
          {post.imageUrl && !imgError && (
            <img
              src={post.imageUrl}
              alt={post.title || post.authorName}
              loading="lazy"
              onLoad={() => setLoadedImageUrl(post.imageUrl)}
              onError={() => setErrorImageUrl(post.imageUrl)}
              className={`w-full h-full object-contain transition-opacity duration-300 ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
            />
          )}
          {post.imageUrl && !imgError && post.badgeLabel && (
            <span className="absolute right-3 bottom-3 z-10 px-2 py-1 rounded text-[11px] font-semibold" style={{ backgroundColor: 'rgba(0,0,0,0.7)', color: '#fff' }}>
              {post.badgeLabel}
            </span>
          )}
        </div>

        {/* Right Side - Post Details and Comments */}
        <div className="flex-1 min-w-0 min-h-0 overflow-y-auto flex flex-col md:flex-[0_0_42%]">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b sticky top-0 z-10" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-3 min-w-0">
              {profileHref ? (
                <Link to={profileHref} className="shrink-0" onClick={(e) => e.stopPropagation()}>
                  <Avatar
                    src={post.authorAvatar}
                    initials={post.authorInitials}
                    color={post.authorColor}
                    size="w-8 h-8 text-[11px]"
                  />
                </Link>
              ) : (
                <Avatar
                  src={post.authorAvatar}
                  initials={post.authorInitials}
                  color={post.authorColor}
                  size="w-8 h-8 text-[11px]"
                />
              )}
              <div className="min-w-0">
                {profileHref ? (
                  <Link to={profileHref} className="text-[15px] font-bold truncate block hover:underline" style={{ color: 'var(--ink)' }} onClick={(e) => e.stopPropagation()}>
                    {post.authorName || 'Orvexa Member'}
                  </Link>
                ) : (
                  <span className="text-[15px] font-bold truncate block" style={{ color: 'var(--ink)' }}>
                    {post.authorName || 'Orvexa Member'}
                  </span>
                )}
                <span className="text-[12px] truncate block" style={{ color: 'var(--muted)' }}>
                  {relativeAgo}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: isDark ? typeBadge.darkBg : typeBadge.bg,
                  color: isDark ? typeBadge.darkColor : typeBadge.color,
                }}
              >
                {typeBadge.label}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors"
                style={{ color: 'var(--ink-2)' }}
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Post Content */}
          <div className="flex-1 p-4 space-y-4">
            {/* Title */}
            {post.title && (
              <h2 className="text-xl font-bold leading-tight" style={{ color: 'var(--ink)' }}>
                {post.title}
              </h2>
            )}

            {/* Body */}
            {post.body && (
              <p className="leading-relaxed whitespace-pre-line" style={{ color: 'var(--ink-2)', fontSize: '15px' }}>
                {post.body}
              </p>
            )}

            {/* Circle Badge */}
            {post.circleName && (
              <Link
                to={`/circles/${encodeURIComponent(post.circleId || post.circleSlug)}`}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-ink)' }}
                onClick={(e) => e.stopPropagation()}
              >
                <span>{post.circleName}</span>
              </Link>
            )}

            {/* Action Bar */}
            <div className="flex items-center gap-1 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
              <button
                type="button"
                onClick={handleShareClick}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg cursor-pointer transition-colors"
                style={{ color: 'var(--ink-2)' }}
                aria-label="Share"
              >
                <Send className="w-5.5 h-5.5" strokeWidth={1.7} />
                <span className="text-sm font-medium">Share</span>
              </button>

              <button
                type="button"
                onClick={handleLike}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg cursor-pointer transition-colors ${liked ? 'is-on' : ''}`}
                style={{ color: liked ? 'var(--accent)' : 'var(--ink-2)' }}
                aria-label={`${likes} likes`}
              >
                <Heart
                  className="w-5.5 h-5.5"
                  strokeWidth={1.7}
                  fill={liked ? 'currentColor' : 'none'}
                />
                <span className="text-sm font-medium tabular-nums">{formatNumber(likes)}</span>
              </button>

              <button
                type="button"
                onClick={() => commentsContainerRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg cursor-pointer transition-colors"
                style={{ color: 'var(--ink-2)', backgroundColor: 'var(--accent-soft)' }}
                aria-label={`${commentCount} comments`}
              >
                <MessageCircle
                  className="w-5.5 h-5.5"
                  strokeWidth={1.7}
                  fill="currentColor"
                />
                <span className="text-sm font-medium tabular-nums">{formatNumber(commentCount)}</span>
              </button>

              <button
                type="button"
                onClick={handleSave}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg cursor-pointer transition-colors ${saved ? 'is-on' : ''}`}
                style={{ color: saved ? 'var(--accent)' : 'var(--ink-2)' }}
                aria-label={saved ? 'Saved to library' : 'Save to library'}
              >
                <Bookmark
                  className="w-5.5 h-5.5"
                  strokeWidth={1.7}
                  fill={saved ? 'currentColor' : 'none'}
                />
                <span className="text-sm font-medium">{saved ? 'Saved' : 'Save'}</span>
              </button>
            </div>

            {/* Comments Section */}
            <div ref={commentsContainerRef}>
              <InlinePostComments
                post={post}
                replies={replies || []}
                loading={loadingReplies}
                onReplyAdded={(reply, updatedCount) => {
                  setReplies((currentReplies) => [...(currentReplies || []), reply]);
                  setOverride({
                    id: post.id,
                    likes,
                    liked,
                    saved,
                    commentCount: updatedCount ?? (replies?.length || 0) + 1,
                  });
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LanternFeedItem({
  itemId,
  targetType = 'post',
  circleId = null,
  convertedToDiscussionId = null,
  authorName = 'Orvexa Member',
  authorInitials = 'OP',
  authorColor = 'purple',
  authorAvatar = '',
  authorUsername = '',
  createdAt,
  imageUrl = '',
  badgeLabel = '',
  title = '',
  body = '',
  metaSubtitle = '',
  likeCount = 0,
  isLiked = false,
  commentCount = 0,
  showComment = true,
  commentsOpen = false,
  isSaved = false,
  isOwner = false,
  isConverted = false,
  onOpenDetail,
  onLike,
  onComment,
  onSave,
  onShare,
  onStartEdit,
  onStartDelete,
  onStartConvert,
  onSynthesizeKnowledge,
  inlinePanel = null,
  inlineComments = null,
  authorId = null,
}) {
  const { feedLayout } = useContext(FeedLayoutContext);
  const navigate = useNavigate();
  const [expandedBody, setExpandedBody] = useState(false);
  const [loadedImageUrl, setLoadedImageUrl] = useState('');
  const [errorImageUrl, setErrorImageUrl] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const menuRef = useRef(null);

  const imgLoaded = Boolean(imageUrl) && loadedImageUrl === imageUrl;
  const imgError = Boolean(imageUrl) && errorImageUrl === imageUrl;

  useEffect(() => {
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const relativeShort = formatRelativeShort(createdAt);
  const relativeAgo = metaSubtitle || formatRelativeAgo(createdAt);

  const handleShareClick = (e) => {
    e.stopPropagation();
    if (onShare) {
      onShare();
    } else if (navigator.clipboard) {
      const sharePath =
        targetType === 'knowledge'
          ? `/knowledge/${itemId}`
          : targetType === 'discussion'
          ? `/discussions/${itemId}`
          : `/app?postId=${itemId}`;
      navigator.clipboard.writeText(`${window.location.origin}${sharePath}`).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const hasLongBody = typeof body === 'string' && body.trim().length > 110;
  const profileHref = authorUsername ? `/profile/${authorUsername}` : null;
  const typeBadge = TYPE_BADGE_STYLES[targetType] || TYPE_BADGE_STYLES.post;
  const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const isGridLayout = feedLayout === 'grid';

  // In grid layout, posts open modal; discussions/knowledge navigate to their pages
  const handleCardClick = (e) => {
    // Don't trigger if clicking interactive elements
    if (
      e.target.closest('button') ||
      e.target.closest('a') ||
      e.target.closest('[role="button"]') ||
      e.target.closest('.lantern-post-kebab') ||
      e.target.closest('.lantern-action') ||
      e.target.closest('.lantern-show-more') ||
      e.target.closest('.lantern-post-title button')
    ) {
      return;
    }

    if (targetType === 'post' && isGridLayout) {
      setShowModal(true);
    } else {
      onOpenDetail?.();
    }
  };
  const handleImageClick = (e) => {
    if (targetType === 'post') {
      e.stopPropagation();
      onOpenDetail?.();
    }
  };

  const handleShowMoreClick = (e) => {
    e.stopPropagation();
    if (targetType === 'post' && isGridLayout) {
      setShowModal(true);
    } else if (targetType === 'discussion') {
      navigate(`/discussions/${itemId}`);
    } else if (targetType === 'knowledge') {
      navigate(`/knowledge/${itemId}`);
    } else {
      setExpandedBody((prev) => !prev);
    }
  };

  const handleCommentClick = (e) => {
    e.stopPropagation();
    if (targetType === 'post' && isGridLayout) {
      setShowModal(true);
      // Focus will be handled by modal
    } else {
      (onComment || onOpenDetail)?.();
    }
  };

  return (
    <>
      <article
        className="lantern-post"
        onClick={handleCardClick}
        style={isGridLayout && targetType === 'post' ? { cursor: 'pointer' } : {}}
      >
        {/* Author Header + Type Tag + Kebab */}
        <div className="lantern-post-head">
          {profileHref ? (
            <Link to={profileHref} className="shrink-0" onClick={(e) => e.stopPropagation()}>
              <Avatar
                src={authorAvatar}
                initials={authorInitials}
                color={authorColor}
                size="w-8 h-8 text-[11px]"
              />
            </Link>
          ) : (
            <Avatar
              src={authorAvatar}
              initials={authorInitials}
              color={authorColor}
              size="w-8 h-8 text-[11px]"
            />
          )}

          {profileHref ? (
            <Link to={profileHref} className="lantern-post-author hover:underline" onClick={(e) => e.stopPropagation()}>
              {authorName}
            </Link>
          ) : (
            <span className="lantern-post-author">{authorName}</span>
          )}

          <span className="lantern-post-dot">·</span>
          <span className="lantern-post-time">{relativeShort}</span>

          {/* Right side: Content Type Pill + Kebab */}
          <div className="ml-auto flex items-center gap-2">
            <span
              className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase tracking-wider"
              style={{
                backgroundColor: isDark ? typeBadge.darkBg : typeBadge.bg,
                color: isDark ? typeBadge.darkColor : typeBadge.color,
              }}
            >
              {typeBadge.label}
            </span>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen((prev) => !prev);
                }}
                className="lantern-post-kebab cursor-pointer"
                aria-label="More options"
              >
                <MoreVertical className="w-[19px] h-[19px]" />
              </button>

              {menuOpen && (
                <div
                  className="absolute right-0 top-full mt-1 w-52 rounded-xl border p-1.5 z-30"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    boxShadow: 'var(--shadow-md)',
                  }}
                >
                  {onOpenDetail && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpen(false);
                        onOpenDetail();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                      style={{ color: 'var(--ink)' }}
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>{targetType === 'post' ? 'Toggle comments' : 'Open'}</span>
                    </button>
                  )}

                  {isOwner && onStartEdit && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpen(false);
                        onStartEdit();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                      style={{ color: 'var(--ink)' }}
                    >
                      <Edit3 className="w-4 h-4" />
                      <span>Edit post</span>
                    </button>
                  )}

                  {isOwner && !isConverted && onStartConvert && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpen(false);
                        onStartConvert();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                      style={{ color: 'var(--ink)' }}
                    >
                      <GitBranch className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                      <span>Convert to Discussion</span>
                    </button>
                  )}

                  {onSynthesizeKnowledge && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpen(false);
                        onSynthesizeKnowledge();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                      style={{ color: 'var(--ink)' }}
                    >
                      <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                      <span>Synthesize Knowledge</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      setMenuOpen(false);
                      handleShareClick(e);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                    style={{ color: 'var(--ink)' }}
                  >
                    <Copy className="w-4 h-4" />
                    <span>Copy link</span>
                  </button>

                  {isOwner && onStartDelete && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpen(false);
                        onStartDelete();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Delete post</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen(false);
                      setReportOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <Flag className="w-4 h-4" />
                    <span>Report</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 16:9 Media with Buffering Skeleton */}
        {imageUrl && !imgError && (
          <div className="lantern-media" onClick={handleImageClick}>
            {!imgLoaded && <div className="lantern-media-fill lantern-skeleton" />}
            <img
              src={imageUrl}
              alt={title || authorName}
              loading="lazy"
              onLoad={() => setLoadedImageUrl(imageUrl)}
              onError={() => setErrorImageUrl(imageUrl)}
              className={`lantern-media-fill transition-opacity duration-300 ${
                imgLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
            {badgeLabel && <span className="lantern-duration">{badgeLabel}</span>}
          </div>
        )}

        {/* Inline Edit / Delete / Convert Panel (replaces PostModal) */}
        {inlinePanel}

        {/* Title */}
        {title && (
          <h2 className="lantern-post-title">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (targetType === 'post') {
                  if (isGridLayout) {
                    setShowModal(true);
                  } else {
                    setExpandedBody(true);
                  }
                } else {
                  onOpenDetail?.();
                }
              }}
              className="cursor-pointer"
              aria-expanded={targetType === 'post' ? expandedBody : undefined}
            >
              {title}
            </button>
          </h2>
        )}

        {/* Meta line */}
        <p className="lantern-post-meta">{relativeAgo}</p>

        {/* Body (2-line clamped with Show more toggle) */}
        {body && (
          <p className={`lantern-post-body ${expandedBody ? '' : 'is-clamped'}`}>
            {body}
          </p>
        )}

        {hasLongBody && (
          <button
            type="button"
            onClick={handleShowMoreClick}
            className="lantern-show-more cursor-pointer"
            aria-expanded={expandedBody}
          >
            {expandedBody ? 'Show less' : 'Show more'}
          </button>
        )}

        {/* Action Row (No clock icon!) */}
        <div className="lantern-actions">
          <button
            type="button"
            onClick={handleShareClick}
            className={`lantern-action cursor-pointer ${copied ? 'is-on' : ''}`}
            aria-label="Share"
            title={copied ? 'Link copied!' : 'Share'}
          >
            <Send className="w-5 h-5" strokeWidth={1.7} />
            {copied && <span className="text-xs">Copied</span>}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onLike?.();
            }}
            className={`lantern-action cursor-pointer ${isLiked ? 'is-on' : ''}`}
            aria-label={`${likeCount} likes`}
          >
            <Heart
              className="w-5 h-5"
              strokeWidth={1.7}
              fill={isLiked ? 'currentColor' : 'none'}
            />
            <span>{formatNumber(likeCount)}</span>
          </button>

          {showComment && (
            <button
              type="button"
              onClick={handleCommentClick}
              className={`lantern-action cursor-pointer ${commentsOpen ? 'is-on' : ''}`}
              style={
                commentsOpen
                  ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent-ink)' }
                  : undefined
              }
              aria-expanded={commentsOpen}
              aria-label={`${commentCount} comments`}
            >
              <MessageCircle
                className="w-5 h-5"
                strokeWidth={1.7}
                fill={commentsOpen ? 'currentColor' : 'none'}
              />
              <span>{formatNumber(commentCount)}</span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSave?.();
            }}
            className={`lantern-action cursor-pointer ${isSaved ? 'is-on' : ''}`}
            aria-label="Save to library"
            title={isSaved ? 'Saved to library' : 'Save to library'}
          >
            <Bookmark
              className="w-5 h-5"
              strokeWidth={1.7}
              fill={isSaved ? 'currentColor' : 'none'}
            />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setReportOpen(true);
            }}
            className="lantern-action cursor-pointer"
            aria-label="Report"
            title="Report"
          >
            <Flag className="w-5 h-5" strokeWidth={1.7} />
          </button>
        </div>

        {/* LinkedIn-Style Inline Comments Section (only in single column) */}
        {!isGridLayout && inlineComments}
      </article>

      {reportOpen && (
        <ReportModal
          targetType={targetType}
          targetId={itemId}
          circleId={circleId}
          onClose={() => setReportOpen(false)}
        />
      )}

      {/* Instagram-style Modal for Posts in Grid Layout */}
      {targetType === 'post' && isGridLayout && (
        <PostModal
          post={{
            id: itemId,
            targetType,
            authorName,
            authorInitials,
            authorColor,
            authorAvatar,
            authorUsername,
            createdAt,
            imageUrl,
            badgeLabel,
            title,
            body,
            circleId,
            circleName: badgeLabel,
            likeCount,
            isLiked,
            commentCount,
            isSaved,
            isOwner,
            authorId,
            convertedToDiscussionId,
          }}
          isOpen={showModal}
          onClose={() => setShowModal(false)}
          onLike={onLike}
          onSave={onSave}
        />
      )}
    </>
  );
}
