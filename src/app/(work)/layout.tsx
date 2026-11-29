import Link from "next/link";
import {Button} from "@/components/ui/button";
import React from "react";
import {FiExternalLink} from "react-icons/fi";
import { VTClapboardWrapper } from "@/components/ui/vtwrapper/vtwrapper";
import { FooterLine } from "@/components/ui/footerLine/footerLine";
import { Logo } from "@/components/ui/logo/logo";
import { footerLines } from "@/constants";

export default function Layout({children}: Readonly<{ children: React.ReactNode; }>) {
  return (
    <>
      <VTClapboardWrapper>
        <main lang="en" className="mb-32">
          <header className="flex items-center justify-between h-16 px-4 md:px-6 border-b">
            <nav className="flex items-center space-x-6">
              {/* Never wraps or shrinks: as a flex item it could otherwise narrow to its longest word, putting "Parker"
                  and "Wahle" on two lines when the row is tight. */}
              <Link href="/" className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-lg font-medium">
                {/* stemWidth: Libre Franklin 500's, a lowercase l drawn at 400px in Chrome measuring 0.1062em. */}
                <Logo height={1.5} stemWidth={0.106} />
                Parker Wahle
              </Link>
              <div className="space-x-4">
                <Link href="/contact" className="text-muted-foreground hover:text-foreground">
                  Contact
                </Link>
              </div>
            </nav>
          </header>
          {children}
          <footer className="border-t px-4 md:px-6 py-6 space-y-2 text-sm text-muted-foreground">
            {footerLines.map((line, index) => (
              <p key={index}>
                <FooterLine segments={line} linkClassName="underline hover:text-foreground" />
              </p>
            ))}
          </footer>
        </main>
      </VTClapboardWrapper>
    </>
  );
}
