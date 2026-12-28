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

  // The same question StashGifs' Who's this? asks: the frame on screen (counts double) and the item with the time it
  // is at, so StashNet also reads the 12 seconds around it. A picture sends itself; a clip or scene its playhead too.
  function identify(type, id) {
    const { at, image } = frameOnScreen();
    const args = { mode: "identify", item: { type, id, ...(at !== undefined && { at }) }, ...(image && { image }) };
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
    const adding = match.local ? `Add to ${type}` : `Create and add to ${type}`;
    const label = onItem ? `On this ${type}` : adding;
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
    const words = state.answer || state.failed ? "Check this frame again" : "Identify Performer";
    const button = state.loading ? null : h(Button, { variant: "secondary", className: "mr-2", onClick: ask }, words);
    return h("div", null, body, h("div", { className: "mt-3" }, button));
  }

  const KEEP_MS = 10 * 60 * 1000;
  const KEEP_MOST = 50;
  const answers = new Map();  // the question as text -> { at, asked }

  // StashNet's answer to a question ({mode, ...}), asked once and kept a while
  function askStashNet(question) {
    const key = JSON.stringify(question);
    const kept = answers.get(key);
    if (kept && Date.now() - kept.at < KEEP_MS) return kept.asked;
    const asked = stashnet.ask(question)
      .catch((error) => stashnet.health().then((health) => {
        if (stashnet.can(health, question.mode)) throw error;
        return { problem: "too_old" };
      }, () => ({ problem: "missing" })))
      .catch((error) => { console.error("[StashNet Tabs]", error); return { problem: "failed" }; })
      .then((answer) => {
        if (!answer || answer.problem) answers.delete(key);
        return answer || { problem: "failed" };
      });
    answers.delete(key);
    answers.set(key, { at: Date.now(), asked });
    if (answers.size > KEEP_MOST) answers.delete(answers.keys().next().value);
    return asked;
  }

  // What StashNet can't tell by face it may still tell by profile: { answer, problem: why not by face }. The answer
  // before stays until the next is there, and `question` is null while it isn't known yet.
  function useSimilar(question) {
    const [found, setFound] = useState(null);
    const asked = question && JSON.stringify(question);
    useEffect(() => {
      if (!asked) return undefined;
      let live = true;
      const wanted = JSON.parse(asked);
      askStashNet({ mode: "performer", ...wanted }).then(async (answer) => {
        const byFace = wanted.traits.includes("face");
        if (!answer.problem || !byFace || STASHNET_STATES[answer.problem]) return { answer, problem: answer.problem };
        const byProfile = await askStashNet({ mode: "performer", ...wanted, traits: wanted.traits.filter((t) => t !== "face") });
        return { answer: byProfile, problem: answer.problem };
      }).then((next) => { if (live) setFound({ ...next, asked }); });
      return () => { live = false; };
    }, [asked]);
    return { ...found, waiting: found?.asked !== asked };
  }


  const stored = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(`${PLUGIN}-${key}`)) ?? fallback; } catch { return fallback; }
  };
  const store = (key, value) => {
    try { localStorage.setItem(`${PLUGIN}-${key}`, JSON.stringify(value)); } catch { }
  };

  // What counts, as the tags name it: all on, until someone clicks one off
  const TAGS = [["face", "Face"], ["gender", "Gender"], ["ethnicity", "Ethnicity"], ["height", "Height"], ["age", "Age"],
    ["bust", "Breast size"], ["body", "Body"], ["hair", "Hair"], ["eyes", "Eyes"], ["fake", "Fake/natural"]];
  const FACTS = ["gender", "ethnicity", "height", "age", "bust"];  // have to match; the others rank who does

  // the question for StashNet with the tags in `off` not counting: gender is asked as genders, the rest are traits
  function question({ id, gender }, off, limit) {
    const on = TAGS.map(([key]) => key).filter((key) => !off.includes(key));
    return { item: { type: "performer", id }, limit, genders: gender && on.includes("gender") ? [gender] : [],
      traits: on.filter((key) => key !== "gender") };
  }

  const percent = (match) => `${Math.round(match * 100)}%`;
  const estimated = (pictures) => {
    if (!pictures) return "estimated";
    const noun = pictures === 1 ? "picture" : "pictures";
    return `estimated from ${pictures} ${noun}`;
  };

  function apartWords(apart, unit, more, less) {
    const n = Math.round(Math.abs(apart));
    if (!n) return "";
    const way = apart > 0 ? more : less;
    return `${n} ${unit(n)} ${way}`;
  }

  // "height matches (94%, 5 cm taller)": how well, then what else there is to say
  const matches = (what, match, ...more) => `${what} (${[percent(match), ...more.filter(Boolean)].join(", ")})`;

  // one reason of StashNet's answer, in words; a trait that has to be the same is just the same
  const REASONS = {
    face: ({ match }) => matches("face matches", match),
    ethnicity: () => "same ethnicity",
    height: ({ apart, match }) => matches("height matches", match, apartWords(apart, () => "cm", "taller", "shorter")),
    age: ({ apart, match }) => matches("age matches", match, apartWords(apart, (n) => (n === 1 ? "year" : "years"), "older", "younger")),
    bust: ({ match, guessed, pictures }) => matches("cup size matches", match, guessed && estimated(pictures)),
    body: ({ match }) => matches("body matches", match),
    hair: () => "same hair",
    eyes: () => "same eyes",
    fake: ({ value }) => `${value} too`,
  };

  const LEAST = 0.5;  // a trait matched less well than this isn't worth naming; the face always is: it's why they're here

  // a newer StashNet's reason that isn't known here is left out, and so is one that hardly matches
  function sentence(why) {
    const text = why.filter((reason) => reason.trait === "face" || (reason.match ?? LEAST) >= LEAST)
      .flatMap((reason) => REASONS[reason.trait]?.(reason) ?? []).join(" · ");
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

  // breast size, US then international: "34DD (EU 75E), 36-24-35" from measurements,
  // "DD cup (EU E), estimated from 2 pictures" from a guess; the EU size only where it reads differently
  function bustWords(bust, body) {
    const eu = bust.eu && bust.eu !== bust.us ? ` (EU ${bust.eu})` : "";
    if (bust.guessed) return `${bust.us} cup${eu}, ${estimated(bust.pictures)}`;
    const sizes = body ? `, ${body.map(Math.round).join("-")}` : "";
    return `${bust.us}${eu}${sizes}`;
  }

  // StashNet's facts of the performer asked about, in words, every one it knows:
  // "Caucasian · 26 years old · 165 cm · D cup, estimated from 2 pictures · brunette hair · blue eyes · natural breasts"
  function factsLine({ ethnicity, age, height, bust, body, hair, eyes, fake } = {}) {
    return [ethnicity && capital(ethnicity), age && `${age} years old`, height && `${height} cm`,
      bust ? bustWords(bust, body) : body && `${body.map(Math.round).join("-")}`,
      hair && `${hair} hair`, eyes && `${eyes} eyes`, fake && `${fake} breasts`]
      .filter(Boolean).join(" · ");
  }

  // who to show of StashNet's answer, in its order: never those you said aren't the same type (0); those you said are
  // (1) even past the first `most`, when StashNet answers them
  function choose(people, said, most) {
    return people.filter((p) => said[p.id] !== 0).filter((p, i) => i < most || said[p.id] === 1);
  }

  // Your own say on a pair: 1 they're the same type, 0 they aren't. Kept as one JSON text in the plugin's settings in
  // Stash, {"107|134": 1}, so every browser has it and the library isn't touched.
  const JUDGED = gql(`query StashNetTabsJudged { configuration { plugins(include: ["${PLUGIN}"]) } }`);
  const JUDGE = gql(`mutation StashNetTabsJudge($input: Map!) { configurePlugin(plugin_id: "${PLUGIN}", input: $input) }`);
  const judging = { pairs: null, listeners: new Set(), last: Promise.resolve() };

  // the same key whichever way round: the smaller id first
  const pairKey = (a, b) => [String(a), String(b)].sort((x, y) => x.length - y.length || (x < y ? -1 : 1)).join("|");

  const tellJudged = (pairs) => {
    judging.pairs = pairs;
    judging.listeners.forEach((listener) => listener(pairs));
  };
  const readJudged = (client) => client.query({ query: JUDGED, fetchPolicy: "network-only" })
    .then(({ data }) => data.configuration.plugins?.[PLUGIN] || {});
  function pairsIn(settings) {
    if (!settings.judged) return {};
    return JSON.parse(settings.judged);  // a text that doesn't read fails the save, rather than losing what it held
  }

  // the pair with `value` (1, 0, or null for no say), without changing `pairs`
  function withPair(pairs, key, value) {
    const rest = { ...pairs };
    delete rest[key];
    return value === null ? rest : { ...rest, [key]: value };
  }

  // shown at once, saved one after another: each save reads what's there first, as another browser may have added some
  function judge(client, key, value) {
    const before = judging.pairs?.[key] ?? null;
    tellJudged(withPair(judging.pairs || {}, key, value));
    const save = async () => {
      const settings = await readJudged(client);
      const pairs = withPair(pairsIn(settings), key, value);
      await client.mutate({ mutation: JUDGE, variables: { input: { ...settings, judged: JSON.stringify(pairs) } } });
    };
    const saved = judging.last.then(save).catch((error) => {
      tellJudged(withPair(judging.pairs, key, before));
      throw error;
    });
    judging.last = saved.catch(() => {});
    return saved;
  }

  // { said: {other id: 1 or 0}, say(other, value) } of one performer; said is {} until the says are read
  function useJudged(id) {
    const client = useApolloClient();
    const toast = api.hooks.useToast();
    const [pairs, setPairs] = useState(judging.pairs);
    useEffect(() => {
      judging.listeners.add(setPairs);
      if (!judging.pairs) {
        readJudged(client).then((settings) => { if (!judging.pairs) tellJudged(pairsIn(settings)); })
          .catch((error) => { console.error("[StashNet Tabs]", error); if (!judging.pairs) tellJudged({}); });
      }
      return () => { judging.listeners.delete(setPairs); };
    }, [client]);
    const said = useMemo(() => Object.fromEntries(Object.entries(pairs || {}).flatMap(([key, value]) => {
      const [a, b] = key.split("|");
      if (a === String(id)) return [[b, value]];
      return b === String(id) ? [[a, value]] : [];
    })), [pairs, id]);
    const say = (other, value) => judge(client, pairKey(id, other), value).catch((error) => {
      console.error("[StashNet Tabs]", error);
      toast.error(new Error("Stash couldn't save that. Try again."));
    });
    return { said, say };
  }

  // the two buttons on a card: pressing the one that's on takes it back
  function Verdict({ reason }) {
    const { Icon } = api.components;
    const { FontAwesomeSolid: solid, FontAwesomeRegular: regular } = api.libraries;
    const button = (value, icon, title) => {
      const on = reason.said === value;
      return h(Button, { className: `minimal stashnet-tabs-similar-say${on ? " text-primary" : ""}`, title, "aria-label": title, "aria-pressed": on,
        onClick: () => reason.say(on ? null : value) }, h(Icon, { icon: (on ? solid : regular)[icon] }));
    };
    return h("div", { className: "stashnet-tabs-similar-verdict" },
      button(1, "faThumbsUp", "Same type"), button(0, "faThumbsDown", "Not the same type"));
  }

  // why each performer shown is there ({id: { why, same, said, say }}), for the patches below; null outside the tab
  const Reasons = React.createContext(null);

  function Why({ id }) {
    const reason = useContext(Reasons)?.[id];
    return reason ? h(React.Fragment, null, h("div", { className: "stashnet-tabs-similar-why" }, reason.why), h(Verdict, { reason })) : null;
  }

  function SamePerson({ id }) {
    return useContext(Reasons)?.[id]?.same
      ? h("span", { className: "stashnet-tabs-similar-same badge badge-warning" }, "Possibly the same person") : null;
  }

  // Stash's own performer card, with our line and badge in it
  const withOurs = (Ours) => (...args) => {
    const [{ performer }] = args;
    return h(React.Fragment, null, args.at(-1), h(Ours, { id: performer.id }));
  };
  api.patch.after("PerformerCard.Details", withOurs(Why));
  api.patch.after("PerformerCard.Overlays", withOurs(SamePerson));

  const MOST = 10;
  const STASHNET_STATES = {
    missing: ["Similar needs StashNet, which does the comparing. Install it from Settings → Plugins.", STASHNET_DOCS],
    too_old: ["Similar needs a newer StashNet. Update it in Settings → Plugins.", null],
    failed: ["StashNet couldn't compare just now. Stash's log says why.", null],
  };

  function Notice({ problem }) {
    const [text, docs] = STASHNET_STATES[problem] || Object.values(stashNetProblem(problem));
    return h("div", { className: "stashnet-tabs-similar-notice text-muted" }, text,
      docs && h(React.Fragment, null, " ", h("a", { href: docs, target: "_blank", rel: "noopener noreferrer" }, "Read more")),
      !STASHNET_STATES[problem] && h(React.Fragment, null, docs ? " · " : " ", h(Link, { to: STASHNET_PATH }, "Open StashNet")));
  }

  const rule = (key) => (FACTS.includes(key) ? "Has to match" : "The better it matches, the higher up");

  function Tags({ off, setOff, known, name }) {
    const flip = (key) => setOff(off.includes(key) ? off.filter((t) => t !== key) : [...off, key]);
    return h(ButtonGroup, { className: "stashnet-tabs-similar-tags", "aria-label": "What counts" }, TAGS.map(([key, label]) => {
      const empty = !known.includes(key);
      const on = !empty && !off.includes(key);
      const missing = `Stash has no ${["bust", "body"].includes(key) ? "measurements" : label.toLowerCase()} for ${name}`;
      return h(Button, { key, variant: on ? "primary" : "secondary", "aria-pressed": on, disabled: empty,
        title: empty ? missing : rule(key), onClick: () => flip(key) }, label);
    }));
  }

  // Stash's own performer grid with the performers found, in order. There's nothing to do with a selection here, so
  // the cards' checkboxes are hidden (stashnet-tabs.css)
  const NONE = new Set();
  function Yours({ found, nobody }) {
    const { PerformerCardGrid, LoadingIndicator } = api.components;
    const ids = found.map((p) => Number(p.id));
    const { data, previousData } = api.GQL.useFindPerformersQuery({ variables: { performer_ids: ids, filter: { per_page: -1 } }, skip: !ids.length });
    const reasons = useMemo(() => Object.fromEntries(found.map((p) => [p.id, p])), [found]);
    if (!found.length) return h("div", { className: "text-muted text-center" }, nobody);
    const full = new Map(((data || previousData)?.findPerformers.performers || []).map((p) => [p.id, p]));
    if (!full.size) return h(LoadingIndicator);
    return h(Reasons.Provider, { value: reasons }, h(PerformerCardGrid, {
      performers: found.filter((p) => full.has(p.id)).map((p) => full.get(p.id)),
      selectedIds: NONE, zoomIndex: 0, onSelectChange: () => {},
    }));
  }

  function Similar({ performer }) {
    const { LoadingIndicator } = api.components;
    const [off, setOff] = useState(() => stored("off", []));  // the tags that don't count
    const { said, say } = useJudged(performer.id);
    useEffect(() => store("off", off), [off]);

    const { answer, problem, waiting } = useSimilar(question(performer, off, MOST * 3));
    const facts = answer?.facts;
    const found = useMemo(() => {
      return choose(answer?.matches || [], said, MOST).map((p) => ({
        ...p, why: sentence(p.why), said: said[p.id], say: (value) => say(p.id, value) }));
    }, [answer, said]);

    const ready = answer && !answer.problem;
    const isKnown = (key) => {
      if (key === "face") return !problem;
      return key === "gender" ? performer.gender : !facts || key in facts;
    };
    const known = TAGS.map(([key]) => key).filter(isKnown);
    const bare = ready && facts && (problem || off.includes("face")) && !Object.keys(facts).length;
    const nobody = known.every((key) => off.includes(key)) ? "Turn on a tag to compare by."
      : `Nobody in your library matches ${performer.name} on all of this. Click a tag off to look wider.`;
    return h("div", { className: "stashnet-tabs-similar" },
      h(Tags, { off, setOff, known, name: performer.name }),
      factsLine(facts ?? undefined) && h("div", { className: "stashnet-tabs-similar-facts small text-muted" }, `${performer.name}: ${factsLine(facts)}`),
      problem && h(Notice, { problem }),
      !ready && waiting && h(LoadingIndicator),
      bare && h("div", { className: "text-muted" },
        `${performer.name} has no ethnicity, height, birthdate or measurements filled in, so there's nothing to compare. Fill in a few with Edit.`),
      ready && h("div", { className: waiting ? "stashnet-tabs-similar-waiting" : undefined, "aria-busy": waiting },
        !bare && h(Yours, { found, nobody })));
  }

  // Stash has no slot for a performer tab, so its tab bar is rendered as it is and gets one more Tab. `original` is
  // Stash's own tabs component: called here, its hooks are this component's, always the same ones. The bar keeps its
  // own props, so another plugin looking for it the same way still finds it.
  const SIMILAR = "stashnet-tabs-similar";
  function TabsWithOurs({ stashnetTabsBar: original, ...given }) {
    const [openFor, setOpenFor] = useState(null);
    const tabs = original(given);
    if (!React.isValidElement(tabs) || typeof tabs.props.onSelect !== "function") return tabs;
    // another tab opening by a keyboard shortcut closes ours too
    const here = `${given.performer.id} ${tabs.props.activeKey}`;
    const open = openFor === here;
    const select = (key, event) => {
      setOpenFor(key === SIMILAR ? here : null);
      if (key !== SIMILAR) tabs.props.onSelect(key, event);
    };
    return React.cloneElement(tabs, { activeKey: open ? SIMILAR : tabs.props.activeKey, onSelect: select },
      ...React.Children.toArray(tabs.props.children),
      h(Tab, { key: SIMILAR, eventKey: SIMILAR, title: "Similar" }, h(Similar, { key: given.performer.id, performer: given.performer })));
  }

  const isTabs = ({ type, props }) => typeof type === "function" && !type.prototype?.isReactComponent
    && Boolean(props.performer) && "tabKey" in props && "abbreviateCounter" in props;

  // the page as Stash made it, with its tabs swapped for ours; the same node when they aren't in it
  function swapTabs(node) {
    if (Array.isArray(node)) {
      const next = node.map(swapTabs);
      return next.some((child, i) => child !== node[i]) ? next : node;
    }
    if (!React.isValidElement(node)) return node;
    if (isTabs(node)) return h(TabsWithOurs, { ...node.props, stashnetTabsBar: node.type });
    const next = swapTabs(node.props.children);
    if (next === node.props.children) return node;
    return Array.isArray(next) ? React.cloneElement(node, undefined, ...next) : React.cloneElement(node, undefined, next);
  }
  api.patch.after("PerformerPage", (...args) => swapTabs(args.at(-1)));
  // A scene's Similar is a mix of how alike two scenes look (StashNet, the average of their frames) and what Stash
  // knows of both: shared tags count most, a rare tag more than a common one, then shared performers and the studio.
  // No React and no Stash, so tests run it on its own.
  const WEIGHTS = { look: 0.6, tags: 0.25, performers: 0.1, studio: 0.05 };

  // { tags: {id: how much it says}, performers: [id], studio } of a scene as Stash answers it, plus a marker's tags
  function factsOf(scene, more = []) {
    const tags = {};
    for (const tag of [...(scene?.tags || []), ...more]) tags[tag.id] = 1 / Math.log(2 + (tag.scene_count || 0));
    return { tags, performers: (scene?.performers || []).map((one) => one.id), studio: scene?.studio?.id ?? null };
  }

  // of two {id: weight}, the weight they share out of the weight either has, 0 to 1
  function overlap(a, b) {
    let both = 0, either = 0;
    for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (id in a && id in b) both += a[id];
      either += a[id] ?? b[id];
    }
    return either ? both / either : 0;
  }
  const even = (ids) => Object.fromEntries(ids.map((id) => [id, 1]));

  // `found` ([{score, facts, ...}], StashNet's scores) best first by the mix, each with what it `shared` with `own`.
  // Looks are spread over 0 to 1 across what was found, as StashNet's scores sit close together
  function rankByFacts(found, own) {
    const scores = found.map((one) => one.score);
    const low = Math.min(...scores), spread = Math.max(...scores) - low;
    return found.map((one) => {
      const shared = {
        tags: Object.keys(one.facts.tags).filter((id) => id in own.tags).length,
        performers: one.facts.performers.filter((id) => own.performers.includes(id)).length,
        studio: own.studio !== null && one.facts.studio === own.studio,
      };
      const look = spread ? (one.score - low) / spread : 1;
      const mix = WEIGHTS.look * look
        + WEIGHTS.tags * overlap(own.tags, one.facts.tags)
        + WEIGHTS.performers * overlap(even(own.performers), even(one.facts.performers))
        + WEIGHTS.studio * Number(shared.studio);
      return { ...one, shared, mix };
    }).sort((a, b) => b.mix - a.mix);
  }

  const counted = (n, noun) => (n > 1 ? `${n} shared ${noun}s` : `shared ${noun}`);
  // "3 shared tags · shared performer · same studio"
  function sharedWords({ tags, performers, studio }) {
    return [tags > 0 && counted(tags, "tag"), performers > 0 && counted(performers, "performer"), studio && "same studio"]
      .filter(Boolean).join(" · ");
  }

  // The Similar tab of a scene or image: what StashNet's similar mode finds, in Stash's own cards. A scene has three:
  // the scenes and the markers like it as a whole, their look mixed with their facts (similar-rank.js), and the scenes
  // with a moment like the frame on screen.
  const SCENE_SIMILAR = "scene-stashnet-similar-panel";
  const IMAGE_SIMILAR = "image-stashnet-similar-panel";
  const SHOWN = 10;
  const LOOKS = 150;  // how many that look alike are then compared by their facts

  // the line on each card: { id: {at, shared} } of the scenes shown, { id: words } of the markers; null outside the tab
  const SceneLines = React.createContext(null);
  const MarkerLines = React.createContext(null);
  const clock = (seconds) => new Date(seconds * 1000).toISOString().slice(11, 19).replace(/^00:0?/, "");
  // in the tab, what it found; in a visual search, the moment that matched
  function SceneLine({ id }) {
    const inTab = useContext(SceneLines);
    const line = inTab ? inTab[id] : visualOn() && { at: found.get(String(id)) };
    if (!line) return null;
    const facts = line.shared && sharedWords(line.shared);
    const moment = inTab ? "Alike" : "Matches";
    return h("div", { className: "stashnet-tabs-similar-why" }, facts && h("div", null, facts),
      line.at ? h(Link, { to: `/scenes/${id}?t=${Math.floor(line.at)}` }, `${moment} at ${clock(line.at)}`) : null);
  }
  function MarkerLine({ id }) {
    const facts = useContext(MarkerLines)?.[id];
    return facts ? h("div", { className: "stashnet-tabs-similar-why" }, facts) : null;
  }
  api.patch.after("SceneCard.Details", (...args) => h(React.Fragment, null, args.at(-1), h(SceneLine, { id: args[0].scene.id })));
  api.patch.after("SceneMarkerCard.Details", (...args) => h(React.Fragment, null, args.at(-1), h(MarkerLine, { id: args[0].marker.id })));

  // Stash's own marker fragment, so its marker cards get what they get on the Markers page; Stash's generated query
  // can't ask by id
  const FIND_MARKERS = gql`
    query StashNetTabsMarkers($ids: [ID!]) {
      findSceneMarkers(ids: $ids, filter: { per_page: -1 }) { scene_markers { ...SceneMarkerData } }
    }
    ${api.GQL.SceneMarkerDataFragmentDoc}
  `;
  const FIND_FACTS = gql`
    query StashNetTabsFacts($ids: [Int!]) {
      findScenes(scene_ids: $ids, filter: { per_page: -1 }) {
        scenes { id studio { id } performers { id } tags { id scene_count } }
      }
    }
  `;
  const read = (query, ids) => apollo.query({ query, variables: { ids }, fetchPolicy: "no-cache" }).then((result) => result.data);

  const scenesById = async (ids) => new Map((await read(FIND_FACTS, [...new Set(ids.map(Number))])).findScenes.scenes
    .map((scene) => [String(scene.id), scene]));

  // StashNet's look-alikes of an item; `more` as similar takes it (average, the frame's image)
  const lookAlikes = (type, id, kind, limit, more) => askStashNet({ mode: "similar", item: { type, id }, types: [kind], limit, ...more });
  const notSelf = (self) => (one) => String(one.id) !== String(self);

  // the scenes like this one as a whole: { problem } or { ids, lines }
  async function alikeScenes(self) {
    const answer = await lookAlikes("scene", self, "scene", LOOKS, { average: true });
    if (answer.problem) return answer;
    const others = answer.results.filter(notSelf(self));
    const facts = await scenesById([self, ...others.map((one) => one.id)]);
    const found = others.filter((one) => facts.has(String(one.id)))
      .map((one) => ({ id: one.id, at: one.at, score: one.score, facts: factsOf(facts.get(String(one.id))) }));
    const best = rankByFacts(found, factsOf(facts.get(String(self)))).slice(0, SHOWN);
    return { ids: best.map((one) => Number(one.id)), lines: Object.fromEntries(best.map((one) => [one.id, { at: one.at, shared: one.shared }])) };
  }

  // the markers of other scenes like this scene as a whole: { problem } or { markers, lines }
  async function alikeMarkers(self) {
    const answer = await lookAlikes("scene", self, "marker", LOOKS, { average: true });
    if (answer.problem) return answer;
    const markerIds = answer.results.map((one) => String(one.id));
    const found = markerIds.length ? (await read(FIND_MARKERS, markerIds)).findSceneMarkers.scene_markers : [];
    const byId = new Map(found.map((marker) => [String(marker.id), marker]));
    const facts = await scenesById([self, ...found.map((marker) => marker.scene.id)]);
    const others = answer.results.flatMap((one) => {
      const marker = byId.get(String(one.id));
      if (!marker || String(marker.scene.id) === String(self)) return [];
      const tags = [marker.primary_tag, ...marker.tags].filter(Boolean);
      return [{ marker, score: one.score, facts: factsOf(facts.get(String(marker.scene.id)), tags) }];
    });
    const best = rankByFacts(others, factsOf(facts.get(String(self)))).slice(0, SHOWN);
    return { markers: best.map((one) => one.marker), lines: Object.fromEntries(best.map((one) => [one.marker.id, sharedWords(one.shared)])) };
  }

  // the scenes with a moment that looks like the frame, on looks alone: { problem } or { ids, lines }
  async function alikeFrame(self, image) {
    const answer = await lookAlikes("scene", self, "scene", SHOWN, { image });
    if (answer.problem) return answer;
    const best = answer.results.filter(notSelf(self));
    return { ids: best.map((one) => Number(one.id)), lines: Object.fromEntries(best.map((one) => [one.id, { at: one.at }])) };
  }

  async function alikeImages(self) {
    const answer = await lookAlikes("image", self, "image", SHOWN, {});
    return answer.problem ? answer : { ids: answer.results.filter(notSelf(self)).map((one) => Number(one.id)) };
  }

  const NO_SELECTION = new Set();
  const inOrder = (ids, found) => {
    const byId = new Map(found.map((one) => [Number(one.id), one]));
    return ids.map((id) => byId.get(Number(id))).filter(Boolean);
  };
  const gridOf = (Grid, props) => h(Grid, { ...props, selectedIds: NO_SELECTION, zoomIndex: 0, onSelectChange: () => {} });

  function SceneCards({ ids }) {
    const { data, previousData } = api.GQL.useFindScenesQuery({ variables: { scene_ids: ids, filter: { per_page: -1 } } });
    const found = (data || previousData)?.findScenes.scenes;
    return found ? gridOf(api.components.SceneCardGrid, { scenes: inOrder(ids, found) }) : h(api.components.LoadingIndicator);
  }

  function ImageResults({ ids }) {
    const { data, previousData } = api.GQL.useFindImagesQuery({ variables: { image_ids: ids, filter: { per_page: -1 } } });
    const images = inOrder(ids, (data || previousData)?.findImages.images || []);
    const lightbox = api.hooks.useLightbox({ images, showNavigation: false });
    if (!images.length) return h(api.components.LoadingIndicator);
    const onPreview = (index, event) => {
      event.preventDefault();
      lightbox({ initialIndex: index });
    };
    return gridOf(api.components.ImageCardGrid, { images, onPreview });
  }

  // what `ask` finds, drawn by `draw` once it's there; asked again when `key` changes
  function Found({ ask, askKey, nothing, draw }) {
    const [answer, setAnswer] = useState(null);
    useEffect(() => {
      let live = true;
      setAnswer(null);
      const show = (next) => { if (live) setAnswer(next); };
      ask().then(show, (error) => {
        console.error("[StashNet Tabs]", error);
        show({ problem: "failed" });
      });
      return () => { live = false; };
    }, [askKey]);
    if (!answer) return h(api.components.LoadingIndicator);
    if (answer.problem) return h(Notice, { problem: answer.problem });
    if (!(answer.ids || answer.markers).length) return h("div", { className: "text-muted text-center" }, nothing);
    return draw(answer);
  }

  const sceneCards = ({ ids, lines }) => h(SceneLines.Provider, { value: lines }, h(SceneCards, { ids }));
  const markerCards = ({ markers, lines }) => h(MarkerLines.Provider, { value: lines }, gridOf(api.components.SceneMarkerCardGrid, { markers }));

  function FrameResults({ id }) {
    const [frame, setFrame] = useState(frameOnScreen);
    return h(React.Fragment, null,
      h("div", { className: "text-center mb-3" },
        h(Button, { variant: "secondary", onClick: () => setFrame(frameOnScreen()) }, "Compare the frame on screen now")),
      frame.image
        ? h(Found, { askKey: frame.image, ask: () => alikeFrame(id, frame.image), nothing: "No other scene has a moment like this one.", draw: sceneCards })
        : h("div", { className: "text-muted text-center" }, "Play the scene, then compare the frame on screen."));
  }

  function SceneSimilar({ id }) {
    const { Tabs } = api.libraries.Bootstrap;
    const pane = (key, title, content) => h(Tab, { eventKey: key, title }, h("div", { className: "pt-3" }, content));
    return h(Tabs, { id: "stashnet-tabs-scene-similar", defaultActiveKey: "scenes", mountOnEnter: true, className: "justify-content-center" },
      pane("scenes", "Scenes", h(Found, { askKey: id, ask: () => alikeScenes(id), nothing: "No other scene is like this one.", draw: sceneCards })),
      pane("markers", "Markers", h(Found, { askKey: id, ask: () => alikeMarkers(id), nothing: "No marker is like this scene.", draw: markerCards })),
      pane("frame", "Frame", h(FrameResults, { id })));
  }

  function SimilarMedia({ type, item }) {
    const [wanted] = useState(() => (type === "scene"
      ? [api.loadableComponents.SceneList, api.loadableComponents.SceneMarkerList] : [api.loadableComponents.Images]));
    const loading = api.hooks.useLoadComponents(wanted);
    let body;
    if (loading) body = h(api.components.LoadingIndicator);
    else if (type === "scene") body = h(SceneSimilar, { id: item.id });
    else body = h(Found, { askKey: item.id, ask: () => alikeImages(item.id), nothing: "No other image looks like this one.", draw: (answer) => h(ImageResults, { ids: answer.ids }) });
    return h("div", { className: "stashnet-tabs-similar" }, body);
  }

  // Visual search in Stash's own search box, on the scene, image and marker lists. With "Looks" picked, the list
  // query Stash sends is answered with what StashNet finds for the words, best match first, narrowed by whatever
  // filters are set. Stash draws the rest as always: its cards, views, count, pages and totals.
  const VISUAL = "#stashnet-visual";  // the mode is kept in the address, so Back and bookmarks keep it
  const visualOn = () => window.location.hash === VISUAL;
  const HITS = 500;  // StashNet's limit for one search
  const LISTS = {
    FindScenes: { type: "scene", field: "findScenes", rows: "scenes", filter: "scene_filter", ids: "scene_ids", input: "SceneFilterType", totals: "duration filesize" },
    FindImages: { type: "image", field: "findImages", rows: "images", filter: "image_filter", ids: "image_ids", input: "ImageFilterType" },
    FindImagesMetadata: { type: "image", field: "findImages", rows: null, filter: "image_filter", ids: "image_ids", input: "ImageFilterType" },
    FindSceneMarkers: { type: "marker", field: "findSceneMarkers", rows: "scene_markers", filter: "scene_marker_filter", input: "SceneMarkerFilterType" },
  };

  const found = new Map();  // scene id → the second that matched, for the line on its card
  const trouble = { problem: null, listeners: new Set() };
  const tell = (problem) => {
    trouble.problem = problem;
    trouble.listeners.forEach((listener) => listener(problem));
  };

  const ask = (query, variables) => apollo.query({ query: gqlOf(query), variables, fetchPolicy: "no-cache" }).then((result) => result.data);

  // the ids of `list` that pass the filters set in Stash, as a Set; null when none are set
  async function allowed(list, filter) {
    if (!filter || !Object.keys(filter).length) return null;
    const data = await ask(`query StashNetTabsAllowed($filter: ${list.input}) {
      ${list.field}(${list.filter}: $filter, filter: { per_page: -1 }) { ${list.rows || "images"} { id } }
    }`, { filter });
    return new Set(data[list.field][list.rows || "images"].map((row) => String(row.id)));
  }

  // StashNet's matches for the words, best first, that pass the filters
  async function hitsFor(list, variables) {
    const answer = await askStashNet({ mode: "search", text: variables.filter.q, types: [list.type], limit: HITS });
    tell(answer.problem);
    if (answer.problem) return [];
    const pass = await allowed(list, variables[list.filter]);
    const hits = answer.results.filter((hit) => !pass || pass.has(String(hit.id)));
    if (list.type === "scene") hits.forEach((hit) => found.set(String(hit.id), hit.at));
    return hits.map((hit) => String(hit.id));
  }

  const inRank = (ids, rows) => {
    const byId = new Map(rows.map((row) => [String(row.id), row]));
    return ids.map((id) => byId.get(id)).filter(Boolean);
  };

  // Stash's marker query can't ask by id, so the markers are fetched here and handed back in its shape
  async function markerPage(ids, count) {
    const rows = ids.length ? (await read(FIND_MARKERS, ids)).findSceneMarkers.scene_markers : [];
    return { findSceneMarkers: { __typename: "FindSceneMarkersResultType", count, scene_markers: inRank(ids, rows) } };
  }

  // how to answer one of Stash's list queries: { data } ready to hand back, or { variables } to send on and `shape`
  // to make of the reply
  async function plan(list, variables) {
    const ids = await hitsFor(list, variables);
    const { page = 1, per_page: size = 40 } = variables.filter;
    const shown = size < 0 ? ids : ids.slice((page - 1) * size, page * size);
    if (list.type === "marker") return { data: await markerPage(shown, ids.length) };
    // words nothing can match: Stash answers an empty list in its own shape
    if (!ids.length) return { variables: { filter: { ...variables.filter, q: "\"stashnet tabs: no match\"" } }, shape: (reply) => reply };
    // Stash's totals are of everything found, not only of this page
    const totals = list.totals && await ask(`query StashNetTabsTotals($ids: [Int!]) {
      ${list.field}(${list.ids}: $ids, filter: { per_page: -1 }) { ${list.totals} }
    }`, { ids: ids.map(Number) });
    const asked = list.rows ? shown : ids;
    return {
      variables: { filter: { per_page: -1 }, [list.ids]: (asked.length ? asked : ids.slice(0, 1)).map(Number) },
      shape: (reply) => {
        const got = reply.data?.[list.field];
        if (!got) return reply;
        const rows = list.rows ? { [list.rows]: inRank(shown, got[list.rows]) } : {};
        return { ...reply, data: { ...reply.data, [list.field]: { ...got, ...totals?.[list.field], ...rows, ...("count" in got && { count: ids.length }) } } };
      },
    };
  }

  // Stash's client sends every query through its links; ours goes first and passes everything else on untouched, so
  // other plugins' links and queries are as before
  const { ApolloLink, Observable } = api.libraries.Apollo;
  apollo.setLink(new ApolloLink((operation, forward) => {
    const list = LISTS[operation.operationName];
    const { variables } = operation;
    if (!list || !visualOn() || !variables.filter?.q || variables[list.ids]) return forward(operation);
    return new Observable((observer) => {
      let subscription, closed = false;
      const send = (next) => {
        if (closed) return;
        if (next.data) {
          observer.next({ data: next.data });
          observer.complete();
          return;
        }
        operation.variables = next.variables;
        subscription = forward(operation).map(next.shape).subscribe(observer);
      };
      plan(list, variables).then(send, (error) => observer.error(error));
      return () => {
        closed = true;
        subscription?.unsubscribe();
      };
    });
  }).concat(apollo.link));

  // Stash keeps list answers by what was asked, which is the same for words and looks: when the mode changes, drop
  // them and have the lists on screen ask again
  let wasVisual = visualOn();
  api.Event.addEventListener("stash:location", () => {
    if (visualOn() === wasVisual) return;
    wasVisual = visualOn();
    for (const fieldName of ["findScenes", "findImages", "findSceneMarkers"]) apollo.cache.evict({ id: "ROOT_QUERY", fieldName });
    apollo.cache.gc();
    apollo.refetchQueries({ include: Object.keys(LISTS) }).catch((error) => console.error("[StashNet Tabs]", error));
  });

  function SearchMode({ filter }) {
    const on = useReady("search");
    const history = api.libraries.ReactRouterDOM.useHistory();
    const location = api.libraries.ReactRouterDOM.useLocation();
    const [problem, setProblem] = useState(trouble.problem);
    useEffect(() => {
      trouble.listeners.add(setProblem);
      setProblem(trouble.problem);
      return () => { trouble.listeners.delete(setProblem); };
    }, []);
    if (!on || !filter.searchTerm) return null;
    const visual = location.hash === VISUAL;
    const pick = (hash) => history.replace({ ...history.location, hash });
    const mode = (active, label, title, hash) => h(Button, { size: "sm", variant: active ? "primary" : "secondary", "aria-pressed": active, title,
      onClick: () => pick(hash) }, label);
    return h("div", { className: "stashnet-tabs-search text-center mb-2" },
      h(ButtonGroup, { "aria-label": "Search by" },
        mode(!visual, "Words", "Stash's search: titles, paths and details", ""),
        mode(visual, "Looks", "StashNet's visual search: what's in the picture, best match first", VISUAL)),
      visual && problem && h(Notice, { problem }));
  }

  // above Stash's own list, so it stays when nothing is found
  for (const name of ["SceneList", "ImageList", "SceneMarkerList"]) {
    api.patch.after(name, (...args) => h(React.Fragment, null, h(SearchMode, { key: "stashnet-tabs", filter: args[0].filter }), args.at(-1)));
  }

  // the tabs on a scene or image page: [key, title, the StashNet mode it needs, its content]
  const tabsOf = (type, item) => [
    [type === "scene" ? TAB : IMAGE_TAB, "ID", "identify", () => h(Identify, { type, item })],
    [type === "scene" ? SCENE_SIMILAR : IMAGE_SIMILAR, "Similar", "similar", () => h(SimilarMedia, { key: item.id, type, item })],
  ];

  function TabLink({ tab: [key, title, mode] }) {
    return useReady(mode) ? h(Nav.Item, null, h(Nav.Link, { eventKey: key }, title)) : null;
  }
  function TabPane({ tab: [key, , mode, content] }) {
    return useReady(mode) ? h(Tab.Pane, { eventKey: key, mountOnEnter: true }, content()) : null;
  }
  api.patch.before("ScenePage.Tabs", function (props) {
    const links = tabsOf("scene", {}).map((tab) => h(TabLink, { key: tab[0], tab }));
    return [{ ...props, children: h(React.Fragment, null, props.children, links) }];
  });
  api.patch.before("ScenePage.TabContent", function (props) {
    const panes = tabsOf("scene", props.scene).map((tab) => h(TabPane, { key: tab[0], tab }));
    return [{ ...props, children: h(React.Fragment, null, props.children, panes) }];
  });

  // Stash only lets a plugin add a tab on the scene page. The image page's tab bar is Stash's own, so the tab is
  // drawn into it from inside the Details panel: the link in the bar and the pane beside the other panes. Stash's
  // Tab.Pane hides its tab container from what's inside it, so the link asks the bar for its select function (the
  // nearest function a React context provider above the bar holds), which switches the open tab as Stash's own
  // links do. Without it (Stash changed), the image page gets no tabs.
  const IMAGE_TAB = "image-stashnet-id-panel";
  function tabSelect(nav) {
    const key = Object.keys(nav).find((name) => name.startsWith("__reactFiber$"));
    for (let fiber = key && nav[key]; fiber; fiber = fiber.return) {
      if (fiber.tag === 10 && typeof fiber.memoizedProps?.value === "function") return fiber.memoizedProps.value;
    }
    return null;
  }
  // one tab drawn into Stash's bar; its content mounts when first opened and then stays, as Stash's panes do
  function ImageTab({ tab: [key, title, mode, content], bars, open, setOpen }) {
    const on = useReady(mode);
    const [seen, setSeen] = React.useState(false);
    const { createPortal } = api.ReactDOM;
    if (!on) return null;
    const shown = open === key;
    const select = (event) => {
      event.preventDefault();
      setSeen(true);
      setOpen(key);
      bars.select(key, event);
    };
    return h(React.Fragment, null,
      createPortal(h("a", {
        href: "#", role: "tab", "data-stashnet-tabs": true, className: `nav-item nav-link${shown ? " active" : ""}`, onClick: select,
      }, title), bars.nav),
      createPortal(h("div", { role: "tabpanel", className: `fade tab-pane${shown ? " active show" : ""}` }, seen && content()), bars.content));
  }
  function ImageTabs({ image }) {
    const spot = React.useRef(null);
    const [bars, setBars] = React.useState(null);
    const [open, setOpen] = React.useState(null);
    React.useEffect(() => {
      const tabs = spot.current?.closest(".tab-content")?.parentElement;
      const nav = tabs?.querySelector(".nav-tabs"), content = tabs?.querySelector(".tab-content");
      const select = nav && tabSelect(nav);
      setBars(select ? { nav, content, select } : null);
      if (!select) return undefined;
      // any other tab opening closes ours
      const other = (event) => { if (!event.target.closest("[data-stashnet-tabs]")) setOpen(null); };
      nav.addEventListener("click", other);
      return () => nav.removeEventListener("click", other);
    }, []);
    return h(React.Fragment, null, h("span", { ref: spot }),
      bars && tabsOf("image", image).map((tab) => h(ImageTab, { key: tab[0], tab, bars, open, setOpen })));
  }
  api.patch.after("ImageDetailPanel", function (props, ...rest) {
    return h(React.Fragment, null, rest[rest.length - 1], h(ImageTabs, { key: `stashnet-tabs-${props.image.id}`, image: props.image }));
  });
})();
