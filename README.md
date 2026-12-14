# AI Notes

AI-native notes — capture, organize, and rewrite your notes in natural language. A forkable Next.js template built on [eve](https://eve.dev), Vercel's agent framework.

## Try it in the workspace

Press ⌘K or Ctrl K to open Ask AI. Highlight a passage and choose **Ask about selection** to **Shorten**, **Expand**, or **Explain** it. Passage edits check the original text before replacing it. With no selection, the same controls work on the active note. Ask to open another note in Markdown preview by name.

Ask “Show planning notes that mention Tuesday,” “Open the second result in preview,” or “Highlight the first action item.” The library and editor use the same filters, selection, and view state as the assistant. Note deletions use the same confirmation dialog regardless of who starts them.

Each request includes the active note, a short snippet and metadata for each other note, and the current selection. Check **Include full library for this request** to send all note bodies for cross-note work. The checkbox resets when the request is accepted. Previously shared content can remain in the conversation. If you change a note while the assistant works, the app skips conflicting edits.

## Features

- **Two-pane notes app** — searchable, taggable notes list + markdown editor with live preview (tiny hand-rolled safe renderer, no markdown deps)
- **Optional conversation history** — chat with your notes: summarize, tag, rewrite, reorganize, and query them in natural language
- **Tool-driven mutations** — the agent creates/updates/deletes notes through typed eve tools; results stream into the UI live (active note updates as you watch)
- **Local-first** — notes persist to localStorage (zod-validated), seeded with real content so the AI has something to work with
- **Bring your own key** — visitors add their own [Vercel AI Gateway key](https://vercel.com/docs/ai-gateway) (stored in the browser) and the agent runs on it per session

## Setup

```bash
pnpm install
echo "AI_GATEWAY_API_KEY=vck_..." > .env.local
pnpm dev
```

`pnpm dev` boots both runtimes: the Next.js dev server and eve's agent dev server (proxied same-origin by `withEve`). In development the agent uses `AI_GATEWAY_API_KEY`; in production, keyless visitors are prompted for their own gateway key, which rides each request as a bearer token and backs a per-session model.

## Architecture

```
agent/
├── agent.ts             # defineAgent: gateway model + BYO-key dynamic model resolver
├── instructions.md      # system prompt (incl. the per-turn context contract)
├── channels/eve.ts      # HTTP auth: user bearer key → Vercel OIDC → localhost dev
└── tools/
    ├── create_note.ts   # defineTool — filename = tool name the model sees
    ├── update_note.ts
    ├── delete_note.ts
    └── *.ts             # disableTool() sentinels for the built-in harness tools
next.config.ts           # withEve(nextConfig) — mounts eve behind the Next.js origin
src/lib/assistant-schemas.ts  # zod contract shared by agent tools + chat panel
src/lib/note-turn.ts      # applies validated actions against the original note revisions
src/lib/notes-context.ts # per-turn app state (notes index + active note)
src/components/chat/     # chat panel (useEveAgent bridge), api key dialog
src/components/notes/    # app shell, list, editor, markdown preview
src/lib/notes-store.ts   # zustand + localStorage persist
```

Each turn includes the current workspace in `clientContext`. Eve 1.x sends `call.requested` and `call.settled` separately. The adapter in `src/lib/tool-stream.ts` matches them by call ID. The client validates completed outputs with Zod before updating app state. The new workspace commands (`open_note`, `replace_passage`, `select_passage`, `filter_notes`, `set_theme`) share schemas in `src/lib/workspace-action.ts`.

## Notes

- UI: shadcn/ui **base-vega** style (Base UI primitives). Add components with `pnpm dlx shadcn@latest add <name>`.
- Replace `public/og.jpg` and `public/favicon/` with your own brand assets before shipping a fork.
- Never run `eve build` while `pnpm dev` is running — it corrupts eve's dev cache (fix: delete `.eve/` + `.workflow-data/` and restart).
