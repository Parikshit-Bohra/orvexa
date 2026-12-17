import { useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { Bookmark, ExternalLink, FolderPlus, Search } from 'lucide-react';
import { apiDelete, apiGet, apiPatch, apiPost, apiRequest } from '../api/client';
import DiscussionDetailModal from '../components/discussion/DiscussionDetailModal';
import PostCard from '../components/discover/PostCard';

const tabs = [
  ['all', 'All'],
  ['post', 'Posts'],
  ['discussion', 'Discussions'],
  ['knowledge', 'Knowledge'],
  ['collections', 'Collections'],
];

const toText = (value) => {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(toText).filter(Boolean).join(' ');
  if (!value || typeof value !== 'object') return '';
  if (typeof value.text === 'string') return value.text;
  if (Object.hasOwn(value, 'content')) return toText(value.content);
  if (Object.hasOwn(value, 'data')) return toText(value.data);
  return Object.values(value).map(toText).filter(Boolean).join(' ');
};

export default function LibraryView() {
  const { showToast } = useOutletContext();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [collections, setCollections] = useState([]);
  const [activeTab, setActiveTab] = useState('all');
  const [activeCollection, setActiveCollection] = useState(null);
  const [collectionIds, setCollectionIds] = useState([]);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('recent');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeDiscussion, setActiveDiscussion] = useState(null);
  const [activePost, setActivePost] = useState(null);
  const [noteEditor, setNoteEditor] = useState(null);
  const [noteDraft, setNoteDraft] = useState('');

  const loadLibrary = async () => {
    setLoading(true);
    setError('');
    try {
      const [library, collectionResult] = await Promise.all([
        apiGet(`/library?sort=${sort === 'oldest' ? 'oldest' : 'recent'}&search=${encodeURIComponent(search)}&status=${status === 'all' ? '' : encodeURIComponent(status)}`),
        apiGet('/library/collections'),
      ]);
      setItems(library.items || []);
      setCollections(collectionResult.collections || []);
    } catch (err) {
      setItems([]);
      setError(err.message || 'Unable to load your library');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(loadLibrary, 250);
    return () => window.clearTimeout(timer);
  }, [search, sort, status]);

  const selectCollection = async (collection) => {
    setActiveCollection(collection);
    setActiveTab('collections');
    try {
      const result = await apiGet(`/library/collections/${collection.id}/items`);
      setCollectionIds(result.savedItemIds || []);
    } catch (err) {
      showToast(err.message || 'Unable to load collection');
    }
  };

  const openItem = async (item) => {
    if (item.unavailable) {
      showToast('This saved item is no longer available');
      return;
    }
    if (item.itemType === 'knowledge') navigate(`/knowledge/${item.itemId}`);
    if (item.itemType === 'post') {
      try {
        const result = await apiGet(`/posts/${item.itemId}`);
        setActivePost(result.post);
      } catch (err) {
        showToast(err.message || 'Unable to open post');
      }
    }
    if (item.itemType === 'discussion') setActiveDiscussion(item.content);
  };

  const removeSaved = async (item) => {
    try {
      await apiPost(`/library/items/${item.itemType}/${item.itemId}/save`, {});
      setItems((current) => current.filter((saved) => saved.id !== item.id));
      showToast('Removed from library');
    } catch (err) {
      showToast(err.message || 'Unable to remove saved item');
    }
  };

  const updatePersonal = async (savedItemId, fields) => {
    try {
      const result = await apiPatch(`/library/items/${savedItemId}`, fields);
      setItems((current) => current.map((item) => item.id === savedItemId
        ? { ...item, personalNote: result.item.personalNote, readingStatus: result.item.readingStatus }
        : item));
    } catch (err) {
      showToast(err.message || 'Unable to update saved item');
    }
  };

  const createCollection = async () => {
    const name = window.prompt('Collection name');
    if (!name?.trim()) return;
    try {
      await apiPost('/library/collections', { name: name.trim() });
      await loadLibrary();
      showToast('Collection created');
    } catch (err) {
      showToast(err.message || 'Unable to create collection');
    }
  };

  const renameCollection = async (collection) => {
    const name = window.prompt('New collection name', collection.name);
    if (!name?.trim() || name.trim() === collection.name) return;
    try {
      await apiPatch(`/library/collections/${collection.id}`, { name: name.trim() });
      await loadLibrary();
      showToast('Collection renamed');
    } catch (err) {
      showToast(err.message || 'Unable to rename collection');
    }
  };

  const deleteCollection = async (collection) => {
    if (!window.confirm(`Delete "${collection.name}"? Saved items will remain in your library.`)) return;
    try {
      await apiDelete(`/library/collections/${collection.id}`);
      setActiveCollection(null);
      setCollectionIds([]);
      await loadLibrary();
      showToast('Collection deleted');
    } catch (err) {
      showToast(err.message || 'Unable to delete collection');
    }
  };

  const removeFromCollection = async (item) => {
    if (!activeCollection) return;
    try {
      await apiDelete(`/library/collections/${activeCollection.id}/items/${item.id}`);
      setCollectionIds((current) => current.filter((id) => id !== item.id));
      showToast('Removed from collection');
    } catch (err) {
      showToast(err.message || 'Unable to remove item');
    }
  };

  const addToCollection = async (item) => {
    if (!collections.length) {
      showToast('Create a collection first');
      return;
    }
    const choices = collections.map((collection, index) => `${index + 1}. ${collection.name}`).join('\n');
    const selected = window.prompt(`Choose a collection:\n${choices}`);
    const collection = collections[Number(selected) - 1];
    if (!collection) return;
    try {
      await apiRequest(`/library/collections/${collection.id}/items/${item.id}`, { method: 'PUT' });
      showToast(`Added to ${collection.name}`);
    } catch (err) {
      showToast(err.message || 'Unable to add item');
    }
  };

  const visibleItems = activeTab === 'all'
    ? items
    : activeTab === 'collections'
      ? items.filter((item) => activeCollection && collectionIds.includes(item.id))
      : items.filter((item) => item.itemType === activeTab);

  return (
    <div className="space-y-5 w-full max-w-7xl mx-auto min-w-0 px-0 sm:px-1">
      <header className="pb-4 border-b flex flex-col sm:flex-row items-start sm:items-start justify-between gap-4" style={{ borderColor: 'var(--border)' }}>
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-[1.1px] text-[#e66c68] mb-1">PERSONAL SPACE</div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17213f] dark:text-white">My Library</h1>
          <p className="text-sm text-[#737b8d] mt-1">Your saved content, collections and reading list.</p>
        </div>
        <button type="button" onClick={createCollection} className="shrink-0 w-full sm:w-auto px-4 py-2.5 rounded-lg bg-[#5369ce] text-white text-xs font-bold">+ Create Collection</button>
      </header>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map(([value, label]) => (
          <button key={value} type="button" onClick={() => { setActiveTab(value); if (value !== 'collections') setActiveCollection(null); }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap ${activeTab === value ? 'bg-[#e66c68] text-white' : 'bg-[#f7f7f8] dark:bg-slate-800 text-[#737b8d]'}`}>
            {label}
          </button>
        ))}
      </div>

      {activeTab !== 'collections' ? (
        <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="h-fit border rounded-2xl p-4 bg-white dark:bg-slate-900" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-[#17213f] dark:text-white">My Collections</h2>
              <button type="button" onClick={() => setActiveTab('collections')} className="text-xs text-[#5369ce]">View all →</button>
            </div>
            <div className="space-y-2">
              {collections.slice(0, 5).map((collection) => (
                <button key={collection.id} type="button" onClick={() => selectCollection(collection)} className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[#f7f7f8] dark:hover:bg-slate-800">
                  <div className="text-sm font-bold">{collection.name}</div>
                  <div className="text-[11px] text-[#737b8d]">{collection.itemCount} items</div>
                </button>
              ))}
              {!collections.length && <p className="text-xs text-[#737b8d]">No collections yet.</p>}
            </div>
            <button type="button" onClick={createCollection} className="w-full mt-4 border border-[#5369ce]/40 text-[#5369ce] rounded-xl py-2.5 text-xs font-bold">+ New Collection</button>
          </aside>
          <div className="min-w-0 space-y-4">
            <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <label className="relative">
            <Search className="w-4 h-4 absolute left-3 top-3 text-[#737b8d]" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search your library" className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#e9e9ed] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
          </label>
          <select value={sort} onChange={(event) => setSort(event.target.value)} className="px-3 py-2.5 rounded-xl border border-[#e9e9ed] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" aria-label="Sort saved items">
            <option value="recent">Recently saved</option>
            <option value="oldest">Oldest saved</option>
          </select>
          <select value={status} onChange={(event) => setStatus(event.target.value)} className="px-3 py-2.5 rounded-xl border border-[#e9e9ed] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" aria-label="Filter reading status">
            <option value="all">All statuses</option>
            <option value="Unread">Unread</option>
            <option value="Reading">Reading</option>
            <option value="Completed">Completed</option>
          </select>
            </div>
            <div>
              {/* Library item states and cards */}
            </div>
          </div>
        </div>
      ) : null}

      {activeTab === 'collections' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[#17213f] dark:text-white">{activeCollection ? activeCollection.name : 'Collections'}</h2>
            <button type="button" onClick={createCollection} className="flex items-center gap-1 text-xs font-bold text-[#e66c68]"><FolderPlus className="w-4 h-4" /> New collection</button>
          </div>
          {!activeCollection && (
            collections.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {collections.map((collection) => (
                  <button key={collection.id} type="button" onClick={() => selectCollection(collection)} className="text-left border rounded-2xl p-4 bg-white dark:bg-slate-900">
                    <div className="font-bold">{collection.name}</div>
                    <div className="text-xs text-[#737b8d]">{collection.itemCount} items</div>
                  </button>
                ))}
              </div>
            ) : <p className="text-sm text-[#737b8d]">No collections yet.</p>
          )}
          {activeCollection && (
            <div className="flex gap-2">
              <button type="button" onClick={() => setActiveCollection(null)} className="text-xs underline">All collections</button>
              <button type="button" onClick={() => renameCollection(activeCollection)} className="text-xs underline">Rename</button>
              <button type="button" onClick={() => deleteCollection(activeCollection)} className="text-xs underline text-red-600">Delete</button>
            </div>
          )}
        </section>
      )}

      {loading ? (
        <div className="text-sm text-[#737b8d]">Loading your library…</div>
      ) : error ? (
        <div className="border rounded-2xl p-5 text-sm text-red-700"><p>{error}</p><button type="button" onClick={loadLibrary} className="underline mt-2">Retry</button></div>
      ) : (activeTab === 'collections' && activeCollection ? visibleItems : activeTab === 'collections' ? [] : visibleItems).length === 0 ? (
        <div className="py-14 text-center border border-dashed rounded-2xl">
          <Bookmark className="w-8 h-8 mx-auto text-[#737b8d] opacity-50" />
          <p className="font-semibold mt-2">{activeCollection ? 'This collection is empty.' : 'No saved items found.'}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleItems.map((item) => (
            <article key={item.id} className="border rounded-2xl p-4 bg-white dark:bg-slate-900" style={{ borderColor: 'var(--border)' }}>
              <div className="flex gap-3">
                <button type="button" onClick={() => openItem(item)} className="text-left flex-1 min-w-0">
                  <div className="flex gap-2 items-center">
                    <span className="text-[10px] font-bold uppercase text-[#c65d59]">{item.itemType}</span>
                    {item.unavailable && <span className="text-[10px] text-amber-700">Unavailable</span>}
                  </div>
                  <h3 className="font-bold text-[#17213f] dark:text-white truncate">{toText(item.title)}</h3>
                  <p className="text-xs text-[#737b8d] line-clamp-2">{toText(item.description)}</p>
                  <p className="text-xs text-[#737b8d] mt-1">By {toText(item.author) || 'Unknown author'} · Saved {new Date(item.savedAt).toLocaleDateString()}</p>
                </button>
                <div className="flex flex-col items-end gap-2">
                  <ExternalLink onClick={() => openItem(item)} className="w-4 h-4 text-[#e66c68] cursor-pointer" />
                  <button type="button" onClick={() => removeSaved(item)} className="text-xs underline">Unsave</button>
                </div>
              </div>
              <div className="grid sm:grid-cols-[auto_1fr] gap-2 mt-3">
                <select value={item.readingStatus} onChange={(event) => updatePersonal(item.id, { readingStatus: event.target.value })} className="px-2 py-1.5 rounded-lg border text-xs" aria-label={`Reading status for ${toText(item.title)}`}>
                  <option>Unread</option><option>Reading</option><option>Completed</option>
                </select>
                <button type="button" onClick={() => { setNoteEditor(item.id); setNoteDraft(toText(item.personalNote) || ''); }} className="text-xs text-left px-2 py-1.5 rounded-lg border truncate">{toText(item.personalNote) || 'Add private note'}</button>
              </div>
              {activeTab !== 'collections' && <button type="button" onClick={() => addToCollection(item)} className="text-xs underline mt-2">Add to collection</button>}
              {activeTab === 'collections' && activeCollection && (
                <button type="button" onClick={() => removeFromCollection(item)} className="text-xs underline mt-2">Remove from this collection</button>
              )}
              {noteEditor === item.id && (
                <div className="mt-3 space-y-2">
                  <textarea value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} maxLength={5000} className="w-full min-h-24 rounded-lg border p-2 text-sm" aria-label="Private note" />
                  <div className="flex gap-2">
                    <button type="button" onClick={async () => { await updatePersonal(item.id, { personalNote: noteDraft }); setNoteEditor(null); }} className="text-xs font-bold">Save note</button>
                    <button type="button" onClick={() => { setNoteDraft(''); setNoteEditor(null); updatePersonal(item.id, { personalNote: '' }); }} className="text-xs">Delete note</button>
                    <button type="button" onClick={() => setNoteEditor(null)} className="text-xs">Cancel</button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {activeDiscussion && <DiscussionDetailModal discussion={activeDiscussion} onClose={() => setActiveDiscussion(null)} />}
      {activePost && (
        <div className="fixed inset-0 z-50 bg-black/50 p-4 overflow-y-auto" onClick={(event) => event.target === event.currentTarget && setActivePost(null)}>
          <div className="max-w-[596px] mx-auto"><PostCard post={activePost} initialCommentsOpen={true} onPostUpdated={setActivePost} /></div>
        </div>
      )}
    </div>
  );
}
