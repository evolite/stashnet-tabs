// StashNet Identify: asks StashNet's identify mode who is in a scene and lists the performers with a confidence.
// Where: an extra button on every scene card (any page with scene cards: scenes, performer, studio, tag, group and
// gallery pages, the front page) and an Identify tab on the scene page. Only Stash's own components and classes:
// no CSS file. Needs the StashNet plugin.
(function () {
  "use strict";
  const api = window.PluginApi;
  if (!api?.patch || !api.libraries?.Bootstrap) return;

  const PLUGIN = "stashnetidentify";
  const React = api.React;
  const h = React.createElement;
  const { Button, ButtonGroup, Modal, Nav, Tab } = api.libraries.Bootstrap;
  const { Link } = api.libraries.ReactRouterDOM;
  const { Icon, LoadingIndicator } = api.components;
  const solid = api.libraries.FontAwesomeSolid;
  const ICON = solid.faUserCheck || solid.faUserTag || solid.faIdCard;
  const TAB = "scene-identify-panel";

  // Stash's own GraphQL client, so the call goes the way Stash's do
  const apollo = api.utils.StashService.getClient();
  const parsed = new Map();
  const run = (query, variables) => {
    if (!parsed.has(query)) parsed.set(query, api.libraries.Apollo.gql(query));
    return apollo.mutate({ mutation: parsed.get(query), variables, fetchPolicy: "no-cache" }).then((result) => result.data);
  };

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
    index_empty: ["StashNet has indexed nothing yet. Run Update search index on the StashNet page.", "features/similar/"],
    nothing_liked: ["Nothing rated, O-counted or hearted is in StashNet's search index yet.", "features/similar/#for-you"],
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

  // StashNet is asked at most once per scene in ten minutes; a problem or a failure isn't kept
  const KEEP_MS = 10 * 60 * 1000, KEEP_MAX = 50;
  const answers = new Map();
  function identify(sceneId) {
    const kept = answers.get(sceneId);
    if (kept && Date.now() - kept.at < KEEP_MS) return kept.asked;
    const asked = stashnet.ask({ mode: "identify", item: { type: "scene", id: sceneId } });
    answers.set(sceneId, { at: Date.now(), asked });
    if (answers.size > KEEP_MAX) answers.delete(answers.keys().next().value);
    asked.then((answer) => { if (answer.problem) answers.delete(sceneId); }, () => answers.delete(sceneId));
    return asked;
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

  let versionAsked = null;
  const version = () => versionAsked || (versionAsked = apollo.query({ query: api.libraries.Apollo.gql("{ plugins { id version } }"), fetchPolicy: "no-cache" })
    .then((result) => result.data.plugins.find((plugin) => plugin.id === PLUGIN)?.version, () => null));
  function Version() {
    const [shown, setShown] = React.useState(null);
    React.useEffect(() => { version().then(setShown); }, []);
    return shown ? h("small", { className: "text-muted" }, `StashNet Identify ${shown}`) : null;
  }

  function Problem({ problem, failed }) {
    if (failed) {
      return h("p", { className: "text-warning" }, "StashNet didn't answer. Is the StashNet plugin installed and enabled? You can do that in ",
        h(Link, { to: "/settings?tab=plugins" }, "Settings → Plugins"), ".");
    }
    const { text, docs } = stashNetProblem(problem);
    return h("p", { className: "text-warning" }, text, docs && h(React.Fragment, null, " ", h("a", { href: docs, target: "_blank", rel: "noreferrer" }, "How to fix this")));
  }

  function PerformerRow({ match, onScene, intl }) {
    const name = match.local
      ? h(Link, { to: `/performers/${match.id}` }, match.name)
      : h("span", null, match.name, " ", h("span", { className: "text-muted" }, "(not in Stash)"));
    return h("li", { className: "d-flex justify-content-between align-items-center mb-2" },
      h("span", null, name, match.disambiguation && h("span", { className: "text-muted" }, ` (${match.disambiguation})`), onScene && h("span", { className: "text-muted" }, " · already on this scene")),
      h("span", { title: "How closely the face matches" }, intl.formatNumber(match.score, { style: "percent", maximumFractionDigits: 0 })));
  }

  // idle: a button; then the asking; then the performers with their confidence. `auto` asks at once.
  function Identify({ scene, auto }) {
    const intl = api.libraries.Intl.useIntl();
    const [state, setState] = React.useState(auto ? { loading: true } : {});
    const ask = React.useCallback(() => {
      setState({ loading: true });
      identify(scene.id).then((answer) => setState({ answer }), () => setState({ failed: true }));
    }, [scene.id]);
    React.useEffect(() => { if (auto) ask(); }, [auto, ask]);
    React.useEffect(() => { if (!auto) setState({}); }, [auto, scene.id]);

    const onScene = new Set((scene.performers || []).map((performer) => performer.id));
    const matches = state.answer && !state.answer.problem ? performersOf(state.answer) : [];
    let body;
    if (state.loading) body = h(LoadingIndicator, { message: "StashNet is looking at the scene…" });
    else if (state.failed || state.answer?.problem) body = h(Problem, { problem: state.answer?.problem, failed: state.failed });
    else if (state.answer) {
      body = matches.length
        ? h("ul", { className: "list-unstyled mb-0" }, matches.map((match) => h(PerformerRow, { key: match.id, match, onScene: onScene.has(match.id), intl })))
        : h("p", null, "StashNet found nobody it knows in this scene.");
    } else body = h(Button, { variant: "secondary", onClick: ask }, "Identify performers with StashNet");
    return h("div", null, body, h("div", { className: "mt-3" }, h(Version)));
  }

  function CardButton({ scene }) {
    const on = useReady();
    const [open, setOpen] = React.useState(false);
    if (!on) return null;
    return h(React.Fragment, null,
      h(Button, { className: "minimal", title: "Identify performers (StashNet)", onClick: () => setOpen(true) }, h(Icon, { icon: ICON })),
      open && h(Modal, { show: true, centered: true, onHide: () => setOpen(false) },
        h(Modal.Header, { closeButton: true }, h(Modal.Title, null, scene.title || (scene.files?.[0]?.path || "").split(/[\\/]/).pop() || `Scene ${scene.id}`)),
        h(Modal.Body, null, h(Identify, { scene, auto: true }))));
  }

  // Stash's scene card shows its button row only when the scene has tags, performers and so on, which a scene nobody
  // identified yet hasn't: add the row then, and otherwise the button to the existing one
  api.patch.after("SceneCard.Popovers", function (props, ...rest) {
    const result = rest[rest.length - 1];  // React passes a second argument to components: the answer comes last
    if (props.compact) return result;
    const button = h(CardButton, { key: "stashnetidentify", scene: props.scene });
    const parts = result?.props?.children?.props?.children;
    const at = Array.isArray(parts) ? parts.findIndex((part) => part?.props?.className === "card-popovers") : -1;
    if (at < 0) return h(React.Fragment, null, h("hr"), h(ButtonGroup, { className: "card-popovers" }, button));
    const group = parts[at];
    const grown = React.cloneElement(group, null, ...React.Children.toArray(group.props.children), button);
    return h(React.Fragment, null, h(React.Fragment, null, ...parts.map((part, i) => (i === at ? grown : part))));
  });

  function TabLink() {
    return useReady() ? h(Nav.Item, null, h(Nav.Link, { eventKey: TAB }, "Identify")) : null;
  }
  function TabPane({ scene }) {
    return useReady() ? h(Tab.Pane, { eventKey: TAB }, h(Identify, { scene })) : null;
  }
  api.patch.before("ScenePage.Tabs", function (props) {
    return [{ ...props, children: h(React.Fragment, null, props.children, h(TabLink, { key: "stashnetidentify" })) }];
  });
  api.patch.before("ScenePage.TabContent", function (props) {
    return [{ ...props, children: h(React.Fragment, null, props.children, h(TabPane, { key: "stashnetidentify", scene: props.scene })) }];
  });
})();
