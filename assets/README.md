# assets

## The Windows hourglasses

`hourglas.gif`, `hourgla2.gif` and `hourgla3.gif` are Microsoft's animated hourglass pointers from Windows, converted
to GIF. **They're an exception to this repository's licences.** Microsoft holds their copyright, which each original
file credits to "Microsoft Corporation, Copyright 1993". Neither [LICENSE.md](../LICENSE.md) nor the licences the site
states for its content (`footerLines`, `src/constants.ts`) covers them.

| GIF            | Original, with the name it carries      | Windows XP pointer scheme |
| -------------- | --------------------------------------- | ------------------------- |
| `hourglas.gif` | `hourglas.ani`, "Hour Glass"            | Windows Animated          |
| `hourgla2.gif` | `hourgla2.ani`, "Hourglass (Bronze)"    | 3D-Bronze                 |
| `hourgla3.gif` | `hourgla3.ani`, "Hourglass (White)"     | 3D-White                  |

The originals are `I386/HOURGLAS.AN_`, `I386/HOURGLA2.AN_` and `I386/HOURGLA3.AN_` on
`en_windows_xp_professional_with_service_pack_3_x86_cd_vl_x14-73974.iso`, SHA-1
`66ac289ae27724c5ae17139227cbe78c01eefe40`, the hash Microsoft listed for that MSDN/TechNet image, expanded with
Windows' `expand.exe`.

Each GIF has the original's 15 frames in order: 32 × 32, 16 colours, with its mask as transparency. An `.ani` times each
frame in jiffies (1/60 s), and a GIF in centiseconds, so each frame's end is rounded on the running clock. A loop lasts
3.48 s, where the original's lasts 3.483 s. They loop forever. sharp 0.35.5 (libvips 8.18.7) joined the frames as
`src/lib/og/gif.ts` does, with dithering off, and the GIFs decode to the originals' pixels exactly. A GIF doesn't
carry a pointer's hotspot. In the originals it's (16, 15).
