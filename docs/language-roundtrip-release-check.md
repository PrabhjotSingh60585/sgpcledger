# English / Punjabi round-trip release check

- One shared language preference for web and Electron; apply the chosen language after React commits.
- Restore only translator-owned text/attributes before a language change; preserve fresh React content, user edits, underlying form values, identifiers and explicit opt-outs.
- Observe new slides and dialogs, updated labels, tooltips and placeholders without a full-document scan each frame.
- Desktop Gateway and KeyGuide display only the selected language. Budget report starts in the app language, changes in both directions, and retains a separately selected bilingual report option.
- Expand the dictionary for NextGen and common accounting/report labels. This remains a dictionary fallback, not complete professional localization. New screens should use explicit translation keys with both language strings and mark data values as non-translatable.

Release acceptance: test web and installed desktop for all portals, switch EN→PA→EN three times without reload, open lazy-loaded tabs and dialogs, change filters and data during Punjabi mode, verify persistence after reload, and check report language/exports independently. Verify that raw names, ledger data and IDs have not changed. Full per-screen translation inventory and native browser rendering are still required.
