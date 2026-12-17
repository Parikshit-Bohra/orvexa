import { query } from '../db/client.js';
import { accessibleContentSql } from './contentAccess.js';

export const getSavedItems = async (userId, itemType = null) => {
  const result = await query(
    `SELECT id::text AS "id",
            user_id::text AS "userId", item_type AS "itemType",
            item_id::text AS "itemId", title, description, author, category,
            metadata, personal_note AS "personalNote",
            reading_status AS "readingStatus", created_at AS "createdAt",
            updated_at AS "updatedAt"
     FROM saves
     WHERE user_id = $1 AND ($2::text IS NULL OR item_type = $2)
     ORDER BY created_at DESC`,
    [userId, itemType]
  );
  return result.rows;
};

export const toggleSavedContent = async (userId, itemType, itemId, content) => {
  if (!['post', 'discussion', 'knowledge'].includes(itemType) || !content) {
    return null;
  }
  const existing = await query(
    `DELETE FROM saves
     WHERE user_id = $1 AND item_type = $2 AND item_id = $3
     RETURNING id`,
    [userId, itemType, itemId]
  );
  if (existing.rowCount > 0) {
    if (itemType === 'post') {
      await query('UPDATE posts SET save_count = GREATEST(save_count - 1, 0) WHERE id = $1', [itemId]);
    }
    if (itemType === 'knowledge') {
      await query('UPDATE knowledge_articles SET save_count = GREATEST(save_count - 1, 0) WHERE id = $1', [itemId]);
    }
    return { saved: false };
  }

  const inserted = await query(
    `INSERT INTO saves (user_id, item_type, item_id, title, description, author, category, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, '{}'::jsonb)
     ON CONFLICT (user_id, item_type, item_id) DO NOTHING
     RETURNING id`,
    [
      userId,
      itemType,
      itemId,
      content.title || '',
      content.body || content.summary || '',
      content.authorName || '',
      content.category || '',
    ]
  );
  if (inserted.rowCount > 0) {
    if (itemType === 'post') {
      await query('UPDATE posts SET save_count = save_count + 1 WHERE id = $1', [itemId]);
    }
    if (itemType === 'knowledge') {
      await query('UPDATE knowledge_articles SET save_count = save_count + 1 WHERE id = $1', [itemId]);
    }
  }
  return { saved: true };
};

export const updateSavedItemPersonalization = async (userId, savedItemId, fields) => {
  const assignments = [];
  const values = [userId, savedItemId];
  if (Object.hasOwn(fields, 'personalNote')) {
    assignments.push(`personal_note = $${values.length + 1}`);
    values.push(fields.personalNote);
  }
  if (Object.hasOwn(fields, 'readingStatus')) {
    if (!['Unread', 'Reading', 'Completed'].includes(fields.readingStatus)) {
      const error = new Error('Invalid reading status');
      error.status = 400;
      throw error;
    }
    assignments.push(`reading_status = $${values.length + 1}`);
    values.push(fields.readingStatus);
  }
  if (!assignments.length) return null;
  assignments.push('updated_at = NOW()');
  const result = await query(
    `UPDATE saves SET ${assignments.join(', ')}
     WHERE id = $2 AND user_id = $1
     RETURNING id::text AS "id", personal_note AS "personalNote",
               reading_status AS "readingStatus", updated_at AS "updatedAt"`,
    values
  );
  return result.rows[0] || null;
};

export const listCollections = async (userId) => {
  const result = await query(
    `SELECT c.id::text AS "id", c.name, c.description,
            c.created_at AS "createdAt", c.updated_at AS "updatedAt",
            count(ci.saved_item_id)::int AS "itemCount"
     FROM library_collections c
     LEFT JOIN library_collection_items ci ON ci.collection_id = c.id
     WHERE c.user_id = $1
     GROUP BY c.id
     ORDER BY c.updated_at DESC`,
    [userId]
  );
  return result.rows;
};

export const createCollection = async (userId, name, description = '') => {
  const result = await query(
    `INSERT INTO library_collections (user_id, name, description)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, name) DO NOTHING
     RETURNING id::text AS "id", name, description,
               created_at AS "createdAt", updated_at AS "updatedAt"`,
    [userId, name, description]
  );
  return result.rows[0] || null;
};

