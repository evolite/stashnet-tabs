# StashNet Tabs

A [Stash](https://stashapp.cc) plugin that puts [StashNet](https://github.com/evolite/stashnet) on Stash's own pages,
with Stash's own tabs, buttons and look.

- **ID tab** on a scene or image page: who is in it, with how closely each face matches. Add a performer to the scene
  or image with one button; one that isn't in your Stash yet is created from the performer index first. Nothing is
  written until you press a button.
- **Similar tab** on a scene page: other scenes and markers that are like it, on Stash's own cards. It mixes how they
  look (the average of each scene's frames) with shared tags (rare ones count more), performers and studio, or compares
  just the frame on screen. A matching marker shows as a marker card that opens at the marker.
- **Similar tab** on an image page: what else looks like it. Both need StashNet's **Visual search**.
- **Similar tab** on a performer page: who else in your library matches them on face, gender, ethnicity, height, age,
  breast size, body, hair, eyes and fake/natural, with how well in each. Click a tag off to look wider, and say
  **Same type** or **Not the same type** on a card; those are kept in the plugin's settings.

It needs the StashNet plugin with **Performers** on; without it the ID tab stays hidden.

Install: add `https://surging9143.codeberg.page/index.yml` under Settings → Plugins → Available Plugins once a release
is out; until then copy `stashnet-tabs/` into Stash's plugins folder and reload plugins.

[MIT licensed](LICENSE).
