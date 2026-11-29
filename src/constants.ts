import {FiGithub, FiLinkedin, FiMail} from "react-icons/fi";
import {RiTwitterXLine} from "react-icons/ri";
import React from "react";
import {
  TbBrandBluesky,
  TbBrandInstagram,
  TbBrandLetterboxd,
  TbBrandMatrix,
  TbBrandMedium,
  TbBrandNpm,
  TbBrandPrintables,
  TbBrandSpotify,
  TbBrandThingiverse,
  TbBrandTwitch,
  TbBrandWikipedia,
  TbBrandYoutube,
  TbDeviceGamepad2,
  TbStopwatch,
  TbVinyl,
} from "react-icons/tb";
import {
  SiCoursera,
  SiDevpost,
  SiEbay,
  SiHyperskill,
  SiPypi,
  SiRetroachievements,
  SiVenmo,
  SiWakatime,
} from "react-icons/si";

export type Social = {
  name: string;
  iconComponent: React.FC;
  url: string;
  isPriority: boolean;
}

export const socials = [
  {
    "name": "LinkedIn",
    "iconComponent": FiLinkedin,
    "url": "https://www.linkedin.com/in/parker-wahle/",
    "isPriority": true
  },
  {
    "name": "GitHub",
    "iconComponent": FiGithub,
    "url": "https://github.com/regulad",
    "isPriority": true
  },
  {
    "name": "X (formerly Twitter)",
    "iconComponent": RiTwitterXLine,
    "url": "https://x.com/regulad02",
    "isPriority": true
  },
  {
    "name": "Email",
    "iconComponent": FiMail,
    "url": "mailto:pw@regulad.net",
    "isPriority": false
  },
  {
    "name": "YouTube",
    "iconComponent": TbBrandYoutube,
    "url": "https://www.youtube.com/@regulad",
    "isPriority": false
  },
  {
    "name": "Instagram",
    "iconComponent": TbBrandInstagram,
    "url": "https://www.instagram.com/anirregularlad",
    "isPriority": false
  },
  {
    "name": "Spotify",
    "iconComponent": TbBrandSpotify,
    "url": "https://open.spotify.com/user/regularperson0001",
    "isPriority": false
  },
  {
    "name": "Bluesky",
    "iconComponent": TbBrandBluesky,
    "url": "https://bsky.app/profile/regulad.xyz",
    "isPriority": false
  },
  {
    "name": "Matrix",
    "iconComponent": TbBrandMatrix,
    "url": "https://matrix.to/#/@regulad:regulad.xyz",
    "isPriority": false
  },
  {
    "name": "Venmo",
    "iconComponent": SiVenmo,
    "url": "https://venmo.com/Parker-Wahle",
    "isPriority": false
  },
  {
    "name": "eBay Store",
    "iconComponent": SiEbay,
    "url": "https://www.ebay.com/usr/regulad",
    "isPriority": false
  },
  {
    "name": "npm",
    "iconComponent": TbBrandNpm,
    "url": "https://www.npmjs.com/~regulad",
    "isPriority": false
  },
  {
    "name": "PyPI",
    "iconComponent": SiPypi,
    "url": "https://pypi.org/user/regulad/",
    "isPriority": false
  },
  {
    "name": "Wikipedia",
    "iconComponent": TbBrandWikipedia,
    "url": "https://en.wikipedia.org/wiki/User:Regularperson0001",
    "isPriority": false
  },
  {
    "name": "WakaTime",
    "iconComponent": SiWakatime,
    "url": "https://wakatime.com/@regulad",
    "isPriority": false
  },
  {
    "name": "Devpost",
    "iconComponent": SiDevpost,
    "url": "https://devpost.com/regulad",
    "isPriority": false
  },
  {
    "name": "Coursera",
    "iconComponent": SiCoursera,
    "url": "https://www.coursera.org/user/d399ea2073524ba057dd4070b4366ddf",
    "isPriority": false
  },
  {
    "name": "Hyperskill",
    "iconComponent": SiHyperskill,
    "url": "https://hyperskill.org/profile/97354556",
    "isPriority": false
  },
  {
    "name": "Printables",
    "iconComponent": TbBrandPrintables,
    "url": "https://www.printables.com/@regulad_870659",
    "isPriority": false
  },
  {
    "name": "Thingiverse",
    "iconComponent": TbBrandThingiverse,
    "url": "https://www.thingiverse.com/regualrperson0001/designs",
    "isPriority": false
  },
  {
    "name": "Twitch",
    "iconComponent": TbBrandTwitch,
    "url": "https://www.twitch.tv/regulad",
    "isPriority": false
  },
  {
    "name": "speedrun.com",
    "iconComponent": TbStopwatch,
    "url": "https://www.speedrun.com/users/regulad",
    "isPriority": false
  },
  {
    "name": "RetroAchievements",
    "iconComponent": SiRetroachievements,
    "url": "https://retroachievements.org/user/regulad",
    "isPriority": false
  },
  {
    "name": "Glitchwave",
    "iconComponent": TbDeviceGamepad2,
    "url": "https://glitchwave.com/user/regulad",
    "isPriority": false
  },
  {
    "name": "Rate Your Music",
    "iconComponent": TbVinyl,
    "url": "https://rateyourmusic.com/~regulad",
    "isPriority": false
  },
  {
    "name": "Letterboxd",
    "iconComponent": TbBrandLetterboxd,
    "url": "https://letterboxd.com/regulad",
    "isPriority": false
  },
  {
    "name": "Medium",
    "iconComponent": TbBrandMedium,
    "url": "https://medium.com/@regulad0",
    "isPriority": false
  },
] satisfies Social[];

export const bio = "NC State 2029 Electrical Engineering & Computer Engineering student. " +
  "Amateur software engineer & hobby photographer. ";
