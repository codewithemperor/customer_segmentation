"use client";

import { useEffect, useState } from "react";
import { Modal, useOverlayState } from "@heroui/react";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { Footer } from "./footer";

export function AppShell({ children }: { children: React.ReactNode }) {
  const state = useOverlayState();
  const [isDesktop, setIsDesktop] = useState(true);

  // Track viewport to decide sidebar rendering
  useEffect(() => {
    const check = () => setIsDesktop(window.innerWidth >= 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <div className="flex flex-1 overflow-hidden">
        {/* Desktop sidebar */}
        {isDesktop && (
          <aside className="w-64 shrink-0 border-r border-default-200 bg-content1">
            <Sidebar />
          </aside>
        )}

        {/* Mobile sidebar (modal) */}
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

        {/* Main */}
        <div className="flex flex-1 flex-col min-w-0">
          <Topbar onOpenSidebar={state.open} />
          <main className="flex-1 overflow-y-auto scrollbar-thin">
            <div className="mx-auto w-full max-w-7xl px-4 md:px-6 py-6">
              {children}
            </div>
          </main>
        </div>
      </div>
      <Footer />
    </div>
  );
}
