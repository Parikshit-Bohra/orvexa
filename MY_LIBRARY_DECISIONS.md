# My Library decisions

## Saving

- A content item has one save per user and per content type; `(user_id, item_type, item_id)` is unique.
- Saving and unsaving remain one-click actions. Collection choice is available separately in My Library.
- Unsaving removes the saved item and its collection memberships. Personal notes and status are removed with the saved item.
- Save is available on supported feed cards and the library. Detail pages should use the same save endpoints.

## Collections

- A saved item may belong to multiple collections.
- There is no default collection; uncategorized items remain in the main library.
- Items are not moved automatically between collections; membership is independent.
- Deleting a collection removes memberships only. Saved items and source content remain.
- Collections use only a name and optional description.

## Source availability

- Library entries are references. Unavailable, removed, hidden, or inaccessible source content remains in the library with an unavailable label and cached reference data.
- Opening an unavailable item is blocked with an explanatory action state.
- Library display uses current accessible source data when available, then falls back to the saved snapshot fields.

## Retrieval

- Launch sorting includes recently saved and oldest saved.
- Search matches title, description, author, and category.
- Filters are applied immediately.
- Results are paginated in the API and use a bounded default page size.

## Notes and status

- Notes and status are available for every supported content type, consistently across Posts, Discussions, and Knowledge.
- Notes are plain text, edited inline, and private to the owner.
- New saves default to `Unread`.
- Status changes are explicit; opening an item does not change status.
- Notes and status belong to the saved-item record and remain intact across collection membership changes.
- If a source becomes unavailable, notes and status remain attached to the saved reference.
