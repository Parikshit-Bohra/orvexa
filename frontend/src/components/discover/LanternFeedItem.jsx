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
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import Avatar from '../common/Avatar';
import ReportModal from '../common/ReportModal';
import InlinePostComments from './InlinePostComments';
import { apiGet, apiPost } from '../../api/client';
import { useAuth } from '../../hooks/useAuth';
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
  post: { label: 'Post' },
  discussion: { label: 'Discussion' },
  knowledge: { label: 'Knowledge' },
};

// Instagram-style Modal Component for Posts in Grid Layout
function PostModal({
  post,
  isOpen,
  onClose,
  onLike,
  onSave,
  onComment,
  onShare,
  onStartEdit,
  onStartDelete,
  onStartConvert,
  onSynthesizeKnowledge,
  isOwner,
  user,
  navigate,
}) {
  const [expandedBody, setExpandedBody] = useState(false);
  const [loadedImageUrl, setLoadedImageUrl] = useState('');
  const [errorImageUrl, setErrorImageUrl] = useState('');
  const [replies, setReplies] = useState(null);
  const [loadingReplies, setLoadingReplies] = useState(false);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const commentsContainerRef = useRef(null);
  const [override, setOverride] = useState(null);
  const [commentText, setCommentText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const activeOverride = override?.id === post.id ? override : null;
  const likes = activeOverride?.likes ?? (post.likeCount || 0);
  const liked = activeOverride?.liked ?? Boolean(post.hasLiked || post.isLiked);
  const saved = activeOverride?.saved ?? Boolean(post.isSaved || post.saved);
  const commentCount = activeOverride?.commentCount ?? (replies !== null ? replies.length : post.commentCount ?? post.commentsCount ?? 0);

  useEffect(() => {
    if (isOpen) {
      // Prevent body scroll when modal is open
      document.body.style.overflow = 'hidden';
      // Load comments when modal opens
      if (replies === null) {
        loadReplies();
      }
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  const loadReplies = async () => {
    setLoadingReplies(true);
    try {
      const res = await apiGet(`/posts/${post.id}`);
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
      setReplies((prev) => prev || []);
    } finally {
      setLoadingReplies(false);
    }
  };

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

  const handleSubmitComment = async (e) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;
    if (!user) {
      navigate('/login');
      return;
    }

    try {
      setSubmitting(true);
      const res = await apiPost(`/posts/${post.id}/replies`, {
        body: trimmed,
      });
      if (res?.reply) {
        setReplies((prev) => [...(prev || []), res.reply]);
        const updatedCount = (replies?.length || 0) + 1;
        setOverride({ id: post.id, likes, liked, saved, commentCount: updatedCount });
        setCommentText('');
      }
    } catch (err) {
      console.error('Failed to add comment:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const hasLongBody = typeof post.body === 'string' && post.body.trim().length > 110;
  const profileHref = post.authorUsername ? `/profile/${post.authorUsername}` : null;
  const typeBadge = TYPE_BADGE_STYLES[post.targetType || 'post'] || TYPE_BADGE_STYLES.post;
  const relativeShort = formatRelativeShort(post.createdAt);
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
        {post.imageUrl && !imgError && (
          <div className="relative w-full md:flex-[0_0_58%] h-[38vh] md:h-full shrink-0" style={{ backgroundColor: 'var(--surface-2)' }}>
            {!imgLoaded && <div className="absolute inset-0 lantern-skeleton" />}
            <img
              src={post.imageUrl}
              alt={post.title || post.authorName}
              loading="lazy"
              onLoad={() => setLoadedImageUrl(post.imageUrl)}
              onError={() => setErrorImageUrl(post.imageUrl)}
              className={`w-full h-full object-contain transition-opacity duration-300 ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
            />
            {post.badgeLabel && (
              <span className="absolute right-3 bottom-3 z-10 px-2 py-1 rounded text-[11px] font-semibold" style={{ backgroundColor: 'rgba(0,0,0,0.7)', color: '#fff' }}>
                {post.badgeLabel}
              </span>
            )}
          </div>
        )}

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
                className={`lantern-type-badge lantern-type-badge--${typeBadge.label.toLowerCase()}`}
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
              <p className={`leading-relaxed whitespace-pre-line ${expandedBody ? '' : 'line-clamp-3'}`} style={{ color: 'var(--ink-2)', fontSize: '15px' }}>
                {post.body}
              </p>
            )}

            {hasLongBody && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpandedBody((prev) => !prev);
                }}
                className="flex w-fit text-sm font-semibold cursor-pointer items-center gap-1"
                style={{ color: 'var(--accent)' }}
              >
                {expandedBody ? 'Show less' : 'Show more'}
              </button>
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
                onClick={onComment}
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
            <div ref={commentsContainerRef} className="mt-4 pt-4 border-t space-y-3" style={{ borderColor: 'var(--border)' }}>
              {loadingReplies ? (
                <div className="space-y-3 pt-2" aria-label="Loading comments">
                  {[0, 1].map((idx) => (
                    <div key={idx} className="flex gap-3">
                      <div className="w-8 h-8 rounded-full lantern-skeleton shrink-0" />
                      <div className="flex-1 space-y-1.5 rounded-xl p-3" style={{ backgroundColor: 'var(--surface-2)' }}>
                        <div className="h-3 w-28 rounded lantern-skeleton" />
                        <div className="h-3 w-full rounded lantern-skeleton" />
                        <div className="h-3 w-2/3 rounded lantern-skeleton" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : replies?.length === 0 ? (
                <p className="text-sm py-4 text-center" style={{ color: 'var(--muted)' }}>
                  No comments yet. Be the first to share your thoughts!
                </p>
              ) : (
                <div className="space-y-3">
                  {replies?.map((reply) => (
                    <div key={reply.id} className="flex gap-3">
                      <Avatar
                        src={reply.authorAvatar}
                        initials={reply.authorInitials || reply.authorName?.slice(0, 2).toUpperCase() || 'OP'}
                        color={reply.authorColor || 'blue'}
                        size="w-8 h-8 text-[11px]"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="rounded-xl p-3" style={{ backgroundColor: 'var(--surface-2)' }}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[13px] font-bold truncate" style={{ color: 'var(--ink)' }}>
                                  {reply.authorName || 'Orvexa Member'}
                                </span>
                                {Boolean(post.authorId) &&
                                  String(reply.authorId?.id || reply.authorId) === String(post.authorId?.id || post.authorId) && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--muted)', color: '#ffffff' }}>
                                      Author
                                    </span>
                                  )}
                              </div>
                              {reply.authorHeadline && (
                                <div className="text-[11px] truncate" style={{ color: 'var(--muted)' }}>
                                  {reply.authorHeadline}
                                </div>
                              )}
                            </div>
                            <span className="text-[11px] shrink-0" style={{ color: 'var(--muted)' }}>
                              {formatRelativeShort(reply.createdAt)}
                            </span>
                          </div>
                          <p className="mt-2 text-[13.5px] leading-relaxed whitespace-pre-line" style={{ color: 'var(--ink-2)' }}>
                            {reply.body}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Comment Composer */}
              <form onSubmit={handleSubmitComment} className="mt-3 flex items-start gap-3">
                <Avatar
                  src={user?.avatar}
                  initials={user?.initials || 'OP'}
                  color={user?.avatarColor || 'purple'}
                  size="w-8 h-8 text-[11px]"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 rounded-lg border px-4 py-2" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}>
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Add a comment..."
                      className="flex-1 min-w-0 bg-transparent text-sm focus:outline-none"
                      style={{ color: 'var(--ink)' }}
                      disabled={!user}
                    />
                    {commentText.trim() && (
                      <button
                        type="submit"
                        disabled={submitting || !commentText.trim()}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-bold text-white cursor-pointer disabled:opacity-50 shrink-0"
                        style={{ backgroundColor: 'var(--accent)' }}
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{submitting ? 'Posting' : 'Post'}</span>
                      </button>
                    )}
                  </div>
                  {!user && (
                    <p className="text-[12px] mt-1" style={{ color: 'var(--muted)' }}>
                      <Link to="/login" className="underline hover:no-underline" style={{ color: 'var(--accent)' }}>Sign in</Link> to comment
                    </p>
                  )}
                </div>
              </form>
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
  const { user } = useAuth();
  const [expandedBody, setExpandedBody] = useState(false);
  const [isBodyTruncated, setIsBodyTruncated] = useState(false);
  const [loadedImageUrl, setLoadedImageUrl] = useState('');
  const [errorImageUrl, setErrorImageUrl] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const menuRef = useRef(null);
  const bodyRef = useRef(null);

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
  const isGridLayout = feedLayout === 'grid';
  const isGridCard = isGridLayout;
  const isGridPost = targetType === 'post' && isGridCard;
  const hasCardImage = Boolean(imageUrl) && !imgError;
  const isTextOnlyGridCard = isGridCard && !hasCardImage;
  const isEditorialCentered = isTextOnlyGridCard && (!body || !isBodyTruncated);

  useEffect(() => {
    if (!isGridCard || !body || !bodyRef.current) return undefined;
    const element = bodyRef.current;
    const measureOverflow = () => {
      const truncated = element.scrollHeight > element.clientHeight + 1;
      setIsBodyTruncated((current) => (current === truncated ? current : truncated));
    };
    const frame = window.requestAnimationFrame(measureOverflow);
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measureOverflow);
    observer?.observe(element);
    window.addEventListener('resize', measureOverflow);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', measureOverflow);
    };
  }, [body, hasCardImage, isGridCard]);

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
      if (isGridLayout) {
        setShowModal(true);
      } else {
        onOpenDetail?.();
      }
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
        className={`lantern-post ${isGridCard ? 'is-grid-card group' : ''} ${
          isTextOnlyGridCard ? 'is-text-only-card' : ''
        } ${isEditorialCentered ? 'is-editorial-centered' : ''}`}
        onClick={handleCardClick}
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
              className={`lantern-type-badge lantern-type-badge--${typeBadge.label.toLowerCase()}`}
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

        <div className={`lantern-post-content ${isEditorialCentered ? 'is-centered' : ''}`}>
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
                className={`cursor-pointer ${
                  isGridCard ? 'transition-colors group-hover:text-blue-600 dark:group-hover:text-blue-400' : ''
                }`}
                aria-expanded={targetType === 'post' ? (isGridPost ? showModal : expandedBody) : undefined}
              >
                {title}
              </button>
            </h2>
          )}

          {/* Meta line */}
          {!isTextOnlyGridCard && <p className="lantern-post-meta">{relativeAgo}</p>}

          {/* Grid posts clamp by media type; single-column cards retain their expandable body. */}
          {body && (
            <p
              ref={isGridCard ? bodyRef : null}
              className={`lantern-post-body ${
                isGridCard
                  ? hasCardImage
                    ? 'is-grid-image-clamped'
                    : 'is-grid-text-clamped'
                  : expandedBody
                    ? ''
                    : 'is-clamped'
              }`}
            >
              {body}
            </p>
          )}

          {isGridCard && isBodyTruncated && (
            <button
              type="button"
              onClick={handleShowMoreClick}
              className="mt-1.5 flex w-fit self-start text-sm font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
              aria-haspopup={isGridPost ? 'dialog' : undefined}
            >
              Read more →
            </button>
          )}

          {!isGridCard && hasLongBody && (
            <button
              type="button"
              onClick={handleShowMoreClick}
              className="mt-1.5 flex w-fit self-start text-sm font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
              aria-expanded={expandedBody}
            >
              {expandedBody ? 'Show less' : 'Read more →'}
            </button>
          )}
        </div>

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
          }}
          isOpen={showModal}
          onClose={() => setShowModal(false)}
          onLike={onLike}
          onSave={onSave}
          onComment={() => {}}
          onShare={handleShareClick}
          onStartEdit={onStartEdit}
          onStartDelete={onStartDelete}
          onStartConvert={onStartConvert}
          onSynthesizeKnowledge={onSynthesizeKnowledge}
          isOwner={isOwner}
          user={user}
          navigate={navigate}
        />
      )}
    </>
  );
}
