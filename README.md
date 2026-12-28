# StashNet Tabs

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/evolite/stashnet-tabs/badge)](https://scorecard.dev/viewer/?uri=github.com/evolite/stashnet-tabs) [![Quality gate](https://sonar.slashdir.net/api/project_badges/measure?project=stashnet-tabs&metric=alert_status&token=sqb_110f1f03efb4337fd2b5e1b6f309166fb7aaca84)](https://sonar.slashdir.net/dashboard?id=stashnet-tabs) [![Security rating](https://sonar.slashdir.net/api/project_badges/measure?project=stashnet-tabs&metric=security_rating&token=sqb_110f1f03efb4337fd2b5e1b6f309166fb7aaca84)](https://sonar.slashdir.net/dashboard?id=stashnet-tabs)

A [Stash](https://stashapp.cc) plugin that puts [StashNet](https://github.com/evolite/stashnet) on Stash's own pages,
with Stash's own tabs, buttons and look.

- **Visual search** in Stash's search box on Scenes, Images and Markers: type, then pick **Looks** above the results to
  find what's in the picture, best match first (at most 500). Stash's filters, views, pages and totals work as always;
  its sort order doesn't apply. Needs StashNet's **Visual search**.
- **ID tab** on a scene or image page: who is in it, with how closely each face matches. Add a performer to the scene
  or image with one button; one that isn't in your Stash yet is created from the performer index first. Nothing is
  written until you press a button.
- **Similar tab** on a scene page, with three tabs of its own, each showing the top 10 on Stash's own cards:
  **Scenes** like this one as a whole (the average of each scene's frames, mixed with shared tags, rare ones counting
  more, performers and studio), **Markers** like it, mixed the same way, which open at the marker, and **Frame**: scenes
  with a moment that looks like the frame on screen.
- **Similar tab** on an image page: what else looks like it. Both need StashNet's **Visual search**.
- **Similar tab** on a performer page: who else in your library matches them on face, gender, ethnicity, height, age,
  breast size, body, hair, eyes and fake/natural, with how well in each. Click a tag off to look wider, and say
  **Same type** or **Not the same type** on a card; those are kept in the plugin's settings.

It needs the StashNet plugin with **Performers** on; without it the ID tab stays hidden.

Install: add `https://evolite.github.io/stash-index/index.yml` under Settings → Plugins → Available Plugins once a release
is out; until then copy `stashnet-tabs/` into Stash's plugins folder and reload plugins.

[GPL-3.0 licensed](LICENSE).
