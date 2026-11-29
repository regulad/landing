import { socials } from "@/constants";
import { Button } from "@/components/ui/button";
import React from "react";
import { BogusEmail } from "@/components/ui/bogusEmail/bogusEmail";

export const metadata = {
  title: "Contact",
};

export default function Contact() {
  return (
    <>
      <h1>Connect</h1>
      <p>
        Wanna reach out to me? Awesome!
        The more, the merrier.
      </p>
      <div>
        <span>I&apos;d prefer an email: </span><pre className="inline"><BogusEmail email="pw@regulad.net" /></pre>
      </div>
      <p>
        My socials are linked below, if you want to see what I&apos;m up to.
      </p>
      <ul className="columns-md">
        {[...socials].map((social) => (
          <li key={social.name}>
            <a href={social.url} key={social.name} title={social.name}>
              {React.createElement(social.iconComponent, { className: "inline mr-2 w-4 h-4" })}
              <span>{social.name}</span>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}
