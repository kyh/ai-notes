"use client";

import Image from "next/image";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import * as React from "react";
import { useTheme } from "next-themes";
import type { EveMessage, EveMessagePart } from "eve/react";
import { useEveAgent } from "eve/react";
import { ArrowUpIcon, CheckIcon, KeyIcon, Loader2Icon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { MarkdownPreview } from "@/components/notes/markdown-preview";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { isAtBottom } from "@/lib/autoscroll";
import { createNoteTurn } from "@/lib/note-turn";
import { buildNotesContext } from "@/lib/notes-context";
import { useNotesStore } from "@/lib/notes-store";
import { createToolStream } from "@/lib/tool-stream";
import { ApiKeyDialog, GATEWAY_API_KEY_STORAGE_KEY } from "./api-key-dialog";

/**
 * BYO-key transport: the stored gateway key rides as a bearer header on
 * every eve request (the channel verifier hands it to the dynamic model
 * resolver). Read from localStorage on every request — eve captures this
 * resolver once at store creation, so React state would go stale.
 */
const resolveAuthHeaders = (): Readonly<Record<string, string>> => {
  if (typeof window === "undefined") {
    return {};
  }
  const key = window.localStorage.getItem(GATEWAY_API_KEY_STORAGE_KEY);
  return key !== null && key.length > 0 ? { authorization: `Bearer ${key}` } : {};
};

/**
 * Auth-shaped failures: a 401 from the channel (keyless in prod), a
 * rejected gateway key at the model call, or a missing server key in dev.
 * All of them route back to the key dialog.
 */
const isAuthError = (error: Error): boolean =>
  /unauthorized|forbidden|authentication|api.?key|credential|401|403/iu.test(error.message);

// -----------------------------------------------------------------------------
// Message rendering — eve's default reducer projects `agent.messages` in the
// AI SDK UIMessage convention: text parts plus `tool` parts.
// -----------------------------------------------------------------------------

type DynamicToolPart = Extract<EveMessagePart, { type: "tool" }>;

const TOOL_LABELS = {
  create_note: { active: "Creating note", done: "Created note" },
  delete_note: { active: "Requesting deletion", done: "Deletion requested" },
  open_note: { active: "Opening note", done: "Open note" },
  select_passage: { active: "Finding passage", done: "Select passage" },
  replace_passage: { active: "Rewriting passage", done: "Rewrite passage" },
  filter_notes: { active: "Filtering notes", done: "Filter notes" },
  set_theme: { active: "Changing theme", done: "Change theme" },
  update_note: { active: "Updating note", done: "Updated note" },
} satisfies Record<string, { active: string; done: string }>;

const isLabeledTool = (toolName: string): toolName is keyof typeof TOOL_LABELS =>
  toolName in TOOL_LABELS;

/** Loose view of tool inputs, for the chip detail line only. */
const toolInputPreviewSchema = z.object({
  id: z.string().optional(),
  title: z.string().optional(),
});

type ToolOutcome = "active" | "done" | "failed";

const toolOutcome = (state: DynamicToolPart["state"]): ToolOutcome => {
  if (state === "completed") {
    return "done";
  }
  if (state === "failed" || state === "rejected" || state === "cancelled") {
    return "failed";
  }
  return "active";
};

const TOOL_ICONS: Record<ToolOutcome, React.ReactNode> = {
  active: <Loader2Icon className="size-3 shrink-0 animate-spin" />,
  done: <CheckIcon className="size-3 shrink-0" />,
  failed: <XIcon className="size-3 shrink-0" />,
};

const ToolChip = ({ part }: { part: DynamicToolPart }) => {
  const notes = useNotesStore((state) => state.notes);

  if (!isLabeledTool(part.name)) {
    return null;
  }
  const labels = TOOL_LABELS[part.name];

  const outcome = toolOutcome(part.state);
  const label = { active: labels.active, done: labels.done, failed: "Tool call failed" }[outcome];

  let detail = "";
  if (part.state === "running" || part.state === "completed") {
    const input = toolInputPreviewSchema.safeParse(part.input);
    if (input.success) {
      detail =
        part.name === "create_note"
          ? (input.data.title ?? "")
          : (notes.find((n) => n.id === input.data.id)?.title ?? "");
    }
  }

  return (
    <div className="flex w-fit max-w-full items-center gap-1.5 rounded-md border bg-muted/50 px-2 py-1 text-xs text-muted-foreground">
      {TOOL_ICONS[outcome]}
      <span className="truncate">
        {label}
        {detail ? ` — ${detail}` : ""}
      </span>
    </div>
  );
};

const ChatMessage = ({ message }: { message: EveMessage }) => {
  if (message.role === "user") {
    const text = message.parts.map((part) => (part.type === "text" ? part.text : "")).join("");
    return (
      <div className="max-w-[85%] self-end rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">
        {text}
      </div>
    );
  }

  return (
    <div className="flex max-w-full flex-col gap-2 self-start">
      {message.parts.map((part, index) => {
        const key = `${message.id}-${index}`;
        if (part.type === "text" && part.text.length > 0) {
          return <MarkdownPreview key={key} content={part.text} />;
        }
        if (part.type === "tool") {
          return <ToolChip key={key} part={part} />;
        }
        return null;
      })}
    </div>
  );
};

interface ChatPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const ChatPanel = ({ open, onOpenChange }: ChatPanelProps) => {
  const [includeLibrary, setIncludeLibrary] = React.useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const currentTurn = React.useRef<ReturnType<typeof createNoteTurn> | null>(null);
  const selection = useNotesStore((state) => state.selection);
  const active = useNotesStore((state) => state.activeNoteId);
  const selected = selection?.id === active ? selection.text : "";
  const [input, setInput] = React.useState("");
  const [showApiKeyDialog, setShowApiKeyDialog] = React.useState(false);
  const [apiKey, , removeApiKey] = useLocalStorage(GATEWAY_API_KEY_STORAGE_KEY, "");
  const viewportRef = React.useRef<HTMLDivElement>(null);
  const transcriptRef = React.useRef<HTMLDivElement>(null);
  const pinnedToBottomRef = React.useRef(true);

  const stream = React.useMemo(() => createToolStream(), []);
  const agent = useEveAgent({
    headers: resolveAuthHeaders,
    onError: (error) => {
      currentTurn.current = null;
      if (isAuthError(error)) {
        removeApiKey();
        toast.error("Invalid API key. Please enter a valid Vercel AI Gateway API key.");
        setShowApiKeyDialog(true);
      } else {
        toast.error(error.message || "Something went wrong");
      }
    },
    onEvent: (event) =>
      stream(event, (action) => {
        const notice = currentTurn.current?.(action);
        if (notice) {
          toast[notice.tone](notice.message);
        }
      }),
    onFinish: () => {
      currentTurn.current = null;
    },
  });
  const { status, error } = agent;

  const isLoading = status !== "idle";
  const showKeyNotice = error !== undefined && isAuthError(error);

  // Follow the transcript as it grows. Watching the rendered height catches
  // streamed tokens too, which appending-message deps would miss.
  React.useEffect(() => {
    const viewport = viewportRef.current;
    const transcript = transcriptRef.current;
    if (!open || !viewport || !transcript) {
      return;
    }

    // Only user scrolls decide whether to keep following; the jump below is
    // instant so the scroll it fires re-reads a bottomed-out viewport rather
    // than a smooth-scroll frame somewhere in between.
    const handleScroll = () => {
      pinnedToBottomRef.current = isAtBottom(viewport);
    };
    const observer = new ResizeObserver(() => {
      if (pinnedToBottomRef.current) {
        viewport.scrollTop = viewport.scrollHeight;
      }
    });

    viewport.addEventListener("scroll", handleScroll, { passive: true });
    observer.observe(transcript);
    return () => {
      viewport.removeEventListener("scroll", handleScroll);
      observer.disconnect();
    };
  }, [open]);

  const needsKey = !apiKey && process.env.NODE_ENV !== "development";

  const send = async (text: string): Promise<boolean> => {
    const trimmed = text.trim();
    if (!trimmed || isLoading || currentTurn.current) {
      return false;
    }
    if (needsKey) {
      setShowApiKeyDialog(true);
      return false;
    }
    const clientContext = buildNotesContext(
      useNotesStore.getState(),
      includeLibrary,
      resolvedTheme ?? "system",
    );
    const apply = createNoteTurn(clientContext, setTheme);
    currentTurn.current = apply;
    try {
      await agent.send(trimmed, { clientContext });
      setIncludeLibrary(false);
      return true;
    } catch {
      if (currentTurn.current === apply) {
        currentTurn.current = null;
      }
      return false;
    }
  };
  const submitChat = async () => {
    if (await send(input)) {
      setInput("");
    }
  };

  const defaults: [string, string][] = active
    ? [
        ["Tighten", "Rewrite the active note more concisely, preserving facts and Markdown."],
        [
          "Make checklist",
          "Turn actionable items in the active note into Markdown checkboxes in place.",
        ],
        ["Auto-tag", "Add up to three relevant tags to the active note."],
      ]
    : [
        ["Organize", "Tag notes by topic."],
        [
          "New outline",
          "Create a project outline note with sections for goals, timeline and owners.",
        ],
      ];
  const field = React.useRef<HTMLTextAreaElement>(null);
  const commands = selected
    ? [
        ["Shorten", "Shorten just this passage in place."],
        ["Expand", "Expand this passage in place."],
        ["Explain", "Explain this passage without editing."],
      ]
    : defaults;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        initialFocus={field}
        className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl"
      >
        <DialogTitle className="flex items-center gap-2 border-b px-4 py-3 text-sm">
          <Image src="/logo-3d.webp" height={26} width={26} alt="" unoptimized /> Ask AI
        </DialogTitle>
        <DialogDescription className="sr-only">
          Enter a request or choose a command to work with your notes.
        </DialogDescription>
        {selected && (
          <div className="mx-3 mt-3 flex items-center gap-2 rounded-lg border-l-2 border-foreground bg-muted px-3 py-2 text-sm">
            <span className="line-clamp-2 flex-1 wrap-anywhere">{selected}</span>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="Remove selection"
              onClick={() => useNotesStore.setState({ selection: null })}
            >
              <XIcon />
            </Button>
          </div>
        )}
        <form
          className="p-2"
          onSubmit={(event) => {
            event.preventDefault();
            submitChat();
          }}
        >
          <div className="flex min-h-11 items-center gap-1 rounded-xl bg-muted/60 px-1.5 focus-within:ring-2 focus-within:ring-ring/50">
            <Textarea
              ref={field}
              aria-label="Message the assistant"
              placeholder={
                selected ? "What should change in this passage?" : "Ask about your notes…"
              }
              value={input}
              rows={1}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  submitChat();
                }
              }}
              disabled={isLoading}
              className="max-h-28 min-h-9 min-w-0 flex-1 resize-none border-0 px-1 shadow-none focus-visible:ring-0 dark:bg-transparent"
            />
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label="Set API key"
              onClick={() => setShowApiKeyDialog(true)}
            >
              <KeyIcon className="text-muted-foreground" />
            </Button>
            <Button
              type="submit"
              size="icon-sm"
              disabled={!input.trim() || isLoading}
              aria-label="Send prompt"
            >
              {isLoading ? <Loader2Icon className="size-4 animate-spin" /> : <ArrowUpIcon />}
            </Button>
          </div>
        </form>
        <div className="mx-4 mb-2 flex gap-2 text-xs text-muted-foreground">
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              className="accent-agent"
              checked={includeLibrary}
              disabled={isLoading}
              onChange={(event) => setIncludeLibrary(event.target.checked)}
            />
            Include full library for this request
          </label>
          {isLoading && (
            <Button size="xs" onClick={() => agent.cancel()}>
              Stop
            </Button>
          )}
        </div>

        {(!agent.messages.length || selected) && (
          <div className="flex flex-col gap-0.5 overflow-y-auto border-t p-2">
            {commands.map(([label, command]) => (
              <Button
                key={command}
                disabled={isLoading}
                variant="ghost"
                className="h-auto justify-start whitespace-normal py-2 text-left font-normal"
                onClick={() => send(command)}
              >
                {label}
              </Button>
            ))}
          </div>
        )}
        <div
          ref={viewportRef}
          hidden={!agent.messages.length && !showKeyNotice}
          className="max-h-[min(19rem,42dvh)] border-t overflow-y-auto overscroll-contain"
        >
          <div ref={transcriptRef} className="flex flex-col gap-3 p-4 wrap-anywhere">
            {agent.messages.map((message) => (
              <ChatMessage key={message.id} message={message} />
            ))}
            {status === "busy" && <p className="text-xs text-muted-foreground">Thinking…</p>}
            {showKeyNotice && (
              <p className="text-xs text-muted-foreground">
                The assistant needs a Vercel AI Gateway key.{" "}
                <button
                  type="button"
                  className="underline"
                  onClick={() => setShowApiKeyDialog(true)}
                >
                  Set API key
                </button>
              </p>
            )}
          </div>
        </div>
        <ApiKeyDialog open={showApiKeyDialog} onOpenChange={setShowApiKeyDialog} />
      </DialogContent>
    </Dialog>
  );
};
