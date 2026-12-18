import { useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import {
  Bookmark,
  BookOpen,
  ChevronRight,
  FolderPlus,
  Library,
  Lightbulb,
  MoreVertical,
  Search,
  GraduationCap,
  BriefcaseBusiness,
  ArrowLeft,
} from 'lucide-react';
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

const collectionIcons = [BookOpen, Lightbulb, GraduationCap, BriefcaseBusiness];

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
  const [itemMenuId, setItemMenuId] = useState(null);
  const [collectionPickerItem, setCollectionPickerItem] = useState(null);
  const [createCollectionOpen, setCreateCollectionOpen] = useState(false);
  const [collectionName, setCollectionName] = useState('');
  const [collectionDescription, setCollectionDescription] = useState('');
  const [renameCollectionOpen, setRenameCollectionOpen] = useState(null);
  const [renameName, setRenameName] = useState('');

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
      const result = await apiPost(`/library/items/${item.itemType}/${item.itemId}/save`, {});
      if (result?.saved !== false) return;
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
    if (!collectionName.trim()) return;
    try {
      await apiPost('/library/collections', { name: collectionName.trim(), description: collectionDescription.trim() });
      setCreateCollectionOpen(false);
      setCollectionName('');
      setCollectionDescription('');
      await loadLibrary();
      showToast('Collection created');
    } catch (err) {
      showToast(err.message || 'Unable to create collection');
    }
  };

  const renameCollection = async (collection) => {
    if (!renameName.trim() || renameName.trim() === collection.name) {
      setRenameCollectionOpen(null);
      return;
    }
    try {
      await apiPatch(`/library/collections/${collection.id}`, { name: renameName.trim() });
      setRenameCollectionOpen(null);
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
      setCreateCollectionOpen(true);
      return;
    }
    setCollectionPickerItem(item);
  };

  const chooseCollection = async (collection) => {
    if (!collectionPickerItem) return;
    try {
      await apiRequest(`/library/collections/${collection.id}/items/${collectionPickerItem.id}`, { method: 'PUT' });
      setCollectionPickerItem(null);
      setItemMenuId(null);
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

  const collectionsView = activeTab === 'collections' && !activeCollection;

  return (
    <div className="w-full max-w-[1180px] mx-auto min-w-0 pb-12">
      <button type="button" onClick={() => navigate('/app')} className="mt-1 mb-8 text-xs font-semibold text-[#5369ce] flex items-center gap-2">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to home
      </button>

      <header className="flex items-start justify-between gap-4 mb-8">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#eef1ff] text-[#5369ce] flex items-center justify-center">
            <Bookmark className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[#17213f] dark:text-white">My Library</h1>
            <p className="text-sm text-[#737b8d] dark:text-slate-400 mt-1">Your saved content, collections and reading list.</p>
          </div>
        </div>
        <button type="button" onClick={() => setCreateCollectionOpen(true)} className="hidden sm:flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#5369ce] hover:bg-[#465dc1] text-white text-xs font-bold shadow-sm">
          <span className="text-lg leading-none">+</span> Create Collection
        </button>
      </header>

      <nav className="flex gap-8 border-b border-[#e9e9ed] dark:border-slate-800 overflow-x-auto mb-5" aria-label="Library sections">
        {tabs.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => { setActiveTab(value); if (value !== 'collections') setActiveCollection(null); }}
            className={`pb-3 px-1 text-xs font-bold whitespace-nowrap border-b-2 -mb-px ${
              activeTab === value ? 'border-[#5369ce] text-[#5369ce]' : 'border-transparent text-[#737b8d] dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {collectionsView ? (
        <section className="space-y-4">
          {collections.length ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {collections.map((collection, index) => {
                const Icon = collectionIcons[index % collectionIcons.length];
                return (
                  <button key={collection.id} type="button" onClick={() => selectCollection(collection)} className="border border-[#e7e8ed] dark:border-slate-800 rounded-2xl p-5 bg-white dark:bg-slate-900 text-left hover:border-[#5369ce]/50">
                    <Icon className="w-7 h-7 text-[#5369ce] mb-3" />
                    <div className="font-bold text-[#17213f] dark:text-white">{collection.name}</div>
                    <div className="text-xs text-[#737b8d] mt-1">{collection.itemCount} items</div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="py-14 text-center border border-dashed rounded-2xl text-sm text-[#737b8d]">No collections yet.</div>
          )}
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="h-fit border border-[#e7e8ed] dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-900">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-[#17213f] dark:text-white">{activeCollection ? activeCollection.name : 'My Collections'}</h2>
              {!activeCollection && <button type="button" onClick={() => setActiveTab('collections')} className="text-xs font-semibold text-[#5369ce] flex items-center">View all <ChevronRight className="w-3.5 h-3.5" /></button>}
            </div>
            {!activeCollection ? (
              <div className="space-y-1">
                {collections.map((collection, index) => {
                  const Icon = collectionIcons[index % collectionIcons.length];
                  return (
                    <button key={collection.id} type="button" onClick={() => selectCollection(collection)} className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-[#f7f8fc] dark:hover:bg-slate-800 text-left">
                      <Icon className="w-5 h-5 text-[#5369ce] shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-xs font-bold text-[#17213f] dark:text-white truncate">{collection.name}</span>
                        <span className="block text-[11px] text-[#737b8d]">{collection.itemCount} items</span>
                      </span>
                      <MoreVertical className="w-4 h-4 ml-auto text-[#737b8d]" />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                <button type="button" onClick={() => setActiveCollection(null)} className="text-xs underline">All collections</button>
                <div className="flex gap-3 text-xs">
                  <button type="button" onClick={() => { setRenameName(activeCollection.name); setRenameCollectionOpen(activeCollection); }} className="underline">Rename</button>
                  <button type="button" onClick={() => deleteCollection(activeCollection)} className="underline text-red-600">Delete</button>
                </div>
              </div>
            )}
            <button type="button" onClick={() => setCreateCollectionOpen(true)} className="w-full mt-4 border border-[#dfe1e8] dark:border-slate-700 rounded-lg py-2.5 text-xs font-semibold text-[#5369ce] flex items-center justify-center gap-1.5">
              <FolderPlus className="w-4 h-4" /> New Collection
            </button>
          </aside>

          <section className="min-w-0">
            <div className="grid gap-2 mb-4 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
              <label className="relative min-w-0">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#737b8d]" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search in your library..." className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#e0e2e8] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
              </label>
              <select value={status} onChange={(event) => setStatus(event.target.value)} className="h-10 px-3 rounded-lg border border-[#e0e2e8] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs" aria-label="Filter reading status">
                <option value="all">Filter</option>
                <option value="Unread">Unread</option>
                <option value="Reading">Reading</option>
                <option value="Completed">Completed</option>
              </select>
              <select value={sort} onChange={(event) => setSort(event.target.value)} className="h-10 px-3 rounded-lg border border-[#e0e2e8] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs" aria-label="Sort saved items">
                <option value="recent">Sort by: Recently Saved</option>
                <option value="oldest">Sort by: Oldest Saved</option>
              </select>
            </div>

            {loading ? (
              <div className="space-y-3">{[0, 1, 2].map((n) => <div key={n} className="h-32 rounded-xl border border-[#eceef3] lantern-skeleton" />)}</div>
            ) : error ? (
              <div className="border rounded-xl p-5 text-sm text-red-700"><p>{error}</p><button type="button" onClick={loadLibrary} className="underline mt-2">Retry</button></div>
            ) : visibleItems.length === 0 ? (
              <div className="py-14 text-center border border-dashed rounded-xl">
                <Bookmark className="w-8 h-8 mx-auto text-[#737b8d] opacity-50" />
                <p className="font-semibold mt-2">{activeCollection ? 'This collection is empty.' : 'No saved items found.'}</p>
              </div>
            ) : (
              <div className="space-y-3">
                {visibleItems.map((item) => {
                  const image = item.content?.imageUrl || item.content?.coverImage;
                  return (
                    <article key={item.id} className="border border-[#e7e8ed] dark:border-slate-800 rounded-xl p-3 sm:p-4 bg-white dark:bg-slate-900 flex gap-3 sm:gap-4">
                      {image ? (
                        <img src={image} alt="" className="w-24 h-24 sm:w-28 sm:h-28 object-cover rounded-lg shrink-0" />
                      ) : (
                        <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-lg shrink-0 bg-gradient-to-br from-[#eef1ff] to-[#d9dcff] flex items-center justify-center">
                          <Library className="w-8 h-8 text-[#5369ce]" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className={`inline-block text-[9px] font-bold uppercase px-2 py-0.5 rounded ${item.itemType === 'knowledge' ? 'bg-emerald-50 text-emerald-700' : item.itemType === 'discussion' ? 'bg-sky-50 text-sky-700' : 'bg-rose-50 text-rose-700'}`}>{item.itemType}</span>
                            <h3 className="mt-1 text-sm sm:text-base font-bold text-[#17213f] dark:text-white leading-tight">{toText(item.title)}</h3>
                            <p className="text-[11px] text-[#737b8d] mt-1">By {toText(item.author) || 'Unknown author'} · Saved {new Date(item.savedAt).toLocaleDateString()}</p>
                          </div>
                          <div className="relative flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => removeSaved(item)}
                              aria-label="Remove from library"
                              title="Remove from library"
                              className="p-1 rounded-md text-[#5369ce] hover:bg-[#eef1ff]"
                            >
                              <Bookmark className="w-4 h-4 fill-current" />
                            </button>
                            <button type="button" onClick={() => setItemMenuId((current) => current === item.id ? null : item.id)} aria-label="Saved item options" title="Saved item options">
                              <MoreVertical className="w-4 h-4 text-[#737b8d]" />
                            </button>
                            {itemMenuId === item.id && (
                              <div className="absolute right-0 top-7 z-20 w-44 rounded-xl border border-[#e2e4ea] bg-white dark:bg-slate-900 shadow-xl py-1 text-left">
                                <button type="button" onClick={() => { setItemMenuId(null); openItem(item); }} className="block w-full px-3 py-2 text-xs hover:bg-[#f5f6fa] dark:hover:bg-slate-800">Open original</button>
                                <button type="button" onClick={() => { setCollectionPickerItem(item); setItemMenuId(null); }} className="block w-full px-3 py-2 text-xs hover:bg-[#f5f6fa] dark:hover:bg-slate-800">Add to collection</button>
                                <button type="button" onClick={() => { setNoteEditor(item.id); setNoteDraft(toText(item.personalNote) || ''); setItemMenuId(null); }} className="block w-full px-3 py-2 text-xs hover:bg-[#f5f6fa] dark:hover:bg-slate-800">Edit private note</button>
                                {activeTab === 'collections' && activeCollection && (
                                  <button type="button" onClick={() => { removeFromCollection(item); setItemMenuId(null); }} className="block w-full px-3 py-2 text-xs hover:bg-[#f5f6fa] dark:hover:bg-slate-800">Remove from collection</button>
                                )}
                                <button type="button" onClick={() => { removeSaved(item); setItemMenuId(null); }} className="block w-full px-3 py-2 text-xs text-red-600 hover:bg-red-50">Remove from library</button>
                              </div>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-[#737b8d] line-clamp-2 mt-2">{toText(item.description)}</p>
                        <div className="flex items-end justify-between gap-2 mt-3">
                          <div className="flex items-center gap-2">
                            <select value={item.readingStatus} onChange={(event) => updatePersonal(item.id, { readingStatus: event.target.value })} className="h-8 px-2 rounded-lg border border-[#e0e2e8] text-[11px]" aria-label={`Reading status for ${toText(item.title)}`}>
                              <option>Unread</option><option>Reading</option><option>Completed</option>
                            </select>
                            <button type="button" onClick={() => { setNoteEditor(item.id); setNoteDraft(toText(item.personalNote) || ''); }} className="h-8 px-2 rounded-lg border border-[#e0e2e8] text-[11px] max-w-32 truncate">{toText(item.personalNote) || 'Add note'}</button>
                          </div>
                          <button type="button" onClick={() => openItem(item)} className="shrink-0 px-4 py-2 border border-[#5369ce] text-[#5369ce] rounded-lg text-xs font-bold">Open</button>
                        </div>
                        {activeTab !== 'collections' && <button type="button" onClick={() => addToCollection(item)} className="text-[11px] underline mt-2">Add to collection</button>}
                        {activeTab === 'collections' && activeCollection && <button type="button" onClick={() => removeFromCollection(item)} className="text-[11px] underline mt-2">Remove from collection</button>}
                        {noteEditor === item.id && (
                          <div className="mt-3 space-y-2">
                            <textarea value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} maxLength={5000} className="w-full min-h-20 rounded-lg border p-2 text-sm" aria-label="Private note" />
                            <div className="flex gap-3 text-xs">
                              <button type="button" onClick={async () => { await updatePersonal(item.id, { personalNote: noteDraft }); setNoteEditor(null); }} className="font-bold">Save note</button>
                              <button type="button" onClick={() => { setNoteDraft(''); setNoteEditor(null); updatePersonal(item.id, { personalNote: '' }); }}>Delete note</button>
                              <button type="button" onClick={() => setNoteEditor(null)}>Cancel</button>
                            </div>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {collectionPickerItem && (
        <div className="fixed inset-0 z-[60] bg-[#17213f]/35 flex items-center justify-center p-4" onClick={(event) => event.target === event.currentTarget && setCollectionPickerItem(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="collection-picker-title" className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-[#e2e4ea] dark:border-slate-700 shadow-2xl p-5">
            <h2 id="collection-picker-title" className="text-lg font-bold text-[#17213f] dark:text-white">Add to collection</h2>
            <p className="text-xs text-[#737b8d] mt-1 line-clamp-2">{toText(collectionPickerItem.title)}</p>
            <div className="mt-4 space-y-2 max-h-72 overflow-y-auto">
              {collections.map((collection) => (
                <button key={collection.id} type="button" onClick={() => chooseCollection(collection)} className="w-full text-left rounded-xl border border-[#e4e5ea] dark:border-slate-700 px-3 py-3 hover:border-[#5369ce]">
                  <span className="block text-sm font-semibold">{collection.name}</span>
                  <span className="block text-[11px] text-[#737b8d]">{collection.itemCount} items</span>
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button type="button" onClick={() => setCollectionPickerItem(null)} className="px-4 py-2 rounded-lg border text-xs font-bold">Cancel</button>
              <button type="button" onClick={() => { setCollectionPickerItem(null); setCreateCollectionOpen(true); }} className="px-4 py-2 rounded-lg bg-[#5369ce] text-white text-xs font-bold">New collection</button>
            </div>
          </div>
        </div>
      )}

      {createCollectionOpen && (
        <div className="fixed inset-0 z-[60] bg-[#17213f]/35 flex items-center justify-center p-4" onClick={(event) => event.target === event.currentTarget && setCreateCollectionOpen(false)}>
          <form role="dialog" aria-modal="true" aria-labelledby="create-collection-title" onSubmit={(event) => { event.preventDefault(); createCollection(); }} className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-[#e2e4ea] dark:border-slate-700 shadow-2xl p-5">
            <h2 id="create-collection-title" className="text-lg font-bold text-[#17213f] dark:text-white">Create collection</h2>
            <label className="block text-xs font-semibold mt-4">Name<input autoFocus value={collectionName} onChange={(event) => setCollectionName(event.target.value)} required className="mt-1 w-full rounded-lg border border-[#dfe1e8] px-3 py-2 font-normal" /></label>
            <label className="block text-xs font-semibold mt-3">Description<textarea value={collectionDescription} onChange={(event) => setCollectionDescription(event.target.value)} className="mt-1 w-full min-h-20 rounded-lg border border-[#dfe1e8] px-3 py-2 font-normal" /></label>
            <div className="flex justify-end gap-2 mt-5">
              <button type="button" onClick={() => setCreateCollectionOpen(false)} className="px-4 py-2 rounded-lg border text-xs font-bold">Cancel</button>
              <button type="submit" disabled={!collectionName.trim()} className="px-4 py-2 rounded-lg bg-[#5369ce] text-white text-xs font-bold disabled:opacity-50">Create</button>
            </div>
          </form>
        </div>
      )}

      {renameCollectionOpen && (
        <div className="fixed inset-0 z-[60] bg-[#17213f]/35 flex items-center justify-center p-4" onClick={(event) => event.target === event.currentTarget && setRenameCollectionOpen(null)}>
          <form role="dialog" aria-modal="true" onSubmit={(event) => { event.preventDefault(); renameCollection(renameCollectionOpen); }} className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-[#e2e4ea] dark:border-slate-700 shadow-2xl p-5">
            <h2 className="text-lg font-bold text-[#17213f] dark:text-white">Rename collection</h2>
            <input autoFocus value={renameName} onChange={(event) => setRenameName(event.target.value)} required className="mt-4 w-full rounded-lg border border-[#dfe1e8] px-3 py-2" />
            <div className="flex justify-end gap-2 mt-5">
              <button type="button" onClick={() => setRenameCollectionOpen(null)} className="px-4 py-2 rounded-lg border text-xs font-bold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#5369ce] text-white text-xs font-bold">Save</button>
            </div>
          </form>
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
