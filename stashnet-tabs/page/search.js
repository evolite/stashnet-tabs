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

