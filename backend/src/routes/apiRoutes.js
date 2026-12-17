import express from 'express';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { requireGuestPreviewOrAuth } from '../middleware/guestPreview.js';
import { createRateLimiter, publicApiRateLimiter, publicSearchRateLimiter } from '../middleware/rateLimiter.js';

import * as authCtrl from '../controllers/authController.js';
import * as postCtrl from '../controllers/postController.js';
import * as discCtrl from '../controllers/discussionController.js';
import * as knowCtrl from '../controllers/knowledgeController.js';
import * as circleCtrl from '../controllers/circleController.js';
import * as circleCommunityCtrl from '../controllers/circleCommunityController.js';
import * as msgCtrl from '../controllers/messageController.js';
import * as notifCtrl from '../controllers/notificationController.js';
import * as libCtrl from '../controllers/libraryController.js';
import * as searchCtrl from '../controllers/searchController.js';
import * as adminCtrl from '../controllers/adminController.js';
import * as aiCtrl from '../controllers/aiController.js';
import * as userCtrl from '../controllers/userController.js';
import * as publicCtrl from '../controllers/publicController.js';
import * as feedCtrl from '../controllers/feedController.js';
import * as dashboardCtrl from '../controllers/dashboardController.js';

const router = express.Router();
const configuredAIRateLimit = Number.parseInt(process.env.AI_RATE_LIMIT_PER_MINUTE, 10);
const aiGenerationRateLimiter = createRateLimiter({
  windowMs: 60000,
  max: Number.isSafeInteger(configuredAIRateLimit) && configuredAIRateLimit > 0 ? configuredAIRateLimit : 10,
  endpointName: 'knowledge-ai',
  message: 'Too many AI requests. Please wait a moment before trying again.',
});

// ==========================================
// 1. UNIFIED FEED (For you, Trending, Following, Latest)
// ==========================================
router.get('/feed', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, feedCtrl.getUnifiedFeed);

// ==========================================
// 2. PUBLIC READ-ONLY PREVIEW APIS (120s limit + rate limited)
// ==========================================
router.get('/public/session/preview-token', publicCtrl.getPreviewSession);
router.get('/public/demo-accounts', publicApiRateLimiter, publicCtrl.getDemoAccounts);
router.get('/public/discover', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, publicCtrl.getPublicDiscover);
router.get('/public/posts/:postId', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, publicCtrl.getPublicPostById);
router.get('/public/discussions/:discussionId', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, publicCtrl.getPublicDiscussionById);
router.get('/public/knowledge/:articleId', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, publicCtrl.getPublicKnowledgeById);
router.get('/public/users/:username', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, publicCtrl.getPublicUserByUsername);
router.get('/public/circles/:slugOrId', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, publicCtrl.getPublicCircle);

// ==========================================
// 3. AUTHENTICATION LIFECYCLE
// ==========================================
router.post('/auth/register', authCtrl.register);
router.post('/auth/login', authCtrl.login);
router.post('/auth/logout', requireAuth, authCtrl.logout);
router.get('/auth/me', requireAuth, authCtrl.getMe);
router.patch('/auth/password', requireAuth, authCtrl.changePassword);
router.post('/auth/forgot-password', authCtrl.forgotPassword);
router.post('/auth/reset-password', authCtrl.resetPassword);
router.post('/auth/verify-email', authCtrl.verifyEmail);

// ==========================================
// 4. USERS & PROFILES (People discovery, target profile vs own profile)
// ==========================================
router.get('/users/me', requireAuth, userCtrl.getMe);
router.patch('/users/me', requireAuth, userCtrl.updateProfile);
router.patch('/users/me/privacy', requireAuth, userCtrl.updateAccountPrivacy);
router.get('/users/:username', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, userCtrl.getUserByUsername);
router.post('/users/:userId/follow', requireAuth, userCtrl.toggleFollowUser);
router.get('/users', optionalAuth, requireGuestPreviewOrAuth, publicSearchRateLimiter, userCtrl.searchUsers);

// ==========================================
// 5. POSTS
// ==========================================
router.get('/posts', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, postCtrl.getPosts);
router.get('/posts/:postId', optionalAuth, requireGuestPreviewOrAuth, postCtrl.getPostById);
router.post('/posts', requireAuth, postCtrl.createPost);
router.post('/posts/:postId/like', requireAuth, postCtrl.toggleLikePost);
router.get('/posts/:postId/replies', requireAuth, postCtrl.getPostReplies);
router.post('/posts/:postId/replies', requireAuth, postCtrl.addPostReply);
router.post('/posts/:postId/save', requireAuth, postCtrl.savePost);
router.patch('/posts/:postId', requireAuth, postCtrl.updatePost);
router.delete('/posts/:postId', requireAuth, postCtrl.deletePost);
router.post('/posts/:postId/convert-to-discussion', requireAuth, postCtrl.convertPostToDiscussion);
router.post('/posts/:postId/knowledge-drafts', requireAuth, knowCtrl.createDraftFromPost);

