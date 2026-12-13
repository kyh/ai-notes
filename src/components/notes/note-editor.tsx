"use client";

import * as React from "react";
import { formatDistanceToNow } from "date-fns";
import { FileTextIcon, SparklesIcon, Trash2Icon, XIcon } from "lucide-react";
import { toast } from "sonner";

import { MarkdownPreview } from "@/components/notes/markdown-preview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Kbd } from "@/components/ui/kbd";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useNotesStore } from "@/lib/notes-store";

const setTab = (mode: "edit" | "preview") => useNotesStore.setState({ mode, selection: null });

export const NoteEditor = ({ onAsk }: { onAsk: () => void }) => {
  const notes = useNotesStore((state) => state.notes);
  const activeNoteId = useNotesStore((state) => state.activeNoteId);
  const updateNote = useNotesStore((state) => state.updateNote);

  const createNote = useNotesStore((state) => state.createNote);

  const tab = useNotesStore((state) => state.mode);

  const selection = useNotesStore((state) => state.selection);
  const bodyRef = React.useRef<HTMLTextAreaElement>(null);
  React.useEffect(() => {
    if (!selection?.focus || selection.id !== activeNoteId || !bodyRef.current) {
      return;
    }
    bodyRef.current.focus();
    bodyRef.current.setSelectionRange(selection.start, selection.start + selection.text.length);
  }, [selection, activeNoteId]);
  const [tagInput, setTagInput] = React.useState("");

  const activeNote = notes.find((note) => note.id === activeNoteId);

  if (!activeNote) {
    return (
      <div className="flex min-w-0 flex-1 items-center justify-center">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FileTextIcon />
            </EmptyMedia>
            <EmptyTitle>No note selected</EmptyTitle>
            <EmptyDescription>Pick a note from the list, or start a fresh one.</EmptyDescription>
          </EmptyHeader>
          <Button size="sm" onClick={() => createNote()}>
            New note
          </Button>
        </Empty>
      </div>
    );
  }

  const addTag = () => {
    const tag = tagInput.trim().toLowerCase();
    setTagInput("");
    if (!tag || activeNote.tags.includes(tag)) {
      return;
    }
    updateNote(activeNote.id, { tags: [...activeNote.tags, tag] });
  };

  const removeTag = (tag: string) => {
    updateNote(activeNote.id, {
      tags: activeNote.tags.filter((t) => t !== tag),
    });
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-2 border-b px-6 pt-4 pb-3">
        <div className="flex items-center gap-2">
          <input
            value={activeNote.title}
            onChange={(e) => updateNote(activeNote.id, { title: e.target.value })}
            placeholder="Untitled"
            aria-label="Note title"
            className="min-w-0 flex-1 bg-transparent text-xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground"
          />
          <Tabs
            value={tab}
            onValueChange={(value) => setTab(value === "preview" ? "preview" : "edit")}
          >
            <TabsList>
              <TabsTrigger value="edit">Edit</TabsTrigger>
              <TabsTrigger value="preview">Preview</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() =>
              useNotesStore.setState((state) => ({
                reviewDeletes: [...state.reviewDeletes, activeNote],
              }))
            }
            aria-label="Delete note"
          >
            <Trash2Icon />
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">
            Updated{" "}
            {formatDistanceToNow(new Date(activeNote.updatedAt), {
              addSuffix: true,
            })}
          </span>
          <span className="text-xs text-muted-foreground">·</span>
          {activeNote.tags.map((tag) => (
            <Badge key={tag} variant="secondary" className="gap-1 pr-1">
              {tag}
              <button
                type="button"
                onClick={() => removeTag(tag)}
                aria-label={`Remove tag ${tag}`}
                className="rounded-sm opacity-60 transition-opacity hover:opacity-100"
              >
                <XIcon className="size-3" />
              </button>
            </Badge>
          ))}
          <input
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addTag();
              }
            }}
            onBlur={addTag}
            placeholder="+ tag"
            aria-label="Add tag"
            className="w-16 bg-transparent text-xs text-muted-foreground outline-none placeholder:text-muted-foreground/70"
          />
        </div>
      </div>

      {tab === "edit" ? (
        <Textarea
          ref={bodyRef}
          onKeyDown={(event) => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
              event.preventDefault();
              onAsk();
            }
          }}
          onSelect={(event) => {
            const field = event.currentTarget;
            const text = field.value.slice(field.selectionStart, field.selectionEnd);
            useNotesStore.setState({
              selection: text ? { id: activeNote.id, text, start: field.selectionStart } : null,
            });
          }}
          value={activeNote.content}
          onChange={(e) => updateNote(activeNote.id, { content: e.target.value })}
          placeholder="Write in markdown…"
          aria-label="Note content"
          className="min-h-0 flex-1 resize-none mx-auto max-w-4xl selection:bg-amber-200/60 dark:selection:bg-amber-500/30 rounded-none border-none px-6 py-8 text-base leading-8 shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          <MarkdownPreview content={activeNote.content} className="mx-auto max-w-2xl p-6" />
        </ScrollArea>
      )}
      <div className="flex shrink-0 items-center justify-between border-t px-4 py-2 text-xs text-muted-foreground">
        <span>{selection ? `${selection.text.length} characters selected` : "Markdown"}</span>
        <Button size="xs" variant="ghost" onClick={onAsk} aria-keyshortcuts="Control+k Meta+k">
          <SparklesIcon className="text-[var(--agent-ink)]" />
          {selection ? "Ask about selection" : "Ask about note"}
          {tab === "edit" && <Kbd className="hidden md:inline-flex">Ctrl / ⌘ K</Kbd>}
        </Button>
      </div>
    </div>
  );
};

export const DeleteReview = () => {
  const note = useNotesStore((state) => state.reviewDeletes[0]);
  if (!note) {
    return null;
  }
  const finish = (remove: boolean) => {
    const result = useNotesStore.getState().finishDelete(note, remove);
    if (result === "stale") {
      toast.error("The note changed. Review it again before deleting.");
    }
    if (result === "deleted") {
      toast.success(`Deleted "${note.title || "Untitled"}"`);
    }
  };
  return (
    <Dialog
      key={note.id}
      open
      onOpenChange={(open) => {
        if (!open) {
          finish(false);
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete note?</DialogTitle>
          <DialogDescription>
            “{note.title || "Untitled"}” will be permanently deleted. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => finish(false)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={() => finish(true)}>
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
