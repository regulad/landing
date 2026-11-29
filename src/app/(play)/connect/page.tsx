import { connectText, email, socials } from "@/constants";
import React from "react";
import { BogusEmail } from "@/components/ui/bogusEmail/bogusEmail";

export const metadata = {
  title: "Connect",
};

export default function Contact() {
  return (
    <>
      <h1>Connect</h1>
      <p>
        {connectText.intro}
      </p>
      <div>
        <span>{connectText.beforeEmail}</span><pre className="inline"><BogusEmail email={email} /></pre>
      </div>
      <p>
        {connectText.socials}
      </p>
      {/* Three columns from lg, where the play layout's text stops widening; md-wide columns below. */}
      <ul className="columns-md lg:columns-3">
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
