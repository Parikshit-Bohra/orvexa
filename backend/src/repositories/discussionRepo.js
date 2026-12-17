import { query, withTransaction } from '../db/client.js';
import { accessibleContentSql, authorizeCircleContentSql } from './contentAccess.js';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const discussionColumns = `
  d.id::text AS "id",
  d.author_id::text AS "authorId",
  COALESCE(d.author_name, u.display_name) AS "authorName",
  COALESCE(d.author_initials, u.initials) AS "authorInitials",
  COALESCE(d.author_color, u.avatar_color) AS "authorColor",
  u.avatar AS "authorAvatar", u.username AS "authorUsername",
  d.circle_id::text AS "circleId", c.name AS "circleName",
  d.title, d.body, d.image_url AS "imageUrl", d.category, d.tags,
  d.visibility, d.status, d.is_locked AS "isLocked",
  d.origin_post_id::text AS "originPostId", d.origin_metadata AS "originMetadata",
  d.pinned_contribution_id::text AS "pinnedContributionId",
  d.created_at AS "createdAt", d.updated_at AS "updatedAt"`;

const contributionColumns = `
  dc.id::text AS "id",
  dc.discussion_id::text AS "discussionId",
  dc.parent_contribution_id::text AS "parentContributionId",
  dc.author_id::text AS "authorId",
  COALESCE(dc.author_name, u.display_name) AS "authorName",
  COALESCE(dc.author_initials, u.initials) AS "authorInitials",
  COALESCE(dc.author_color, u.avatar_color) AS "authorColor",
  dc.body, dc.votes, dc.status, dc.depth,
  dc.origin_post_reply_id::text AS "originPostReplyId",
  dc.is_migrated_from_post AS "isMigratedFromPost",
  dc.created_at AS "createdAt", dc.updated_at AS "updatedAt"`;

const isUuid = (id) => typeof id === 'string' && uuidPattern.test(id);

const getDiscussionRow = async (discussionId, viewerId, { lock = false, client = null } = {}) => {
  if (!isUuid(discussionId)) return null;
  const execute = client ? client.query.bind(client) : query;
  const result = await execute(
    `SELECT ${discussionColumns},
            (SELECT COUNT(*)::int FROM discussion_votes dv
             WHERE dv.discussion_id = d.id) AS votes,
            (SELECT COUNT(*)::int FROM discussion_contributions dc
             WHERE dc.discussion_id = d.id AND dc.status = 'active') AS "commentsCount",
            (SELECT COUNT(DISTINCT dc.author_id)::int FROM discussion_contributions dc
             WHERE dc.discussion_id = d.id AND dc.status = 'active') AS "contributorsCount",
            EXISTS (
              SELECT 1 FROM discussion_votes dv
              WHERE dv.discussion_id = d.id AND dv.user_id = $2
            ) AS "viewerVoted",
            EXISTS (
              SELECT 1 FROM saves s
              WHERE s.item_type = 'discussion' AND s.item_id = d.id AND s.user_id = $2
            ) AS "isSaved"
     FROM discussions d
     JOIN users u ON u.id = d.author_id
     LEFT JOIN circles c ON c.id = d.circle_id
     WHERE d.id = $1 AND d.status NOT IN ('removed', 'closed')
       AND ${accessibleContentSql('d', 2)}
     ${lock ? 'FOR UPDATE OF d' : ''}`,
    [discussionId, viewerId]
  );
  return result.rows[0] ?? null;
};

const loadContributions = async (discussionId, client = null) => {
  const execute = client ? client.query.bind(client) : query;
  const result = await execute(
    `SELECT ${contributionColumns}, u.avatar AS "authorAvatar",
            u.username AS "authorUsername"
     FROM discussion_contributions dc
     JOIN users u ON u.id = dc.author_id
     WHERE dc.discussion_id = $1 AND dc.status = 'active'
     ORDER BY dc.created_at ASC, dc.id ASC`,
    [discussionId]
  );
  return result.rows;
};

