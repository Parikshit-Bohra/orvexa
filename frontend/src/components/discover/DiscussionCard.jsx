import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import LanternFeedItem from './LanternFeedItem';
import { apiPost } from '../../api/client';

export default function DiscussionCard({ discussion, onOpenDetail }) {
  const outletContext = useOutletContext();
  const showToast = outletContext?.showToast;
  const [override, setOverride] = useState(null);
  const activeOverride = override?.id === discussion.id ? override : null;

  const votes = activeOverride?.votes ?? (discussion.votes || discussion.voteCount || 0);
  const voted = activeOverride?.voted ?? Boolean(discussion.hasUpvoted || discussion.voted);
  const saved = activeOverride?.saved ?? Boolean(discussion.isSaved || discussion.saved);

  const handleUpvote = async () => {
    try {
      const res = await apiPost(`/discussions/${discussion.id}/upvote`, {});
      const newVotes = res.voteCount !== undefined ? res.voteCount : res.votes;
      const nextVoted = Boolean(res.hasUpvoted || res.viewerVote === 1);
      setOverride({ id: discussion.id, votes: newVotes, voted: nextVoted, saved });
    } catch {
      setOverride({
        id: discussion.id,
        votes: voted ? Math.max(0, votes - 1) : votes + 1,
        voted: !voted,
        saved,
      });
    }
  };

  const handleSave = async () => {
    try {
      const res = await apiPost(`/discussions/${discussion.id}/save`, {});
      const nextSaved = Boolean(res?.saved);
      setOverride({ id: discussion.id, votes, voted, saved: nextSaved });
      window.dispatchEvent(new Event('orvexa-library-refresh'));
      showToast?.(nextSaved ? 'Saved to your library' : 'Removed from your library');
    } catch (err) {
      showToast?.(err.message || 'Unable to update saved item');
    }
  };

  const contributionCount =
    discussion.contributionCount !== undefined
      ? discussion.contributionCount
      : discussion.commentsCount || 0;

  return (
    <LanternFeedItem
      itemId={discussion.id}
      targetType="discussion"
      circleId={discussion.circleId}
      authorName={discussion.authorName || discussion.author?.displayName || 'Orvexa Member'}
      authorInitials={discussion.authorInitials || discussion.authorName?.slice(0, 2).toUpperCase() || 'OP'}
      authorColor={discussion.authorColor || 'purple'}
      authorAvatar={discussion.authorAvatar || discussion.author?.avatar || ''}
      authorUsername={discussion.authorUsername || discussion.author?.username || ''}
      createdAt={discussion.createdAt}
      imageUrl={discussion.imageUrl || discussion.coverImage}
      badgeLabel={discussion.category || 'Discussion'}
      title={discussion.title}
      body={discussion.body}
      likeCount={votes}
      isLiked={voted}
      commentCount={contributionCount}
      isSaved={saved}
      onOpenDetail={() => onOpenDetail?.(discussion)}
      onComment={() => onOpenDetail?.(discussion)}
      onLike={handleUpvote}
      onSave={handleSave}
    />
  );
}