export const updateCollection = async (userId, collectionId, fields) => {
  const result = await query(
    `UPDATE library_collections
     SET name = COALESCE($3, name),
         description = COALESCE($4, description),
         updated_at = NOW()
     WHERE id = $2 AND user_id = $1
     RETURNING id::text AS "id", name, description,
               created_at AS "createdAt", updated_at AS "updatedAt"`,
    [userId, collectionId, fields.name ?? null, fields.description ?? null]
  );
  return result.rows[0] || null;
};

export const deleteCollection = async (userId, collectionId) => {
  const result = await query(
    'DELETE FROM library_collections WHERE id = $2 AND user_id = $1 RETURNING id',
    [userId, collectionId]
  );
  return result.rowCount > 0;
};

export const setCollectionItem = async (userId, collectionId, savedItemId, present) => {
  const owned = await query(
    `SELECT 1 FROM library_collections c
     JOIN saves s ON s.id = $3 AND s.user_id = c.user_id
     WHERE c.id = $2 AND c.user_id = $1`,
    [userId, collectionId, savedItemId]
  );
  if (!owned.rows.length) return false;
  if (present) {
    await query(
      `INSERT INTO library_collection_items (collection_id, saved_item_id)
       VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [collectionId, savedItemId]
    );
  } else {
    await query(
      'DELETE FROM library_collection_items WHERE collection_id = $1 AND saved_item_id = $2',
      [collectionId, savedItemId]
    );
  }
  await query('UPDATE library_collections SET updated_at = NOW() WHERE id = $1', [collectionId]);
  return true;
};

export const getCollectionSavedIds = async (userId, collectionId) => {
  const result = await query(
    `SELECT ci.saved_item_id::text AS "savedItemId"
     FROM library_collection_items ci
     JOIN library_collections c ON c.id = ci.collection_id
     WHERE c.id = $2 AND c.user_id = $1`,
    [userId, collectionId]
  );
  return result.rows.map((row) => row.savedItemId);
};

export const getSavedContent = async (itemType, ids, viewerId) => {
  if (!ids.length) return [];

  const statements = {
    post: `
      SELECT p.id::text AS "id",
             p.author_id::text AS "authorId", u.display_name AS "authorName",
             u.username AS "authorUsername", u.avatar AS "authorAvatar",
             p.circle_id::text AS "circleId", c.name AS "circleName",
             p.title, p.body, p.image_url AS "imageUrl", p.tags, p.visibility,
             p.status, p.like_count AS "likeCount", p.save_count AS "saveCount",
             p.created_at AS "createdAt", p.updated_at AS "updatedAt"
      FROM posts p
      JOIN users u ON u.id = p.author_id
      LEFT JOIN circles c ON c.id = p.circle_id
      WHERE p.id = ANY($1::uuid[]) AND p.status = 'published'
        AND ${accessibleContentSql('p', 2)}
    `,
    discussion: `
      SELECT d.id::text AS "id",
             d.author_id::text AS "authorId", u.display_name AS "authorName",
             u.username AS "authorUsername", u.avatar AS "authorAvatar",
             d.circle_id::text AS "circleId", c.name AS "circleName",
             d.title, d.body, d.image_url AS "imageUrl", d.category, d.tags,
             d.visibility, d.status, d.votes, d.comments_count AS "commentsCount",
             d.created_at AS "createdAt", d.updated_at AS "updatedAt"
      FROM discussions d
      JOIN users u ON u.id = d.author_id
      LEFT JOIN circles c ON c.id = d.circle_id
      WHERE d.id = ANY($1::uuid[]) AND d.status NOT IN ('removed', 'closed')
        AND ${accessibleContentSql('d', 2)}
    `,
    knowledge: `
      SELECT k.id::text AS "id",
             k.author_id::text AS "authorId", u.display_name AS "authorName",
             u.username AS "authorUsername", u.avatar AS "authorAvatar",
             k.circle_id::text AS "circleId", c.name AS "circleName",
             k.title, k.subtitle, k.summary, k.content, k.body,
             k.cover_image AS "coverImage", k.format, k.category,
             k.topics, k.tags, k.visibility, k.status, k.read_time AS "readTime",
             k.published_at AS "publishedAt", k.created_at AS "createdAt",
             k.updated_at AS "updatedAt"
      FROM knowledge_articles k
      JOIN users u ON u.id = k.author_id
      LEFT JOIN circles c ON c.id = k.circle_id
      WHERE k.id = ANY($1::uuid[]) AND k.status = 'published'
        AND ${accessibleContentSql('k', 2)}
    `,
  };

  if (!Object.hasOwn(statements, itemType)) return [];
  const statement = statements[itemType];
  const result = await query(statement, [ids, viewerId]);
  return result.rows;
};
