"use client";

import Image from "next/image";
import * as React from "react";
import { MenuIcon, SparklesIcon } from "lucide-react";

import { Kbd } from "@/components/ui/kbd";
import { ChatPanel } from "@/components/chat/chat-panel";
import { ThemeToggle } from "@/components/theme-toggle";
import { useNotesStore } from "@/lib/notes-store";
import { DeleteReview, NoteEditor } from "@/components/notes/note-editor";
import { NoteList } from "@/components/notes/note-list";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const subscribeToNothing = () => () => {
  /* empty */
};

const AppSkeleton = () => (
  <>
    <div className="flex w-72 shrink-0 flex-col gap-2 border-r p-3 lg:w-80">
      <Skeleton className="h-8 w-full" />
      <div className="flex gap-1">
        <Skeleton className="h-5 w-14" />
        <Skeleton className="h-5 w-12" />
        <Skeleton className="h-5 w-16" />
      </div>
      {Array.from({ length: 5 }, (_, index) => (
        <Skeleton key={index} className="h-20 w-full" />
      ))}
    </div>
    <div className="flex min-w-0 flex-1 flex-col gap-3 p-6">
      <Skeleton className="h-7 w-64" />
      <Skeleton className="h-4 w-40" />
      <Skeleton className="mt-3 h-4 w-full max-w-xl" />
      <Skeleton className="h-4 w-full max-w-lg" />
      <Skeleton className="h-4 w-full max-w-md" />
    </div>
  </>
);

export const NotesApp = () => {
  const listOpen = useNotesStore((state) => state.libraryOpen);
  const active = useNotesStore((state) => state.activeNoteId);
  const [chatOpen, setChatOpen] = React.useState(false);
  const openPalette = () => setChatOpen(true);
  React.useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "k" &&
        !event.defaultPrevented &&
        !event.repeat
      ) {
        event.preventDefault();
        if (chatOpen) {
          setChatOpen(false);
          return;
        }
        const { target } = event;
        if (target instanceof HTMLElement && target.closest('[role="dialog"]')) {
          return;
        }
        setChatOpen(true);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [chatOpen]);

  // Notes hydrate from localStorage on the client; gate the panes behind a
  // mount check so server and first client render agree.
  const mounted = React.useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );

  return (
    <div className="flex h-dvh min-w-0 flex-col overflow-hidden bg-background">
      <header className="flex h-13 shrink-0 items-center justify-between border-b px-4">
        <div className="flex items-center gap-2">
          <Button
            size="icon-sm"
            variant="ghost"
            className="md:hidden"
            aria-label="Toggle notes"
            aria-expanded={listOpen}
            onClick={() => useNotesStore.setState({ libraryOpen: !listOpen })}
          >
            <MenuIcon />
          </Button>
          <Image src="/favicon/favicon.svg" alt="" width={24} height={24} unoptimized />
          <h1 className="text-sm font-semibold tracking-tight">AI Notes</h1>
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Button
            variant={chatOpen ? "secondary" : "ghost"}
            size="sm"
            onClick={() => openPalette()}
            aria-label="Ask AI"
            aria-keyshortcuts="Control+k Meta+k"
            aria-expanded={chatOpen}
          >
            <SparklesIcon />
            Ask AI <Kbd className="hidden sm:inline-flex">⌘ K</Kbd>
          </Button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        {mounted ? (
          <>
            <div className={listOpen ? "flex max-md:w-full" : "hidden md:flex"}>
              <NoteList />
            </div>
            <div className={listOpen ? "hidden min-w-0 flex-1 md:flex" : "flex min-w-0 flex-1"}>
              <NoteEditor key={active} onAsk={openPalette} />
            </div>
            <DeleteReview />
            <ChatPanel open={chatOpen} onOpenChange={setChatOpen} />
          </>
        ) : (
          <AppSkeleton />
        )}
      </div>
    </div>
  );
};
