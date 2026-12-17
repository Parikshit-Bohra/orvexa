import {
  addDiscussionContribution,
  createDiscussion as createDiscussionRecord,
  deleteDiscussion as deleteDiscussionRecord,
  deleteDiscussionContribution,
  getDiscussionDetail,
  getDiscussions as getDiscussionsRecord,
  reconcileDiscussionCounts,
  toggleDiscussionVote,
  updateDiscussion as updateDiscussionRecord,
  updateDiscussionContribution,
} from '../repositories/discussionRepo.js';
import { getFollowedUserIds } from '../repositories/feedRepo.js';
import { getSavedContent, toggleSavedContent } from '../repositories/libraryRepo.js';

const respondError = (res, result) => {
  if (!result?.error) return false;
  res.status(result.status).json({ error: result.error });
  return true;
};

export const getDiscussions = async (req, res, next) => {
  try {
    const { category, sort, status, mode } = req.query;
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    if (mode === 'following' && !req.user) {
      return res.status(401).json({
        error: 'Please log in to view discussions from people you follow.',
        code: 'AUTHENTICATION_REQUIRED',
      });
    }
    let followingIds = null;
    if (mode === 'following') {
      followingIds = await getFollowedUserIds(req.user.id);
      if (!followingIds.length) return res.json({ discussions: [] });
    }
    const discussions = await getDiscussionsRecord({
      viewerId: req.user?.id ?? null,
      followingIds,
      category: category && category !== 'All categories' ? String(category) : null,
      status: status && status !== 'All statuses'
        ? String(status).toLowerCase().replaceAll(' ', '_')
        : null,
      sort: sort ? String(sort) : null,
      mode: mode ? String(mode) : null,
      limit,
      offset: (page - 1) * limit,
    });
    res.json({ discussions });
  } catch (err) {
    next(err);
  }
};

export const getDiscussionById = async (req, res, next) => {
  try {
    const result = await getDiscussionDetail(req.params.discussionId, req.user?.id ?? null);
    if (!result) return res.status(404).json({ error: 'Discussion not found' });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const createDiscussion = async (req, res, next) => {
  try {
    const result = await createDiscussionRecord({ ...req.body, user: req.user });
    if (respondError(res, result)) return;
    res.status(201).json({
      discussion: {
        ...result.discussion,
        voteCount: 0,
        contributionCount: 0,
        contributorCount: 0,
        viewerVote: 0,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const upvoteDiscussion = async (req, res, next) => {
  try {
    const result = await toggleDiscussionVote(req.params.discussionId, req.user.id);
    if (!result) return res.status(404).json({ error: 'Discussion not found' });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const saveDiscussion = async (req, res, next) => {
  try {
    const content = (await getSavedContent('discussion', [req.params.discussionId], req.user.id))[0];
    if (!content) return res.status(404).json({ message: 'Discussion is unavailable or inaccessible' });
    res.json(await toggleSavedContent(req.user.id, 'discussion', req.params.discussionId, content));
  } catch (err) {
    next(err);
  }
};

export const addContribution = async (req, res, next) => {
  try {
    const result = await addDiscussionContribution({
      discussionId: req.params.discussionId,
      user: req.user,
      body: req.body.body,
      type: req.body.type,
      parentContributionId: req.body.parentContributionId || null,
    });
    if (respondError(res, result)) return;
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

export const updateContribution = async (req, res, next) => {
  try {
    const result = await updateDiscussionContribution({
      discussionId: req.params.discussionId,
      contributionId: req.params.contributionId,
      userId: req.user.id,
      body: req.body?.body,
    });
    if (respondError(res, result)) return;
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const deleteContribution = async (req, res, next) => {
  try {
    const result = await deleteDiscussionContribution({
      discussionId: req.params.discussionId,
      contributionId: req.params.contributionId,
      userId: req.user.id,
    });
    if (respondError(res, result)) return;
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const deleteDiscussion = async (req, res, next) => {
  try {
    const result = await deleteDiscussionRecord(req.params.discussionId, req.user.id);
    if (respondError(res, result)) return;
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const updateDiscussion = async (req, res, next) => {
  try {
    const result = await updateDiscussionRecord(
      req.params.discussionId,
      req.user.id,
      req.body || {}
    );
    if (respondError(res, result)) return;
    res.json({ success: true, discussion: result.discussion });
  } catch (err) {
    next(err);
  }
};

export { reconcileDiscussionCounts };
