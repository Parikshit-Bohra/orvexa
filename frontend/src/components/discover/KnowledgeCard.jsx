import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import LanternFeedItem from './LanternFeedItem';
import { apiPost } from '../../api/client';

export default function KnowledgeCard({ article, onOpenReader }) {
  const outletContext = useOutletContext();
  const showToast = outletContext?.showToast;
  const [override, setOverride] = useState(null);
  const activeOverride = override?.id === article.id ? override : null;

  const helpful = activeOverride?.helpful ?? (article.helpfulCount ?? article.helpfulVotes ?? 0);
  const voted = activeOverride?.voted ?? Boolean(article.hasVotedHelpful);
  const saved = activeOverride?.saved ?? Boolean(article.isSaved || article.saved);

  const handleHelpful = async () => {
    try {
      const res = await apiPost(`/knowledge/${article.id}/helpful`, {});
      const nextHelpful =
        res?.helpfulCount !== undefined
          ? res.helpfulCount
          : res?.helpfulVotes !== undefined
          ? res.helpfulVotes
          : helpful;
      const nextVoted = res?.helpful !== undefined ? Boolean(res.helpful) : !voted;
      setOverride({ id: article.id, helpful: nextHelpful, voted: nextVoted, saved });
    } catch {
      setOverride({
        id: article.id,
        helpful: voted ? Math.max(0, helpful - 1) : helpful + 1,
        voted: !voted,
        saved,
      });
    }
  };

  const handleSave = async () => {
    try {
      const res = await apiPost(`/knowledge/${article.id}/save`, {});
      const nextSaved = Boolean(res?.saved);
      setOverride({ id: article.id, helpful, voted, saved: nextSaved });
      window.dispatchEvent(new Event('orvexa-library-refresh'));
      showToast?.(nextSaved ? 'Saved to your library' : 'Removed from your library');
    } catch (err) {
      showToast?.(err.message || 'Unable to update saved item');
    }
  };

  const readLabel = article.readTime || (article.readTimeMinutes ? `${article.readTimeMinutes} min` : '5 min');

  return (
    <LanternFeedItem
      itemId={article.id}
      targetType="knowledge"
      circleId={article.circleId}
      authorName={article.authorName || article.author?.displayName || 'Orvexa Member'}
      authorInitials={article.authorInitials || article.authorName?.slice(0, 2).toUpperCase() || 'OP'}
      authorColor={article.authorColor || 'green'}
      authorAvatar={article.authorAvatar || article.author?.avatar || ''}
      authorUsername={article.authorUsername || article.author?.username || ''}
      createdAt={article.createdAt}
      imageUrl={article.coverImage || article.imageUrl}
      badgeLabel={readLabel}
      title={article.title}
      body={article.summary || article.excerpt || (typeof article.body === 'string' ? article.body : '')}
      likeCount={helpful}
      isLiked={voted}
      showComment={false}
      isSaved={saved}
      onOpenDetail={() => onOpenReader?.(article)}
      onComment={() => onOpenReader?.(article)}
      onLike={handleHelpful}
      onSave={handleSave}
    />
  );
}
