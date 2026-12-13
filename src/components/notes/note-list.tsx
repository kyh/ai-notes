"use client";

import * as React from "react";
import { formatDistanceToNow } from "date-fns";
import { PlusIcon, SearchIcon, XIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "cn";
import { visibleNotes } from "@/lib/notes-context";
import { useNotesStore } from "@/lib/notes-store";

/** Cheap markdown → plain text for list snippets. */
const noteSnippet = (content: string) =>
  content
    .split("\n")
    .map((line) =>
      line
        .replace(/^#{1,6}\s+/u, "")
        .replace(/^[-*]\s+(?:\[[ xX]\]\s+)?/u, "")
        .replace(/^\d+[.)]\s+/u, "")
        .replace(/^>\s?/u, "")
        .replaceAll(/(?:\*\*|\*|`)/gu, ""),
    )
    .filter((line) => line.trim() !== "" && !/^-{3,}$/u.test(line.trim()))
    .join(" ")
    .slice(0, 160);

export const NoteList = () => {
  const notes = useNotesStore((state) => state.notes);
  const activeNoteId = useNotesStore((state) => state.activeNoteId);
  const setActiveNote = useNotesStore((state) => state.setActiveNote);
  const createNote = useNotesStore((state) => state.createNote);

  const query = useNotesStore((state) => state.query);
  const tagFilter = useNotesStore((state) => state.tagFilter);

  const allTags = React.useMemo(
    () => [...new Set(notes.flatMap((note) => note.tags))].toSorted(),
    [notes],
  );

  const matches = React.useMemo(
    () => visibleNotes({ notes, query, tagFilter }),
    [notes, query, tagFilter],
  );

  return (
    <div className="flex w-72 shrink-0 flex-col border-r bg-muted/25 lg:w-80">
      <div className="flex shrink-0 items-center gap-2 p-3 pb-2">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            aria-label="Search notes"
            onChange={(e) => useNotesStore.setState({ query: e.target.value })}
            placeholder="Search notes…"
            className="h-8 pl-8 text-sm"
          />
        </div>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="outline"
                size="icon-sm"
                onClick={() => {
                  createNote();
                }}
                aria-label="New note"
              />
            }
          >
            <PlusIcon />
          </TooltipTrigger>
          <TooltipContent>New note</TooltipContent>
        </Tooltip>
      </div>

      {allTags.length > 0 && (
        <div className="flex max-h-28 shrink-0 flex-wrap gap-1 overflow-y-auto px-3 pb-2">
          {allTags.map((tag) => (
            <Badge
              key={tag}
              variant={tagFilter === tag ? "default" : "outline"}
              className="cursor-pointer select-none"
              render={
                <button
                  type="button"
                  aria-pressed={tagFilter === tag}
                  aria-label={`Filter by ${tag}`}
                />
              }
              onClick={() => useNotesStore.setState({ tagFilter: tagFilter === tag ? null : tag })}
            >
              {tag}
            </Badge>
          ))}
        </div>
      )}

      <div className="flex h-8 shrink-0 items-center justify-between border-b px-3 text-xs text-muted-foreground">
        <span>
          {matches.length} {matches.length === 1 ? "note" : "notes"}
        </span>
        {(query || tagFilter) && (
          <Button
            size="xs"
            variant="ghost"
            onClick={() => useNotesStore.setState({ query: "", tagFilter: null })}
          >
            <XIcon /> Clear filters
          </Button>
        )}
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-0.5 p-2">
          {matches.length === 0 ? (
            <Empty className="py-10">
              <EmptyHeader>
                <EmptyTitle className="text-sm">No notes found</EmptyTitle>
                <EmptyDescription>
                  {notes.length === 0
                    ? "Create your first note to get started."
                    : "Try a different search or tag filter."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            matches.map((note) => (
              <button
                key={note.id}
                aria-current={note.id === activeNoteId ? "page" : undefined}
                type="button"
                onClick={() => {
                  setActiveNote(note.id);
                }}
                className={cn(
                  "flex w-full flex-col gap-1 rounded-md p-2.5 text-left transition-colors",
                  note.id === activeNoteId
                    ? "bg-amber-500/10 ring-1 ring-amber-500/20"
                    : "hover:bg-muted/60",
                )}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-medium">{note.title || "Untitled"}</span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {formatDistanceToNow(new Date(note.updatedAt), {
                      addSuffix: true,
                    })}
                  </span>
                </div>
                <span className="line-clamp-2 text-xs text-muted-foreground">
                  {noteSnippet(note.content) || "Empty note"}
                </span>
                {note.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {note.tags.slice(0, 3).map((tag) => (
                      <Badge key={tag} variant="secondary" className="px-1.5 py-0 text-[10px]">
                        {tag}
                      </Badge>
                    ))}
                    {note.tags.length > 3 && (
                      <span className="text-[10px] text-muted-foreground">
                        +{note.tags.length - 3}
                      </span>
                    )}
                  </div>
                )}
              </button>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
};
