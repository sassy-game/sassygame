# SASSYGAME: rules for every change

These rules apply to every new feature and every change, by anyone (including AI coding sessions).

## Design

- Every new screen, component or feature follows the project's design system: the tokens and components already in `app/src` (see `docs/design/README.md`). Reuse what exists before adding anything new; no new colours, fonts, spacing values or one-off styles outside the tokens.
- The admin (`/admin`) follows its own layout from the design notes in `docs/design/` (`admin.md` once it exists). New admin pages use the same building blocks as the existing ones (`app/src/components/admin`).
- Phone first: every screen must work at 375 px wide, with touch targets of at least 44 px.
- The admin is used by someone who is not a computer person: every list page has a one-sentence `lead` (what it is for, what to tap); visible hints say what to tap or drag, never a keyboard shortcut (those go in the folded "Kiirklahvid" or the search help); no technical word (CSV, slug, version, markdown) without plain words around it.

## Autosave

- In the admin, every form that edits something that already exists saves itself: `<AdminForm autosave …>` (`app/src/components/admin/autosave-form.tsx`). No "Save" button for plain edits.
- A field whose every save would have side effects (a slug changes an address, a discount code) uses `saveOnBlur`, so it saves when the focus leaves it.
- Components that change a form without an input event (an upload, adding or moving a row) call `markFormChanged(element)` from `app/src/components/admin/form-change.ts`.
- Use an explicit button only where saving cannot be undone or has a real effect beyond the record: creating something new, deleting, refunds, giving or taking packs, a legal page's "material change" (`ExplicitSaveButton`).
- The server action takes the form data as `adminAction(where, work, fd)`, so an autosave skips the full page re-render.

## The repository is public until launch

- Never commit `/materials/`, secrets, real card texts, private links (design canvas, documents) or personal e-mail addresses.
- Any new external service, account or key: record it in the private accounts register (`materials/ACCOUNTS_register.md`) the same day, with whose name it is in.

## Checks before a commit

Run in `app/`: `npx tsc --noEmit`, `npx eslint src tests`, `npx vitest run`.
