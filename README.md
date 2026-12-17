# StashNet Identify

A small Stash plugin: **Identify Performer** It asks [StashNet](https://github.com/evolite/stashnet)'s `identify`
mode and lists the performers with how closely each face matches.

- **Scene page only** (e.g. `/scenes/195`): an *Identify Performer* tab next to Details, Markers, File Info.

Only Stash's own components and classes: no CSS. It needs the StashNet plugin (identify mode); without it the buttons
stay hidden. StashNet is asked once per scene in ten minutes. Nothing is written to your library.

Install: copy `stashnetidentify/` into Stash's plugins folder and reload plugins.