// ==========================================
// 6. DISCUSSIONS
// ==========================================
router.get('/discussions', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, discCtrl.getDiscussions);
router.get('/discussions/:discussionId', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, discCtrl.getDiscussionById);
router.patch('/discussions/:discussionId', requireAuth, discCtrl.updateDiscussion);
router.delete('/discussions/:discussionId', requireAuth, discCtrl.deleteDiscussion);
router.post('/discussions', requireAuth, discCtrl.createDiscussion);
router.post('/discussions/:discussionId/upvote', requireAuth, discCtrl.upvoteDiscussion);
router.post('/discussions/:discussionId/save', requireAuth, discCtrl.saveDiscussion);
router.post('/discussions/:discussionId/contributions', requireAuth, discCtrl.addContribution);
router.patch('/discussions/:discussionId/contributions/:contributionId', requireAuth, discCtrl.updateContribution);
router.delete('/discussions/:discussionId/contributions/:contributionId', requireAuth, discCtrl.deleteContribution);
router.post('/discussions/:discussionId/knowledge-drafts', requireAuth, knowCtrl.createDraftFromDiscussion);

// ==========================================
// 7. KNOWLEDGE
// ==========================================
router.get('/knowledge', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, knowCtrl.getKnowledgeArticles);
router.get('/knowledge/drafts', requireAuth, knowCtrl.getUserDrafts);
router.post('/knowledge/drafts', requireAuth, knowCtrl.createIndependentDraft);
router.post('/knowledge/:articleId/edit-draft', requireAuth, knowCtrl.createArticleEditingDraft);
router.get('/knowledge/drafts/:draftId', requireAuth, knowCtrl.getDraftById);
router.patch('/knowledge/drafts/:draftId', requireAuth, knowCtrl.updateDraft);
router.delete('/knowledge/drafts/:draftId', requireAuth, knowCtrl.discardDraft);
router.post('/knowledge/drafts/:draftId/publish', requireAuth, knowCtrl.publishDraft);
router.post('/knowledge/drafts/:draftId/update-sources', requireAuth, knowCtrl.updateDraftSources);
router.get('/knowledge/:articleId/versions', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, knowCtrl.getArticleVersions);
router.post('/knowledge/:articleId/restore-version/:versionId', requireAuth, knowCtrl.restoreArticleVersion);
router.get('/knowledge/:articleId/sources', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, knowCtrl.getArticleSources);
router.get('/knowledge/:articleId', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, knowCtrl.getKnowledgeById);
router.patch('/knowledge/:articleId', requireAuth, knowCtrl.updateKnowledgeArticle);
router.delete('/knowledge/:articleId', requireAuth, knowCtrl.deleteKnowledgeArticle);
router.post('/knowledge', requireAuth, knowCtrl.createKnowledge);
router.post('/knowledge/:articleId/helpful', requireAuth, knowCtrl.voteHelpful);
router.post('/knowledge/:articleId/save', requireAuth, knowCtrl.saveKnowledge);

