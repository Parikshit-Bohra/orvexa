import {
  getSavedContent,
  getSavedItems,
  toggleSavedContent,
  updateSavedItemPersonalization,
  listCollections,
  createCollection,
  updateCollection,
  deleteCollection,
  setCollectionItem,
  getCollectionSavedIds,
} from '../repositories/libraryRepo.js';

const normalizeType = (type) => type && type !== 'all' ? type : null;
const toText = (value) => {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(toText).filter(Boolean).join(' ');
  if (!value || typeof value !== 'object') return '';
  if (typeof value.text === 'string') return value.text;
  if (Object.hasOwn(value, 'content')) return toText(value.content);
  if (Object.hasOwn(value, 'data')) return toText(value.data);
  return Object.values(value)
    .filter((entry) => typeof entry !== 'object' || entry !== null)
    .map(toText)
    .filter(Boolean)
    .join(' ');
};

export const getLibrary = async (req, res, next) => {
  try {
    const type = normalizeType(req.query.type);
    if (type && !['post', 'discussion', 'knowledge'].includes(type)) {
      return res.status(400).json({ message: 'Invalid content type' });
    }
    const savedItems = await getSavedItems(req.user.id, type);
    const contentByType = new Map();
    for (const itemType of ['post', 'discussion', 'knowledge']) {
      const ids = savedItems.filter((item) => item.itemType === itemType).map((item) => item.itemId);
      const content = await getSavedContent(itemType, ids, req.user.id);
      contentByType.set(itemType, new Map(content.map((item) => [item.id, item])));
    }

    let items = savedItems.map((saved) => {
      const content = contentByType.get(saved.itemType)?.get(saved.itemId);
      if (!content) {
        return {
          id: saved.id,
          itemType: saved.itemType,
          itemId: saved.itemId,
            title: toText(saved.title) || 'Unavailable item',
            description: toText(saved.description),
            author: toText(saved.author) || 'Unknown author',
            category: toText(saved.category),
          metadata: saved.metadata,
          personalNote: saved.personalNote,
          readingStatus: saved.readingStatus,
          savedAt: saved.createdAt,
          unavailable: true,
          content: null,
        };
      }
      return {
        id: saved.id,
        itemType: saved.itemType,
        itemId: saved.itemId,
        title: toText(content.title) || toText(saved.title),
        description: toText(content.body) || toText(content.summary) || toText(saved.description),
        author: toText(content.authorName) || toText(saved.author),
        category: toText(content.category) || toText(saved.category),
        metadata: saved.metadata,
        personalNote: saved.personalNote,
        readingStatus: saved.readingStatus,
        content,
        savedAt: saved.createdAt,
        unavailable: false,
      };
    });

    const search = String(req.query.search || '').trim().toLowerCase();
    if (search) {
      items = items.filter((item) =>
        [item.title, item.description, item.author, item.category]
          .some((value) => String(value || '').toLowerCase().includes(search))
      );
    }
    const status = req.query.status;
    if (status) items = items.filter((item) => item.readingStatus === status);
    items.sort((a, b) => req.query.sort === 'oldest'
      ? new Date(a.savedAt) - new Date(b.savedAt)
      : new Date(b.savedAt) - new Date(a.savedAt));

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 100));
    const total = items.length;
    items = items.slice((page - 1) * limit, page * limit);
    res.json({ items, total, page, limit });
  } catch (err) {
    next(err);
  }
};

export const toggleLibraryItem = async (req, res, next) => {
  try {
    const { itemType, itemId } = req.params;
    const content = (await getSavedContent(itemType, [itemId], req.user.id))[0];
    if (!content) return res.status(404).json({ message: 'Content is unavailable or inaccessible' });
    const result = await toggleSavedContent(req.user.id, itemType, itemId, content);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const updateLibraryItem = async (req, res, next) => {
  try {
    const fields = {};
    if (Object.hasOwn(req.body, 'personalNote')) fields.personalNote = String(req.body.personalNote).slice(0, 5000);
    if (Object.hasOwn(req.body, 'readingStatus')) fields.readingStatus = req.body.readingStatus;
    const item = await updateSavedItemPersonalization(req.user.id, req.params.savedItemId, fields);
    if (!item) return res.status(404).json({ message: 'Saved item not found' });
    res.json({ item });
  } catch (err) {
    next(err);
  }
};

export const getCollections = async (req, res, next) => {
  try {
    res.json({ collections: await listCollections(req.user.id) });
  } catch (err) {
    next(err);
  }
};

export const createLibraryCollection = async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ message: 'Collection name is required' });
    const collection = await createCollection(req.user.id, name.slice(0, 100), String(req.body.description || '').slice(0, 500));
    if (!collection) return res.status(409).json({ message: 'A collection with this name already exists' });
    res.status(201).json({ collection });
  } catch (err) {
    next(err);
  }
};

export const renameLibraryCollection = async (req, res, next) => {
  try {
    const fields = {};
    if (Object.hasOwn(req.body, 'name')) fields.name = String(req.body.name).trim().slice(0, 100);
    if (Object.hasOwn(req.body, 'description')) fields.description = String(req.body.description).slice(0, 500);
    if (fields.name === '') return res.status(400).json({ message: 'Collection name is required' });
    const collection = await updateCollection(req.user.id, req.params.collectionId, fields);
    if (!collection) return res.status(404).json({ message: 'Collection not found' });
    res.json({ collection });
  } catch (err) {
    next(err);
  }
};

export const deleteLibraryCollection = async (req, res, next) => {
  try {
    if (!await deleteCollection(req.user.id, req.params.collectionId)) {
      return res.status(404).json({ message: 'Collection not found' });
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};

export const setLibraryCollectionItem = async (req, res, next) => {
  try {
    const present = req.method === 'PUT';
    const ok = await setCollectionItem(req.user.id, req.params.collectionId, req.params.savedItemId, present);
    if (!ok) return res.status(404).json({ message: 'Collection or saved item not found' });
    res.json({ added: present });
  } catch (err) {
    next(err);
  }
};

export const getLibraryCollectionItems = async (req, res, next) => {
  try {
    const ids = await getCollectionSavedIds(req.user.id, req.params.collectionId);
    res.json({ savedItemIds: ids });
  } catch (err) {
    next(err);
  }
};
