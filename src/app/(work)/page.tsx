import Image, { StaticImageData } from "next/image";
import { Button } from "@/components/ui/button";
import { bio, socials } from "@/constants";
import React from "react";
// Copyright Noah Varman, who took it on commission; Parker holds the right to redistribute it, under
// the site's CC BY-NC-SA 4.0 (AGENTS.md, "Licenses").
import portraitPicture from "@/assets/f5/f5a2635f93ef5634c18cf164b8cc07d1335c9811233a66c704cf5a1747344ae6.jpg";
import Link from "next/link";
import ParticleBackground from "@/components/ui/particleBackground/particleBackground";
import { cardImage } from "@/lib/og/pairCard";

export const metadata = {
  title: "About Me",
  // Its card, its tiles turning away onto /play (src/app/card/[...path]/route.ts).
  openGraph: { images: [cardImage("/", "Parker Wahle's homepage, its tiles turning away onto its classic counterpart")] },
};

export default function Home() {
  return (
    // The particles are behind the introduction and the space under it, where they fade out.
    <ParticleBackground>
      <div className={"z-10 relative"}>
        <div
          className="w-full max-w-5xl mx-auto px-4 md:px-6 py-12 md:py-20 grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12">
          <div className="flex flex-col justify-center space-y-4">
            <h1 className="text-4xl md:text-5xl font-bold">Parker Wahle</h1>
            <p className="text-muted-foreground text-lg md:text-xl">
              {bio}
            </p>
            <div className="flex items-center space-x-4">
              {socials.filter((social) => social.isPriority).map((social) => (
                <a href={social.url} key={social.name} title={social.name}>
                  <Button variant="outline" size="icon">
                    {React.createElement(social.iconComponent, { className: "w-6 h-6" })}
                    <span className="sr-only">{social.name}</span>
                  </Button>
                </a>
              ))}
            </div>
          </div>
          <div className="flex justify-end">
            <Image
              src={portraitPicture as StaticImageData}
              width={400}
              height={400}
              priority={true}
              placeholder="blur"
              alt="Parker Wahle Portrait"
              className="rounded-xl w-full max-w-100 h-auto"
            />
          </div>
        </div>
      </div>
      <div className="min-h-[30vh]" />
    </ParticleBackground>
  );
}