// ==========================================
// 8. CIRCLES
// ==========================================
router.get('/circles/categories', optionalAuth, requireGuestPreviewOrAuth, circleCtrl.getCircleCategories);
router.get('/circles/joined', requireAuth, circleCtrl.getJoinedCircles);
router.get('/circles/invitations', requireAuth, circleCtrl.getMyInvitations);
router.get('/circles', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, circleCtrl.getCircles);
router.post('/circles', requireAuth, circleCtrl.createCircle);
router.get('/circles/:circleId', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, circleCtrl.getCircleById);
router.patch('/circles/:circleId', requireAuth, circleCtrl.updateCircle);
router.delete('/circles/:circleId', requireAuth, circleCtrl.deleteCircle);
router.post('/circles/:circleId/join', requireAuth, circleCtrl.joinCircle);
router.post('/circles/:circleId/invite-link', requireAuth, circleCtrl.createCircleInviteLink);
router.delete('/circles/:circleId/invite-link', requireAuth, circleCtrl.revokeCircleInviteLink);
router.post('/circles/invite-links/:token/redeem', requireAuth, circleCtrl.redeemCircleInviteLink);
router.post('/circles/:circleId/leave', requireAuth, circleCtrl.leaveCircle);
router.get('/circles/:circleId/members', optionalAuth, requireGuestPreviewOrAuth, circleCtrl.getCircleMembers);
router.get('/circles/:circleId/membership-requests', requireAuth, circleCtrl.getMembershipRequests);
router.post('/circles/:circleId/membership-requests/:requestId/approve', requireAuth, circleCtrl.approveMembershipRequest);
router.post('/circles/:circleId/membership-requests/:requestId/reject', requireAuth, circleCtrl.rejectMembershipRequest);
router.patch('/circles/:circleId/members/:userId/role', requireAuth, circleCtrl.changeMemberRole);
router.delete('/circles/:circleId/members/:userId', requireAuth, circleCtrl.removeCircleMember);
router.post('/circles/:circleId/members/:userId/ban', requireAuth, circleCtrl.banCircleMember);
router.post('/circles/:circleId/members/:userId/unban', requireAuth, circleCtrl.unbanCircleMember);
router.post('/circles/:circleId/members/:userId/mute', requireAuth, circleCtrl.muteCircleMember);
router.post('/circles/:circleId/members/:userId/unmute', requireAuth, circleCtrl.unmuteCircleMember);
router.post('/circles/:circleId/invitations', requireAuth, circleCtrl.createInvitation);
router.get('/circles/:circleId/invitations', requireAuth, circleCtrl.getCircleInvitations);
router.post('/circles/:circleId/invitations/:invitationId/accept', requireAuth, circleCtrl.acceptInvitation);
router.post('/circles/:circleId/invitations/:invitationId/decline', requireAuth, circleCtrl.declineInvitation);
router.delete('/circles/:circleId/invitations/:invitationId', requireAuth, circleCtrl.cancelInvitation);
router.get('/circles/:circleId/home', optionalAuth, requireGuestPreviewOrAuth, circleCommunityCtrl.getCircleHome);
router.get('/circles/:circleId/posts', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, circleCommunityCtrl.getCirclePosts);
router.get('/circles/:circleId/discussions', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, circleCommunityCtrl.getCircleDiscussions);
router.get('/circles/:circleId/knowledge', optionalAuth, requireGuestPreviewOrAuth, publicApiRateLimiter, circleCommunityCtrl.getCircleKnowledge);
router.get('/circles/:circleId/activity', optionalAuth, requireGuestPreviewOrAuth, circleCommunityCtrl.getCircleActivity);
router.get('/circles/:circleId/analytics', requireAuth, circleCommunityCtrl.getCircleAnalytics);
router.post('/circles/:circleId/announcements', requireAuth, circleCommunityCtrl.createAnnouncement);
router.patch('/circles/:circleId/announcements/:announcementId', requireAuth, circleCommunityCtrl.updateAnnouncement);
router.delete('/circles/:circleId/announcements/:announcementId', requireAuth, circleCommunityCtrl.deleteAnnouncement);
router.post('/circles/:circleId/featured', requireAuth, circleCommunityCtrl.featureCircleContent);
router.delete('/circles/:circleId/featured/:featuredId', requireAuth, circleCommunityCtrl.unfeatureCircleContent);
router.patch('/circles/:circleId/featured/order', requireAuth, circleCommunityCtrl.reorderCircleFeaturedContent);
router.get('/circles/:circleId/reports', requireAuth, circleCommunityCtrl.getCircleReports);
router.post('/circles/:circleId/reports', requireAuth, circleCommunityCtrl.reportCircleContent);
router.patch('/circles/:circleId/reports/:reportId', requireAuth, circleCommunityCtrl.resolveCircleReport);
router.post('/circles/:circleId/moderation/content/:contentType/:contentId/delete', requireAuth, circleCommunityCtrl.moderateDeleteCircleContent);

// ==========================================
// 9. MESSAGES
// ==========================================
router.get('/conversations', requireAuth, msgCtrl.getConversations);
router.post('/conversations', requireAuth, msgCtrl.startConversation);
router.get('/conversations/:conversationId', requireAuth, msgCtrl.getConversation);
router.get('/conversations/:conversationId/messages', requireAuth, msgCtrl.getMessages);
router.post('/conversations/:conversationId/messages', requireAuth, msgCtrl.sendMessage);
router.patch('/conversations/:conversationId/messages/:messageId', requireAuth, msgCtrl.updateMessage);
router.delete('/conversations/:conversationId/messages/:messageId', requireAuth, msgCtrl.deleteMessage);
router.post('/conversations/:conversationId/read', requireAuth, msgCtrl.markConversationRead);
router.post('/conversations/:conversationId/mute', requireAuth, msgCtrl.muteConversation);
router.post('/conversations/:conversationId/unmute', requireAuth, msgCtrl.unmuteConversation);

