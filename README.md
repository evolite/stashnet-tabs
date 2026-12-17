# StashNet Identify

A small Stash plugin: **who is in this scene?** It asks [StashNet](https://github.com/evolite/stashnet)'s `identify`
mode and lists the performers with how closely each face matches.

- **Scene cards**: a button in the card's button row (next to tags, performers, ...) on every page that shows scene
  cards: Scenes, a performer's, studio's, tag's, group's and gallery's scenes, the front page. It opens a window with
  the answer.
- **Scene page**: an *Identify* tab next to Details, Markers, File Info.

Only Stash's own components and classes: no CSS. It needs the StashNet plugin (identify mode); without it the buttons
stay hidden. StashNet is asked once per scene in ten minutes. Nothing is written to your library.

Install: copy `stashnetidentify/` into Stash's plugins folder and reload plugins.
