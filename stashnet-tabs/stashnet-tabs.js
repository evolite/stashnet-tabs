// Built by StashNet's kit/build_page.py from the parts in page/ (page/parts.txt): edit them, not this file.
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

  // whether StashNet is there and can identify; the buttons stay hidden when it isn't
  let readyAsked = null;
  const ready = () => readyAsked || (readyAsked = stashnet.health().then((health) => stashnet.can(health, "identify"), () => false));
  function useReady() {
    const [on, setOn] = React.useState(false);
    React.useEffect(() => {
      let live = true;
      ready().then((can) => live && setOn(can));
      return () => { live = false; };
    }, []);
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

  // The same question StashGifs' Who's this? asks: the frame on screen (counts double) and the item with the time it
  // is at, so StashNet also reads the 12 seconds around it. A picture sends itself; a clip or scene its playhead too.
  const MAX_EDGE = 1280;
  function identify(type, id) {
    const media = document.querySelector(".VideoPlayer video, .image-container video, .image-container img");
    const args = { mode: "identify", item: { type, id } };
    const video = media?.tagName === "VIDEO";
    if (video) args.item.at = media.currentTime;
    const width = video ? media.videoWidth : media?.naturalWidth;
    const height = video ? media.videoHeight : media?.naturalHeight;
    if (media && width > 0 && (video ? media.readyState >= 2 : media.complete)) {
      const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      canvas.getContext("2d").drawImage(media, 0, 0, canvas.width, canvas.height);
      args.image = canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
    }
    return stashnet.ask(args);
  }

  // one row per performer: the best of all faces
  function performersOf(answer) {
    const best = new Map();
    for (const face of answer.faces || []) {
      for (const match of face.matches || []) {
        if (!best.has(match.id) || best.get(match.id).score < match.score) best.set(match.id, match);
      }
    }
    return [...best.values()].sort((a, b) => b.score - a.score);
  }

  // A performer StashNet knows from a performer index (StashDB, FansDB, ...) but your Stash doesn't have yet. Same
  // as StashGifs' Who's this?: one already there with that stash ID (or, without IDs, that name) is used; otherwise
  // it's created with its name, picture and stash IDs.
  const SITE_LABELS = { "stashdb.org": "StashDB", "fansdb.cc": "FansDB" };
  function siteOf(endpoint) {
    try {
      const url = new URL(endpoint);
      return { origin: url.origin, label: SITE_LABELS[url.hostname] ?? url.hostname };
    } catch {
      return null;
    }
  }
  const FIND_PERFORMER = "query StashNetTabsFind($filter: PerformerFilterType) { findPerformers(performer_filter: $filter, filter: { per_page: 1 }) { performers { id name } } }";
  const CREATE_PERFORMER = "mutation StashNetTabsCreate($input: PerformerCreateInput!) { performerCreate(input: $input) { id name } }";
  const find = (filter) => apollo.query({ query: gqlOf(FIND_PERFORMER), variables: { filter }, fetchPolicy: "network-only" })
    .then((result) => result.data.findPerformers.performers[0]);
  async function performerFor(match) {
    if (match.local) return { id: match.id, created: false };
    const stashIds = (match.stash_ids || []).map(({ endpoint, stash_id }) => ({ endpoint, stash_id }));
    for (const stashId of stashIds) {
      const existing = await find({ stash_ids_endpoint: { endpoint: stashId.endpoint, stash_ids: [stashId.stash_id], modifier: "EQUALS" } });
      if (existing) return { id: existing.id, created: false };
    }
    if (stashIds.length === 0) {
      const existing = await find({ name: { value: match.name, modifier: "EQUALS" } });
      if (existing) return { id: existing.id, created: false };
    }
    const input = { name: match.name, disambiguation: match.disambiguation || undefined, image: match.image_url || undefined, stash_ids: stashIds };
    const created = (await run(CREATE_PERFORMER, { input })).performerCreate;
    return { id: created.id, created: true };
  }

  // one row per performer: picture, name, where it's from, then a button and the confidence; the button is always
  // there, so the rows share a grid: Add, or why it can't be
  const PICTURE = { width: 40, height: 60, objectFit: "cover" };
  function PerformerRow({ match, type, onItem, busy, add, intl }) {
    const picture = match.local ? `/performer/${match.id}/image` : match.image_url;
    const sites = (match.stash_ids || []).flatMap((id) => {
      const site = siteOf(id.endpoint);
      return site ? [h("a", { key: id.endpoint, href: `${site.origin}/performers/${encodeURIComponent(id.stash_id)}`, target: "_blank", rel: "noreferrer", className: "mr-2" }, site.label)] : [];
    });
    const name = match.local
      ? h(Link, { to: `/performers/${match.id}` }, match.name)
      : h("span", null, match.name, " ", h("span", { className: "text-muted" }, "(not in Stash)"));
    const label = onItem ? `On this ${type}` : match.local ? `Add to ${type}` : `Create and add to ${type}`;
    return h("li", { className: "d-flex align-items-center mb-2" },
      picture
        ? h("img", { src: picture, alt: "", loading: "lazy", className: "rounded mr-3 flex-shrink-0", style: PICTURE })
        : h("span", { className: "rounded mr-3 flex-shrink-0 bg-secondary", style: PICTURE }),
      h("span", { className: "flex-grow-1" },
        h("span", { className: "d-block" }, name, match.disambiguation && h("span", { className: "text-muted" }, ` (${match.disambiguation})`)),
        sites.length > 0 && h("small", { className: "d-block" }, sites)),
      h(Button, { variant: "secondary", size: "sm", className: "mr-3 flex-shrink-0", disabled: onItem || busy, onClick: () => add(match) }, busy ? "Adding…" : label),
      h("span", { className: "flex-shrink-0 text-right", style: { minWidth: "3em" }, title: "How closely the face matches" }, intl.formatNumber(match.score, { style: "percent", maximumFractionDigits: 0 })));
  }

  // idle: a button; then the asking; then the performers with their confidence
  function Identify({ type, item }) {
    const intl = api.libraries.Intl.useIntl();
    const [state, setState] = React.useState({});
    const [added, setAdded] = React.useState(() => new Map());  // match id → performer id
    const toast = api.hooks.useToast();
    const [updateScene] = api.GQL.useSceneUpdateMutation();
    const [updateImage] = api.GQL.useImageUpdateMutation();
    // Stash's own update, which keeps the performers already on it (the update replaces the list). A performer not
    // in Stash yet is found or created first; the row then counts as that performer.
    const [busy, setBusy] = React.useState(null);
    const add = (match) => {
      setBusy(match.id);
      performerFor(match).then((performer) => {
        const ids = [...new Set([...(item.performers || []).map((one) => one.id), ...added.values(), performer.id])];
        const update = type === "scene" ? updateScene : updateImage;
        return update({ variables: { input: { id: item.id, performer_ids: ids } } }).then(() => {
          setAdded(new Map(added).set(match.id, performer.id));
          toast.success(performer.created ? `Created ${match.name} in Stash and added them to the ${type}` : `Added ${match.name} to the ${type}`);
        });
      }).catch((error) => toast.error(error)).finally(() => setBusy(null));
    };
    const ask = React.useCallback(() => {
      setState({ loading: true });
      identify(type, item.id).then((answer) => setState({ answer }), () => setState({ failed: true }));
    }, [item.id]);
    React.useEffect(() => { setState({}); setAdded(new Map()); }, [item.id]);

    const onItem = new Set([...(item.performers || []).map((performer) => performer.id), ...added.values()]);
    const matches = state.answer && !state.answer.problem ? performersOf(state.answer) : [];
    let body;
    if (state.loading) body = h(LoadingIndicator, { message: "StashNet is looking…" });
    else if (state.failed || state.answer?.problem) body = h(Problem, { problem: state.answer?.problem, failed: state.failed });
    else if (state.answer) {
      body = matches.length
        ? h("ul", { className: "list-unstyled mb-0" }, matches.map((match) => h(PerformerRow, { key: match.id, match, type, onItem: onItem.has(match.id) || added.has(match.id), busy: busy === match.id, add, intl })))
        : h("p", null, "StashNet found nobody it knows here.");
    }
    // always there once nothing is being asked, whatever the answer was: the frame on screen may be another now
    const button = state.loading ? null : h(Button, { variant: "secondary", className: "mr-2", onClick: ask }, state.answer || state.failed ? "Check this frame again" : "Identify Performer");
    return h("div", null, body, h("div", { className: "mt-3" }, button));
  }

  function TabLink() {
    return useReady() ? h(Nav.Item, null, h(Nav.Link, { eventKey: TAB }, "ID")) : null;
  }
  function TabPane({ scene }) {
    return useReady() ? h(Tab.Pane, { eventKey: TAB }, h(Identify, { type: "scene", item: scene })) : null;
  }
  api.patch.before("ScenePage.Tabs", function (props) {
    return [{ ...props, children: h(React.Fragment, null, props.children, h(TabLink, { key: "stashnet-tabs" })) }];
  });
  api.patch.before("ScenePage.TabContent", function (props) {
    return [{ ...props, children: h(React.Fragment, null, props.children, h(TabPane, { key: "stashnet-tabs", scene: props.scene })) }];
  });

  // Stash only lets a plugin add a tab on the scene page. The image page's tab bar is Stash's own, so the tab is
  // drawn into it from inside the Details panel: the link in the bar and the pane beside the other panes. Stash's
  // Tab.Pane hides its tab container from what's inside it, so the link asks the bar for its select function (the
  // nearest function a React context provider above the bar holds), which switches the open tab as Stash's own
  // links do. Without it (Stash changed), Identify Performer stays under the details.
  const IMAGE_TAB = "image-stashnet-id-panel";
  function tabSelect(nav) {
    const key = Object.keys(nav).find((name) => name.startsWith("__reactFiber$"));
    for (let fiber = key && nav[key]; fiber; fiber = fiber.return) {
      if (fiber.tag === 10 && typeof fiber.memoizedProps?.value === "function") return fiber.memoizedProps.value;
    }
    return null;
  }
  function ImageIdentify({ image }) {
    const on = useReady();
    const spot = React.useRef(null);
    const [bars, setBars] = React.useState(null);
    const [open, setOpen] = React.useState(false);
    React.useEffect(() => {
      const tabs = spot.current?.closest(".tab-content")?.parentElement;
      const nav = tabs?.querySelector(".nav-tabs"), content = tabs?.querySelector(".tab-content");
      const select = nav && tabSelect(nav);
      setBars(select ? { nav, content, select } : null);
      if (!select) return undefined;
      // any other tab opening closes this one
      const other = (event) => { if (!event.target.closest("[data-stashnet-tabs]")) setOpen(false); };
      nav.addEventListener("click", other);
      return () => nav.removeEventListener("click", other);
    }, [on]);
    const identify = h(Identify, { type: "image", item: image });
    const { createPortal } = api.ReactDOM;
    if (!on) return null;
    if (!bars) return h("div", { className: "mt-3", ref: spot }, h("h5", null, "Identify Performer"), identify);
    return h(React.Fragment, null, h("span", { ref: spot }),
      createPortal(h("a", {
        href: "#", role: "tab", "data-stashnet-tabs": true, className: `nav-item nav-link${open ? " active" : ""}`,
        onClick: (event) => { event.preventDefault(); setOpen(true); bars.select(IMAGE_TAB, event); },
      }, "ID"), bars.nav),
      createPortal(h("div", { role: "tabpanel", className: `fade tab-pane${open ? " active show" : ""}` }, identify), bars.content));
  }
  api.patch.after("ImageDetailPanel", function (props, ...rest) {
    return h(React.Fragment, null, rest[rest.length - 1], h(ImageIdentify, { key: "stashnet-tabs", image: props.image }));
  });
})();
