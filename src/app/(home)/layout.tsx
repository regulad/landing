import Link from "next/link";
import {Button} from "@/components/ui/button";
import React from "react";
import {FiExternalLink} from "react-icons/fi";
import { VTClapboardWrapper } from "@/components/ui/vtwrapper/vtwrapper";
import { FooterLine } from "@/components/ui/footerLine/footerLine";
import { footerLines } from "@/constants";

export default function Layout({children}: Readonly<{ children: React.ReactNode; }>) {
  return (
    <>
      <VTClapboardWrapper destination="/play">
        <main lang="en" className="mb-32">
          <header className="flex items-center justify-between h-16 px-4 md:px-6 border-b">
            <nav className="flex items-center space-x-6">
              <Link href="/" className="text-lg font-medium">
                Parker Wahle
              </Link>
              <div className="space-x-4">
                <a href="https://github.com/regulad" className="text-muted-foreground hover:text-foreground">
                  Portfolio&nbsp;<FiExternalLink className="inline w-4 h-4"/>
                </a>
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
