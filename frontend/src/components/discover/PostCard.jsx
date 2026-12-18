import { useState, useCallback, useRef } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import LanternFeedItem from './LanternFeedItem';
import InlinePostComments from './InlinePostComments';
import { apiGet, apiPost, apiPatch, apiDelete } from '../../api/client';
import { useAuth } from '../../hooks/useAuth';

export default function PostCard({
  post,
  onPostUpdated,
  onPostDeleted,
  initialCommentsOpen = false,
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const outletContext = useOutletContext();
  const showToast = outletContext?.showToast;

  const [override, setOverride] = useState(null);
  const activeOverride = override?.id === post.id ? override : null;

  const [commentsOpen, setCommentsOpen] = useState(initialCommentsOpen);
  const [replies, setReplies] = useState(null);
  const [loadingReplies, setLoadingReplies] = useState(false);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const commentsContainerRef = useRef(null);

  // Inline owner actions (Edit, Delete, Convert to Discussion)
  const [panelMode, setPanelMode] = useState(null); // null | 'edit' | 'delete' | 'convert'
  const [editTitle, setEditTitle] = useState(post.title || '');
  const [editBody, setEditBody] = useState(post.body || '');
  const [convertTitle, setConvertTitle] = useState(post.title || '');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const likes = activeOverride?.likes ?? (post.likeCount || 0);
  const liked = activeOverride?.liked ?? Boolean(post.hasLiked || post.isLiked);
  const saved = activeOverride?.saved ?? Boolean(post.isSaved || post.saved);
  const commentCount =
    activeOverride?.commentCount ??
    (replies !== null ? replies.length : post.commentCount ?? post.commentsCount ?? 0);

  const isOwner =
    Boolean(user) &&
    Boolean(post.authorId) &&
    String(user.id) === String(post.authorId?.id || post.authorId);

  const loadReplies = useCallback(async () => {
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
  }, [post.id, likes]);

  const handleToggleComments = () => {
    const nextOpen = !commentsOpen;
    setCommentsOpen(nextOpen);
    if (nextOpen) {
      setFocusTrigger((n) => n + 1);
      if (replies === null) {
        loadReplies();
      }
      window.requestAnimationFrame(() => {
        window.setTimeout(() => {
          const el = commentsContainerRef.current;
          if (!el) return;
          const rect = el.getBoundingClientRect();
          const preferredTop = Math.max(96, window.innerHeight * 0.44);
          if (rect.top > preferredTop || rect.bottom > window.innerHeight - 24) {
            const scrollDelta = Math.max(140, rect.top - preferredTop);
            window.scrollBy({ top: scrollDelta, behavior: 'smooth' });
          }
        }, 65);
      });
    }
  };

  const handleLike = async () => {
    try {
      const res = await apiPost(`/posts/${post.id}/like`, {});
      const nextLiked = Boolean(res.hasLiked ?? res.isLiked);
      setOverride({ id: post.id, likes: res.likeCount, liked: nextLiked, saved, commentCount });
      onPostUpdated?.({ ...post, likeCount: res.likeCount, hasLiked: nextLiked, isLiked: nextLiked });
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
      onPostUpdated?.({ ...post, saved: nextSaved, isSaved: nextSaved });
      window.dispatchEvent(new Event('orvexa-library-refresh'));
      showToast?.(nextSaved ? 'Saved to your library' : 'Removed from your library');
    } catch (err) {
      showToast?.(err.message || 'Unable to update saved item');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editBody.trim()) return;
    setActionError('');
    try {
      setActionBusy(true);
      const res = await apiPatch(`/posts/${post.id}`, {
        title: editTitle.trim(),
        body: editBody.trim(),
      });
      if (res?.post) {
        onPostUpdated?.({ ...post, ...res.post });
        setPanelMode(null);
      }
    } catch (err) {
      setActionError(err.message || 'Failed to update post.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    setActionError('');
    try {
      setActionBusy(true);
      await apiDelete(`/posts/${post.id}`);
      setPanelMode(null);
      onPostDeleted?.(post.id);
      onPostUpdated?.({ ...post, status: 'deleted' });
    } catch (err) {
      setActionError(err.message || 'Failed to delete post.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleConvertToDiscussion = async (e) => {
    e.preventDefault();
    setActionError('');
    try {
      setActionBusy(true);
      const res = await apiPost(`/posts/${post.id}/convert-to-discussion`, {
        title: convertTitle.trim() || post.title || 'Discussion',
      });
      if (res?.discussion?.id) {
        onPostUpdated?.({
          ...post,
          convertedToDiscussionId: res.discussion.id,
        });
        setPanelMode(null);
        navigate(`/discussions/${res.discussion.id}`);
      }
    } catch (err) {
      setActionError(err.message || 'Conversion failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSynthesizeKnowledge = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      const res = await apiPost(`/posts/${post.id}/knowledge-drafts`, {});
      if (res?.draft?.id) {
        navigate(`/knowledge/studio/${res.draft.id}`);
      }
    } catch (err) {
      setActionError(err.message || 'Could not start Knowledge draft.');
    }
  };

  const inlinePanel =
    panelMode === 'edit' ? (
      <form
        onSubmit={handleSaveEdit}
        onClick={(e) => e.stopPropagation()}
        className="mt-4 rounded-2xl border p-4 space-y-3"
        style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
      >
        <div className="text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
          Edit Post
        </div>
        <input
          type="text"
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          placeholder="Post title (optional)"
          className="w-full rounded-xl border px-3 py-2 text-[14px] font-semibold focus:outline-none"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
        />
        <textarea
          value={editBody}
          onChange={(e) => setEditBody(e.target.value)}
          rows={4}
          required
          className="w-full rounded-xl border px-3 py-2 text-[14px] focus:outline-none"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
        />
        {actionError && <p className="text-xs text-red-600">{actionError}</p>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setPanelMode(null)}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ color: 'var(--muted)' }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={actionBusy}
            className="px-4 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            {actionBusy ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </form>
    ) : panelMode === 'delete' ? (
      <div
        onClick={(e) => e.stopPropagation()}
        className="mt-4 rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/20 p-4 flex items-center justify-between gap-3 flex-wrap"
      >
        <div>
          <p className="text-[13.5px] font-bold text-red-700 dark:text-red-300">Delete this post permanently?</p>
          {actionError && <p className="text-xs text-red-600 mt-1">{actionError}</p>}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPanelMode(null)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ color: 'var(--ink-2)' }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={actionBusy}
            onClick={handleConfirmDelete}
            className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-red-600 text-white cursor-pointer disabled:opacity-50"
          >
            {actionBusy ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>
    ) : panelMode === 'convert' ? (
      <form
        onSubmit={handleConvertToDiscussion}
        onClick={(e) => e.stopPropagation()}
        className="mt-4 rounded-2xl border p-4 space-y-3"
        style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
      >
        <div className="text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
          Convert Post to Discussion
        </div>
        <input
          type="text"
          value={convertTitle}
          onChange={(e) => setConvertTitle(e.target.value)}
          placeholder="Discussion title"
          required
          className="w-full rounded-xl border px-3 py-2 text-[14px] font-semibold focus:outline-none"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
        />
        {actionError && <p className="text-xs text-red-600">{actionError}</p>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setPanelMode(null)}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ color: 'var(--muted)' }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={actionBusy}
            className="px-4 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            {actionBusy ? 'Converting...' : 'Convert & Open'}
          </button>
        </div>
      </form>
    ) : null;

  return (
    <LanternFeedItem
      itemId={post.id}
      targetType="post"
      circleId={post.circleId}
      convertedToDiscussionId={post.convertedToDiscussionId}
      authorName={post.authorName || post.author?.displayName || 'Orvexa Member'}
      authorInitials={post.authorInitials || post.authorName?.slice(0, 2).toUpperCase() || 'OP'}
      authorColor={post.authorColor || 'purple'}
      authorAvatar={post.authorAvatar || post.author?.avatar || ''}
      authorUsername={post.authorUsername || post.author?.username || ''}
      createdAt={post.createdAt}
      imageUrl={post.imageUrl}
      badgeLabel={post.circleName || ''}
      title={post.title}
      body={post.body}
      likeCount={likes}
      isLiked={liked}
      commentCount={commentCount}
      commentsOpen={commentsOpen}
      isSaved={saved}
      isOwner={isOwner}
      isConverted={Boolean(post.convertedToDiscussionId)}
      onOpenDetail={handleToggleComments}
      onComment={handleToggleComments}
      onLike={handleLike}
      onSave={handleSave}
      onStartEdit={() => {
        setEditTitle(post.title || '');
        setEditBody(post.body || '');
        setActionError('');
        setPanelMode((m) => (m === 'edit' ? null : 'edit'));
      }}
      onStartDelete={() => {
        setActionError('');
        setPanelMode((m) => (m === 'delete' ? null : 'delete'));
      }}
      onStartConvert={() => {
        setConvertTitle(post.title || '');
        setActionError('');
        setPanelMode((m) => (m === 'convert' ? null : 'convert'));
      }}
      onSynthesizeKnowledge={handleSynthesizeKnowledge}
      inlinePanel={inlinePanel}
      inlineComments={
        commentsOpen ? (
          <div ref={commentsContainerRef} className="lantern-comments-drawer">
            <InlinePostComments
              post={post}
              replies={replies || []}
              loading={loadingReplies}
              autoFocusTrigger={focusTrigger}
              onReplyAdded={(newReply, newCount) => {
                setReplies((prev) => [...(prev || []), newReply]);
                const updatedCount = newCount ?? (replies?.length || 0) + 1;
                setOverride({ id: post.id, likes, liked, saved, commentCount: updatedCount });
                onPostUpdated?.({
                  ...post,
                  commentCount: updatedCount,
                  commentsCount: updatedCount,
                });
              }}
            />
          </div>
        ) : null
      }
      authorId={post.authorId}
    />
  );
}
