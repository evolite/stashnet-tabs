# StashNet Identify

A small Stash plugin: **Identify Performer** It asks [StashNet](https://github.com/evolite/stashnet)'s `identify`
mode and lists the performers with how closely each face matches.

- **Scene page only** (e.g. `/scenes/195`): an *ID* tab next to Details, Markers, File Info.
- **Image page** (e.g. `/images/330`): an *ID* tab too, drawn into Stash's own tab bar.

Only Stash's own components and classes: no CSS. It needs the StashNet plugin (identify mode); without it the buttons
stay hidden.

Each performer found shows their picture, the sites they're from (StashDB, FansDB, …) and **Add to scene / image**.
One StashNet knows only from a performer index (*not in Stash*) gets **Create and add**: a performer already in your
Stash with that stash ID is used, otherwise it is created with its name, picture and stash IDs, then added, just as
StashGifs' *Who's this?* does. Nothing is written until you press a button.

Install: copy `stashnetidentify/` into Stash's plugins folder and reload plugins.
