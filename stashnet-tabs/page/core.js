// StashNet Tabs: StashNet on Stash's own pages, as tabs. Only Stash's own components and classes.
// Needs the StashNet plugin.
(function () {
  "use strict";
  const api = window.PluginApi;
  if (!api?.patch || !api.libraries?.Bootstrap) return;

  const React = api.React;
  const h = React.createElement;
  const { Button, Nav, Tab } = api.libraries.Bootstrap;
  const { Link } = api.libraries.ReactRouterDOM;
  const { LoadingIndicator } = api.components;
  const PLUGIN = "stashnet-tabs";
  const { useState, useEffect, useMemo, useContext } = React;
  const { gql, useApolloClient } = api.libraries.Apollo;
  const { ButtonGroup } = api.libraries.Bootstrap;
  const TAB = "scene-stashnet-id-panel";

  // Stash's own GraphQL client, so the call goes the way Stash's do
  const apollo = api.utils.StashService.getClient();
  const parsed = new Map();
  const gqlOf = (query) => {
    if (!parsed.has(query)) parsed.set(query, api.libraries.Apollo.gql(query));
    return parsed.get(query);
  };
  const run = (query, variables) => apollo.mutate({ mutation: gqlOf(query), variables, fetchPolicy: "no-cache" }).then((result) => result.data);

  // stashnet-client: start (kit/stashnet-client.js of the StashNet repo, copied by kit/sync.py: edit it there, not here)
  const STASHNET_PATH = "/plugins/stashnet";  // StashNet's page, for a link to it
  const STASHNET_DOCS = "https://evolite.github.io/stashnet/";
  const STASHNET_ASK = 'mutation StashNetAsk($args: Map) { runPluginOperation(plugin_id: "stashnet", args: $args) }';

  // { ask(args), health(), can(capability, minApi) } over `run(query, variables)`, which returns the mutation's
  // data (the tool-page kit's gql, or Apollo's client.mutate(...).then((r) => r.data)). health() is asked once and
  // shared until refresh is true; a failed ask isn't kept.
  function stashNetClient(run) {
    const ask = (args) => run(STASHNET_ASK, { args }).then((data) => data.runPluginOperation);
    let asked = null;
    const health = (refresh = false) => {
      if (refresh || !asked) asked = ask({ mode: "health" }).catch((e) => { asked = null; throw e; });
      return asked;
    };
    // whether StashNet's health answer offers a capability (a mode or a feature): detect features from the answer,
    // and only raise minApi for a change that breaks
    const can = (answer, capability, minApi = 2) =>
      (answer?.api ?? 0) >= minApi && (answer?.capabilities || []).includes(capability);
    return { ask, health, can };
  }

  // Every problem StashNet answers with (docs: developers/plugin-api-troubleshooting), in plain words with where to
  // fix it. The words name StashNet's own pages, so any plugin can show them.
  const STASHNET_PROBLEMS = {
    needs_numpy: ["StashNet couldn't install numpy, which it needs. It installs it once, with internet.", "getting-started/installation/"],
    ml_unreachable: ["StashNet can't reach the ML server. Is it running? Its address is in StashNet's plugin settings.", "getting-started/configuration/"],
    faces_model: ["The ML server can't run the performer model.", "getting-started/configuration/"],
    search_model: ["The ML server can't run the search model.", "getting-started/configuration/"],
    ocr_model: ["The ML server can't run the text reading model. Update it.", "features/text-reading/"],
    gallery_empty: ["StashNet has learned no performers yet. Run Update performer gallery on the StashNet page, or add a performer index.", "features/performers/"],
    not_learned: ["StashNet doesn't know this performer's face yet. Give them a clear profile picture or add them to scenes, then run Update performer gallery on the StashNet page.", "features/performers/"],
    no_face: ["No face is clear enough in this picture.", "features/performers/"],
    index_empty: ["StashNet has indexed nothing yet. Run Update search index on the StashNet page.", "features/similar/"],
    nothing_liked: ["Nothing rated, O-counted or hearted is in StashNet's search index yet.", "features/similar/#for-you"],
    has_markers: ["This scene already has markers. Suggestions are only made for scenes without.", null],
    no_markers: ["StashNet has no markers to learn from: too few in its search index share a primary tag. Add markers, then run Update search index on the StashNet page, or ask for tags by name.", "features/visual-search/"],
    unreadable: ["No picture can be read from this item: its file is gone or broken.", null],
    not_indexed: ["This was added since StashNet's last index update. Run Update search index on the StashNet page.", "features/similar/"],
    not_checked: ["StashNet hasn't checked your tags yet. Press Check tags.", "developers/plugin-api/#doubts"],
    not_video: ["This is a still image, or a scene without a file.", null],
    ocr_off: ["Text reading is off. Turn it on under Features on the StashNet page.", "features/text-reading/"],
    faces_off: ["Performers is off. Turn it on under Features on the StashNet page.", "features/performers/"],
    search_off: ["Visual search is off. Turn it on under Features on the StashNet page.", "features/similar/"],
    nothing_read: ["StashNet hasn't read any text yet. Run Read text on the StashNet page.", "features/text-reading/"],
    not_read: ["This was added or changed since StashNet last read text. Run Read text on the StashNet page.", "features/text-reading/"],
    too_long: ["This is longer than Text reading's longest scene or clip, so its text isn't read.", "features/text-reading/"],
    type_not_indexed: ["That kind isn't in StashNet's search index. Add it under Features → Visual search → Index.", "features/similar/"],
    index_unreachable: ["Couldn't download the index. Check the link.", "developers/index-format/"],
    not_an_index: ["That file isn't a performer index or a catalog.", "developers/index-format/"],
    wrong_model: ["That index was made with another model, so StashNet can't use it.", "developers/index-format/"],
    index_damaged: ["The download was damaged: it doesn't match the catalog. Try again later.", "developers/index-format/"],
    site_taken: ["Another performer index already uses that site.", "developers/index-format/"],
    catalog_unreachable: ["That catalog can't be reached right now, or isn't a catalog. Try again later.", "developers/index-format/"],
    not_removable: ["StashNet didn't add that folder, so it leaves it alone. Remove it by hand.", "developers/index-format/"],
    not_a_url: ["That isn't a web address: it starts with http:// or https://.", null],
  };

  // { text, docs } for a problem StashNet answered with; one it doesn't know yet (a newer StashNet) gets a general
  // sentence and the troubleshooting page, never the code itself
  function stashNetProblem(problem) {
    const [text, docs] = STASHNET_PROBLEMS[problem] || ["StashNet can't answer this right now. Its page says why.", "developers/plugin-api-troubleshooting/"];
    return { text, docs: docs && `${STASHNET_DOCS}${docs}` };
  }
  // stashnet-client: end

  const stashnet = stashNetClient(run);

  // what's on screen on a scene or image page: { at } a video's playhead, { image } the frame as base64 JPEG
  const MAX_EDGE = 1280;
  function frameOnScreen() {
    const media = document.querySelector(".VideoPlayer video, .image-container video, .image-container img");
    const video = media?.tagName === "VIDEO";
    const frame = video ? { at: media.currentTime } : {};
    const width = video ? media.videoWidth : media?.naturalWidth;
    const height = video ? media.videoHeight : media?.naturalHeight;
    if (media && width > 0 && (video ? media.readyState >= 2 : media.complete)) {
      const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      canvas.getContext("2d").drawImage(media, 0, 0, canvas.width, canvas.height);
      frame.image = canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
    }
    return frame;
  }

  // whether StashNet is there and offers a mode; a tab stays hidden when it doesn't
  let healthAsked = null;
  const offers = (mode) => {
    healthAsked ||= stashnet.health().catch(() => null);
    return healthAsked.then((health) => stashnet.can(health, mode));
  };
  function useReady(mode) {
    const [on, setOn] = React.useState(false);
    React.useEffect(() => {
      let live = true;
      offers(mode).then((can) => live && setOn(can));
      return () => { live = false; };
    }, [mode]);
    return on;
  }

  function Problem({ problem, failed }) {
    if (failed) {
      return h("p", { className: "text-warning" }, "StashNet didn't answer. Is the StashNet plugin installed and enabled? You can do that in ",
        h(Link, { to: "/settings?tab=plugins" }, "Settings → Plugins"), ".");
    }
    const { text, docs } = stashNetProblem(problem);
    return h("p", { className: "text-warning" }, text, docs && h(React.Fragment, null, " ", h("a", { href: docs, target: "_blank", rel: "noreferrer" }, "How to fix this")));
  }