export const getDiscussions = async ({
  viewerId,
  followingIds = null,
  category = null,
  status = null,
  sort = null,
  mode = null,
  limit = 20,
  offset = 0,
}) => {
  const params = [viewerId];
  const filters = [`d.status NOT IN ('removed', 'closed')`, accessibleContentSql('d', 1)];
  if (category) {
    params.push(category);
    filters.push(`d.category = $${params.length}`);
  }
  if (status) {
    params.push(status);
    filters.push(`d.status = $${params.length}`);
  }
  if (followingIds) {
    params.push(followingIds);
    filters.push(`d.author_id = ANY($${params.length}::uuid[])`);
  }
  const orderBy = mode === 'latest' || sort === 'Newest' || sort === 'latest'
    ? 'd.created_at DESC'
    : mode === 'trending' || sort === 'Most discussed'
      ? 'd.votes DESC, d.comments_count DESC, d.created_at DESC'
      : 'd.votes DESC, d.created_at DESC';
  params.push(limit, offset);
  const result = await query(
    `SELECT ${discussionColumns},
            (SELECT COUNT(*)::int FROM discussion_votes dv
             WHERE dv.discussion_id = d.id) AS votes,
            (SELECT COUNT(*)::int FROM discussion_contributions dc
             WHERE dc.discussion_id = d.id AND dc.status = 'active') AS "commentsCount",
            (SELECT COUNT(DISTINCT dc.author_id)::int FROM discussion_contributions dc
             WHERE dc.discussion_id = d.id AND dc.status = 'active') AS "contributorsCount",
            EXISTS (
              SELECT 1 FROM discussion_votes dv
              WHERE dv.discussion_id = d.id AND dv.user_id = $1
            ) AS "viewerVoted",
            EXISTS (
              SELECT 1 FROM saves s
              WHERE s.item_type = 'discussion' AND s.item_id = d.id AND s.user_id = $1
            ) AS "isSaved"
     FROM discussions d
     JOIN users u ON u.id = d.author_id
     LEFT JOIN circles c ON c.id = d.circle_id
     WHERE ${filters.join('\n AND ')}
     ORDER BY ${orderBy}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return result.rows.map((discussion) => ({
    ...discussion,
    voteCount: discussion.votes,
    contributionCount: discussion.commentsCount,
    contributorCount: discussion.contributorsCount,
    viewerVote: discussion.viewerVoted ? 1 : 0,
    hasUpvoted: Boolean(discussion.viewerVoted),
    isSaved: Boolean(discussion.isSaved),
    saved: Boolean(discussion.isSaved),
  }));
};

export const getDiscussionDetail = async (discussionId, viewerId) => {
  const discussion = await getDiscussionRow(discussionId, viewerId);
  if (!discussion) return null;
  const [contributions, originPostResult] = await Promise.all([
    loadContributions(discussionId),
    discussion.originPostId
      ? query(
        `SELECT p.id::text AS "id", p.title, p.body,
                COALESCE(p.author_name, u.display_name) AS "authorName",
                COALESCE(p.author_initials, u.initials) AS "authorInitials",
                COALESCE(p.author_color, u.avatar_color) AS "authorColor",
                p.created_at AS "createdAt"
         FROM posts p JOIN users u ON u.id = p.author_id WHERE p.id = $1`,
        [discussion.originPostId]
      )
      : Promise.resolve({ rows: [] }),
  ]);
  const contributionCount = contributions.length;
  const contributorCount = new Set(contributions.map(({ authorId }) => authorId)).size;
  return {
    discussion: {
      ...discussion,
      contributionCount,
      contributorCount,
      viewerVote: discussion.viewerVoted ? 1 : 0,
      hasUpvoted: Boolean(discussion.viewerVoted),
      isSaved: Boolean(discussion.isSaved),
      saved: Boolean(discussion.isSaved),
      originPost: originPostResult.rows[0] ?? null,
    },
    contributions,
    totalContributions: contributionCount,
    distinctContributors: contributorCount,
  };
};

export const createDiscussion = async ({
  user,
  title,
  body,
  category,
  tags,
  imageUrl,
  circleId,
  visibility,
}) => {
  if (!title || !body) return { error: 'Title and context are required', status: 400 };
  const circleAccess = await authorizeCircleContentSql({
    circleId,
    userId: user.id,
    contentType: 'discussion',
    visibility,
  });
  if (circleAccess.error) return circleAccess;
  const result = await query(
    `INSERT INTO discussions (
       author_id, author_name, author_initials, author_color, circle_id, title,
       body, image_url, category, tags, visibility, status, contributors_count
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'open', 0)
     RETURNING id::text AS "id", author_id::text AS "authorId",
               $2::text AS "authorName", $3::text AS "authorInitials",
               $4::text AS "authorColor", circle_id::text AS "circleId", title,
               body, image_url AS "imageUrl", category, tags, visibility, status,
               0 AS votes, 0 AS "commentsCount", 0 AS "contributorsCount",
               created_at AS "createdAt", updated_at AS "updatedAt"`,
    [
      user.id,
      user.displayName,
      user.initials,
      user.avatarColor,
      circleAccess.circle?.id ?? null,
      title.trim(),
      body.trim(),
      imageUrl || '',
      category || 'General',
      Array.isArray(tags) ? tags : ['#ideas'],
      circleAccess.visibility,
    ]
  );
  return { discussion: result.rows[0] };
};

export const toggleDiscussionVote = async (discussionId, userId) => {
  if (!await getDiscussionRow(discussionId, userId)) return null;
  return withTransaction(async (client) => {
    await client.query('SELECT id FROM discussions WHERE id = $1 FOR UPDATE', [discussionId]);
    const removed = await client.query(
      'DELETE FROM discussion_votes WHERE discussion_id = $1 AND user_id = $2 RETURNING discussion_id',
      [discussionId, userId]
    );
    const hasUpvoted = removed.rowCount === 0;
    if (hasUpvoted) {
      await client.query(
        'INSERT INTO discussion_votes (discussion_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [discussionId, userId]
      );
    }
    const countResult = await client.query(
      'SELECT COUNT(*)::int AS count FROM discussion_votes WHERE discussion_id = $1',
      [discussionId]
    );
    await client.query(
      'UPDATE discussions SET votes = $2, updated_at = NOW() WHERE id = $1',
      [discussionId, countResult.rows[0].count]
    );
    return {
      votes: countResult.rows[0].count,
      voteCount: countResult.rows[0].count,
      viewerVote: hasUpvoted ? 1 : 0,
      hasUpvoted,
      voted: hasUpvoted,
    };
  });
};

export const addDiscussionContribution = async ({
  discussionId,
  user,
  body,
  type,
  parentContributionId,
}) =>
  withTransaction(async (client) => {
    const discussion = await getDiscussionRow(discussionId, user.id, { client, lock: true });
    if (!discussion) return { error: 'Discussion not found', status: 404 };
    const cleanBody = typeof body === 'string' ? body.trim() : '';
    if (!cleanBody) return { error: 'Contribution text is required', status: 400 };
    let parent = null;
    let depth = 0;
    if (parentContributionId) {
      if (!isUuid(parentContributionId)) {
        return { error: 'Parent contribution not found', status: 404 };
      }
      const parentResult = await client.query(
        `SELECT id::text AS id, author_id::text AS "authorId", depth
         FROM discussion_contributions
         WHERE id = $1 AND discussion_id = $2 AND status = 'active'`,
        [parentContributionId, discussionId]
      );
      parent = parentResult.rows[0];
      if (!parent) return { error: 'Parent contribution not found', status: 404 };
      depth = parent.depth + 1;
    }
    const result = await client.query(
      `INSERT INTO discussion_contributions (
         discussion_id, author_id, author_name, author_initials, author_color,
         parent_contribution_id, body, depth
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id::text AS id`,
      [
        discussionId,
        user.id,
        user.displayName,
        user.initials,
        user.avatarColor,
        parent?.id ?? null,
        cleanBody,
        depth,
      ]
    );
    const contributionId = result.rows[0].id;
    const stats = await reconcileDiscussionCountsWithClient(client, discussionId);
    const recipients = [...new Set([discussion.authorId, parent?.authorId].filter((id) => id && id !== user.id))];
    if (recipients.length) {
      await client.query(
        `INSERT INTO notifications (
           recipient_id, actor_id, actor_name, actor_initials, actor_color,
           type, title, target_type, target_id
         )
         SELECT recipient.id, $2, $3, $4, $5, 'contribution',
                CASE WHEN $6::uuid IS NOT NULL AND recipient.id = $6::uuid
                  THEN 'replied to your contribution on "' || COALESCE(NULLIF($7, ''), 'a discussion') || '"'
                  WHEN $6::uuid IS NOT NULL
                  THEN 'replied to a contribution on "' || COALESCE(NULLIF($7, ''), 'a discussion') || '"'
                  ELSE 'contributed to your discussion "' || COALESCE(NULLIF($7, ''), 'Untitled discussion') || '"'
                END,
                'discussion', $8
         FROM users recipient
         WHERE recipient.id = ANY($1::uuid[])
           AND recipient.notification_preferences->>'replies' IS DISTINCT FROM 'false'`,
        [
          recipients,
          user.id,
          user.displayName,
          user.initials,
          user.avatarColor,
          parent?.authorId ?? null,
          discussion.title,
          discussionId,
        ]
      );
    }
    const contributionResult = await client.query(
      `SELECT ${contributionColumns}, u.avatar AS "authorAvatar",
              u.username AS "authorUsername"
       FROM discussion_contributions dc JOIN users u ON u.id = dc.author_id
       WHERE dc.id = $1`,
      [contributionId]
    );
    return {
      contribution: contributionResult.rows[0],
      ...stats,
    };
  });

const reconcileDiscussionCountsWithClient = async (client, discussionId) => {
  const result = await client.query(
    `SELECT COUNT(*)::int AS contributions,
            COUNT(DISTINCT author_id)::int AS contributors
     FROM discussion_contributions
     WHERE discussion_id = $1 AND status = 'active'`,
    [discussionId]
  );
  const counts = result.rows[0];
  await client.query(
    `UPDATE discussions
     SET comments_count = $2, contributors_count = $3, updated_at = NOW()
     WHERE id = $1`,
    [discussionId, counts.contributions, counts.contributors]
  );
  return {
    contributionCount: counts.contributions,
    contributorCount: counts.contributors,
    commentsCount: counts.contributions,
    contributorsCount: counts.contributors,
  };
};

export const reconcileDiscussionCounts = async (discussionId) =>
  withTransaction(async (client) => {
    if (!isUuid(discussionId)) return null;
    const result = await client.query(
      `SELECT COUNT(*)::int AS contributions,
              COUNT(DISTINCT author_id)::int AS contributors
       FROM discussion_contributions
       WHERE discussion_id = $1 AND status = 'active'`,
      [discussionId]
    );
    const counts = result.rows[0];
    await client.query(
      `UPDATE discussions
       SET comments_count = $2, contributors_count = $3, updated_at = NOW()
       WHERE id = $1`,
      [discussionId, counts.contributions, counts.contributors]
    );
    const discussion = await getDiscussionRow(discussionId, null, { client });
    return {
      contributionCount: counts.contributions,
      contributorCount: counts.contributors,
      voteCount: discussion?.votes ?? 0,
      discussion,
      contributions: await loadContributions(discussionId, client),
    };
  });

export const updateDiscussionContribution = async ({
  discussionId,
  contributionId,
  userId,
  body,
}) => {
  if (!isUuid(contributionId)) return { error: 'Contribution not found', status: 404 };
  const discussion = await getDiscussionRow(discussionId, userId);
  if (!discussion) return { error: 'Discussion not found', status: 404 };
  const cleanBody = typeof body === 'string' ? body.trim() : '';
  if (!cleanBody) return { error: 'Contribution text is required', status: 400 };
  const result = await query(
    `UPDATE discussion_contributions
     SET body = $4, updated_at = NOW()
     WHERE id = $1 AND discussion_id = $2 AND author_id = $3 AND status = 'active'
     RETURNING id::text AS id`,
    [contributionId, discussionId, userId, cleanBody]
  );
  if (!result.rows[0]) {
    const owner = await query(
      `SELECT author_id::text AS "authorId"
       FROM discussion_contributions
       WHERE id = $1 AND discussion_id = $2 AND status = 'active'`,
      [contributionId, discussionId]
    );
    if (!owner.rows[0]) return { error: 'Contribution not found', status: 404 };
    return owner.rows[0].authorId === userId
      ? { error: 'Contribution not found', status: 404 }
      : { error: 'You can only edit your own contributions', status: 403 };
  }
  const updated = await query(
    `SELECT ${contributionColumns}, u.avatar AS "authorAvatar",
            u.username AS "authorUsername"
     FROM discussion_contributions dc JOIN users u ON u.id = dc.author_id
     WHERE dc.id = $1`,
    [result.rows[0].id]
  );
  return { contribution: updated.rows[0] };
};

export const deleteDiscussionContribution = async ({
  discussionId,
  contributionId,
  userId,
}) => withTransaction(async (client) => {
  if (!isUuid(contributionId)) return { error: 'Contribution not found', status: 404 };
  if (!await getDiscussionRow(discussionId, userId)) {
    return { error: 'Discussion not found', status: 404 };
  }
  const result = await client.query(
    `UPDATE discussion_contributions
     SET status = 'removed', updated_at = NOW()
     WHERE id = $1 AND discussion_id = $2 AND author_id = $3 AND status = 'active'
     RETURNING id`,
    [contributionId, discussionId, userId]
  );
  if (!result.rowCount) {
    const owner = await client.query(
      `SELECT author_id::text AS "authorId"
       FROM discussion_contributions
       WHERE id = $1 AND discussion_id = $2 AND status = 'active'`,
      [contributionId, discussionId]
    );
    if (!owner.rows[0]) return { error: 'Contribution not found', status: 404 };
    return owner.rows[0].authorId === userId
      ? { error: 'Contribution not found', status: 404 }
      : { error: 'You can only delete your own contributions', status: 403 };
  }
  return {
    success: true,
    ...(await reconcileDiscussionCountsWithClient(client, discussionId)),
  };
});

export const deleteDiscussion = async (discussionId, userId) => {
  if (!isUuid(discussionId)) return { error: 'Discussion not found', status: 404 };
  const result = await query(
    `UPDATE discussions SET status = 'removed', updated_at = NOW()
     WHERE id = $1 AND author_id = $2 RETURNING id`,
    [discussionId, userId]
  );
  if (!result.rowCount) {
    const existing = await query('SELECT id FROM discussions WHERE id = $1', [discussionId]);
    return existing.rowCount
      ? { error: 'Unauthorized to delete this discussion', status: 403 }
      : { error: 'Discussion not found', status: 404 };
  }
  return { success: true, message: 'Discussion deleted successfully' };
};

export const updateDiscussion = async (discussionId, userId, fields) => {
  if (!isUuid(discussionId)) return { error: 'Discussion not found', status: 404 };
  const existing = await getDiscussionRow(discussionId, userId);
  if (!existing) return { error: 'Discussion not found', status: 404 };
  if (existing.authorId !== userId) return { error: 'Unauthorized to edit this discussion', status: 403 };
  const result = await query(
    `UPDATE discussions
     SET title = CASE WHEN $3::boolean THEN $4 ELSE title END,
         body = CASE WHEN $5::boolean THEN $6 ELSE body END,
         image_url = CASE WHEN $7::boolean THEN $8 ELSE image_url END,
         category = CASE WHEN $9::boolean THEN $10 ELSE category END,
         tags = CASE WHEN $11::boolean THEN $12::text[] ELSE tags END,
         updated_at = NOW()
     WHERE id = $1 AND author_id = $2
     RETURNING id::text AS "id", author_id::text AS "authorId",
               author_name AS "authorName", author_initials AS "authorInitials",
               author_color AS "authorColor", circle_id::text AS "circleId",
               title, body, image_url AS "imageUrl", category, tags, visibility,
               status, votes, comments_count AS "commentsCount",
               contributors_count AS "contributorsCount", created_at AS "createdAt",
               updated_at AS "updatedAt"`,
    [
      discussionId,
      userId,
      fields.title !== undefined,
      fields.title === undefined ? null : String(fields.title).trim(),
      fields.body !== undefined,
      fields.body === undefined ? null : String(fields.body).trim(),
      fields.imageUrl !== undefined,
      fields.imageUrl === undefined ? null : String(fields.imageUrl).trim(),
      fields.category !== undefined,
      fields.category ?? null,
      Array.isArray(fields.tags),
      Array.isArray(fields.tags) ? fields.tags : null,
    ]
  );
  return { discussion: result.rows[0] };
};

