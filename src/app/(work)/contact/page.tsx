import { contactText, email, socials } from "@/constants";
import { Button } from "@/components/ui/button";
import { BogusEmail } from "@/components/ui/bogusEmail/bogusEmail";
import React from "react";
import { cardImage } from "@/lib/og/pairCard";

export const metadata = {
  title: "Contact",
  // Its card, its tiles turning away onto /play/connect (src/app/card/[...path]/route.ts).
  openGraph: { images: [cardImage("/contact", "Parker Wahle's contact page, its tiles turning away onto its classic counterpart")] },
};

export default function Contact() {
  return (
    <section className="w-full max-w-5xl mx-auto px-4 md:px-6 py-12 md:py-20">
      <h1 className="text-4xl font-bold my-4">Contact</h1>
      <p className="my-4">
        {contactText.beforeEmail}<BogusEmail email={email} />{contactText.afterEmail}
      </p>
      <div className="my-4">
        <div className="flex flex-wrap items-center gap-4">
          {[...socials].map((social) => (
            <a href={social.url} key={social.name} title={social.name}>
              <Button variant="outline" size="icon">
                {React.createElement(social.iconComponent, { className: "w-6 h-6" })}
                <span className="sr-only">{social.name}</span>
              </Button>
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}