// ==========================================
// 10. NOTIFICATIONS & ACTIVITY
// ==========================================
router.get('/notifications', requireAuth, notifCtrl.getNotifications);
router.get('/notifications/preferences', requireAuth, notifCtrl.getNotificationPreferences);
router.patch('/notifications/preferences', requireAuth, notifCtrl.updateNotificationPreferences);
router.patch('/notifications/:id/read', requireAuth, notifCtrl.markAsRead);
router.post('/notifications/read-all', requireAuth, notifCtrl.markAllAsRead);

// ==========================================
// 11. LIBRARY
// ==========================================
router.get('/library', requireAuth, libCtrl.getLibrary);
router.post('/library/items/:itemType/:itemId/save', requireAuth, libCtrl.toggleLibraryItem);
router.patch('/library/items/:savedItemId', requireAuth, libCtrl.updateLibraryItem);
router.get('/library/collections', requireAuth, libCtrl.getCollections);
router.post('/library/collections', requireAuth, libCtrl.createLibraryCollection);
router.patch('/library/collections/:collectionId', requireAuth, libCtrl.renameLibraryCollection);
router.delete('/library/collections/:collectionId', requireAuth, libCtrl.deleteLibraryCollection);
router.get('/library/collections/:collectionId/items', requireAuth, libCtrl.getLibraryCollectionItems);
router.put('/library/collections/:collectionId/items/:savedItemId', requireAuth, libCtrl.setLibraryCollectionItem);
router.delete('/library/collections/:collectionId/items/:savedItemId', requireAuth, libCtrl.setLibraryCollectionItem);

// ==========================================
// 12. SEARCH
// ==========================================
router.get('/search', optionalAuth, requireGuestPreviewOrAuth, publicSearchRateLimiter, searchCtrl.globalSearch);

// ==========================================
// 13. ADMIN & MODERATION
// ==========================================
router.delete('/admin/posts/:postId', requireAuth, postCtrl.moderateDeletePost);
router.delete('/admin/discussions/:discussionId', requireAuth, adminCtrl.moderateDeleteDiscussion);
router.delete('/admin/knowledge/:articleId', requireAuth, adminCtrl.moderateDeleteKnowledgeArticle);
router.get('/admin/overview', requireAuth, adminCtrl.getAdminOverview);
router.get('/admin/users', requireAuth, adminCtrl.getAdminUsers);
router.get('/admin/users/:userId/content', requireAuth, adminCtrl.getAdminUserContent);
router.patch('/admin/users/:userId/role', requireAuth, adminCtrl.updateUserRole);
router.patch('/admin/users/:userId/status', requireAuth, adminCtrl.updateUserStatus);
router.patch('/admin/reports/:reportId', requireAuth, adminCtrl.updateReport);
router.post('/reports', requireAuth, adminCtrl.submitReport);
router.get('/dashboard/overview', requireAuth, dashboardCtrl.getDashboardOverview);
router.get('/dashboard/content', requireAuth, dashboardCtrl.getDashboardContent);
router.get('/dashboard/drafts', requireAuth, dashboardCtrl.getDashboardDrafts);
router.post('/dashboard/drafts', requireAuth, dashboardCtrl.createDashboardDraft);
router.patch('/dashboard/drafts/:draftId', requireAuth, dashboardCtrl.updateDashboardDraft);
router.delete('/dashboard/drafts/:draftId', requireAuth, dashboardCtrl.deleteDashboardDraft);
router.post('/dashboard/drafts/:draftId/publish', requireAuth, dashboardCtrl.publishDashboardDraft);
router.get('/dashboard/moderation', requireAuth, dashboardCtrl.getDashboardModeration);
router.post('/dashboard/appeals', requireAuth, dashboardCtrl.submitDashboardAppeal);
router.get('/admin/appeals', requireAuth, dashboardCtrl.getPendingDashboardAppeals);
router.patch('/admin/appeals/:appealId', requireAuth, dashboardCtrl.reviewDashboardAppeal);

// ==========================================
// 14. AI WRITING PARTNER
// ==========================================
router.get('/ai/status', requireAuth, aiCtrl.getAIAvailability);
router.post('/ai/knowledge/outline', requireAuth, aiGenerationRateLimiter, aiCtrl.generateOutline);
router.post('/ai/knowledge/draft', requireAuth, aiGenerationRateLimiter, aiCtrl.draftArticle);
router.post('/ai/knowledge/draft-section', requireAuth, aiGenerationRateLimiter, aiCtrl.draftSection);
router.post('/ai/knowledge/rewrite', requireAuth, aiGenerationRateLimiter, aiCtrl.rewriteSelection);
router.post('/ai/knowledge/assistant', requireAuth, aiGenerationRateLimiter, aiCtrl.assistantMessage);
router.post('/ai/knowledge/review', requireAuth, aiGenerationRateLimiter, aiCtrl.reviewDraft);
router.get('/admin/ai/usage', requireAuth, aiCtrl.getAIAdminStats);

export default router;
