"use client";

import { useEffect, useState } from "react";
import { Modal, useOverlayState } from "@heroui/react";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { Footer } from "./footer";

/**
 * AppShell — the application frame.
 *
 * Layout (desktop):
 *   ┌─────────┬───────────────────────────────┐
 *   │ Sidebar │  Topbar (sticky)              │
 *   │ h-screen│  ┌───────────────────────────┐│
 *   │         │  │ main (scrolls)            ││
 *   │         │  │                           ││
 *   │         │  └───────────────────────────┘│
 *   │         │  Footer                       │
 *   └─────────┴───────────────────────────────┘
 *
 * The sidebar is fixed to the viewport height (`h-screen`) and never grows the
 * page — its own nav scrolls internally if it ever overflows. The main content
 * column is the only region that scrolls vertically.
 *
 * On mobile (<768px) the sidebar is rendered inside a HeroUI drawer modal.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const state = useOverlayState();
  const [isDesktop, setIsDesktop] = useState(true);

  // Track viewport to decide sidebar rendering.
  useEffect(() => {
    const check = () => setIsDesktop(window.innerWidth >= 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  return (
    <div className="flex h-screen overflow-hidden bg-white text-foreground dark:bg-background">
      {/* Desktop sidebar — full viewport height, never scrolls the page.
          Solid teal background for a strong branded frame. */}
      {isDesktop && (
        <aside className="h-screen w-64 shrink-0 overflow-y-auto bg-primary scrollbar-thin">
          <Sidebar />
        </aside>
      )}

      {/* Mobile sidebar (drawer) */}
      {!isDesktop && (
        <Modal state={state}>
          <Modal.Backdrop />
          <Modal.Container className="items-start justify-start">
            <Modal.Dialog className="rounded-l-none rounded-r-md h-screen w-72 max-w-none my-0">
              <Modal.Body className="p-0 h-screen overflow-hidden">
                <Sidebar onNavigate={state.close} />
              </Modal.Body>
            </Modal.Dialog>
          </Modal.Container>
        </Modal>
      )}

      {/* Main column — scrolls vertically, sidebar stays put */}
      <div className="flex h-screen min-w-0 flex-1 flex-col">
        <Topbar onOpenSidebar={state.open} />
        <main className="scrollbar-thin flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-7xl px-4 py-6 md:px-8">
            {children}
          </div>
          <Footer />
        </main>
      </div>
    </div>
  );
}
