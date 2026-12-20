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

