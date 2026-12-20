  // The Similar tab of a scene or image: what StashNet's similar mode finds, in Stash's own grid of scene or image
  // cards. A scene is compared as a whole, its look mixed with its facts (similar-rank.js), or by the frame on screen.
  const SCENE_SIMILAR = "scene-stashnet-similar-panel";
  const IMAGE_SIMILAR = "image-stashnet-similar-panel";
  const FOUND = 24;
  const MARKERS = 12;
  const LOOKS = 150;  // how many scenes that look alike are then compared by their facts

  // the line on each card: { id: {at, shared} } of the scenes shown, { id: words } of the markers; null outside the tab
  const SceneLines = React.createContext(null);
  const MarkerLines = React.createContext(null);
  const clock = (seconds) => new Date(seconds * 1000).toISOString().slice(11, 19).replace(/^00:0?/, "");
  function SceneLine({ id }) {
    const line = useContext(SceneLines)?.[id];
    if (!line) return null;
    const facts = sharedWords(line.shared);
    return h("div", { className: "stashnet-tabs-similar-why" }, facts && h("div", null, facts),
      line.at ? h(Link, { to: `/scenes/${id}?t=${Math.floor(line.at)}` }, `Alike at ${clock(line.at)}`) : null);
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

  // StashNet's look-alikes of a scene (scenes, and markers, which it ranks on their own) mixed with Stash's facts, as
  // the cards need them. A scene already shown through one of its markers is left out
  async function mixed(self, scenes, markers) {
    const alikeMarkers = markers?.results || [];
    const markerIds = alikeMarkers.map((one) => String(one.id));
    const found = markerIds.length ? (await read(FIND_MARKERS, markerIds)).findSceneMarkers.scene_markers : [];
    const byMarker = new Map(found.map((marker) => [String(marker.id), marker]));
    const others = (scenes.results || []).filter((one) => String(one.id) !== String(self));
    const ids = [...new Set([self, ...others.map((one) => one.id), ...found.map((marker) => marker.scene.id)].map(Number))];
    const facts = new Map((await read(FIND_FACTS, ids)).findScenes.scenes.map((scene) => [String(scene.id), scene]));
    const own = factsOf(facts.get(String(self)));

    const bestMarkers = rankByFacts(alikeMarkers.flatMap((one) => {
      const marker = byMarker.get(String(one.id));
      if (!marker || String(marker.scene.id) === String(self)) return [];
      const tags = [marker.primary_tag, ...marker.tags].filter(Boolean);
      return [{ marker, score: one.score, facts: factsOf(facts.get(String(marker.scene.id)), tags) }];
    }), own).slice(0, MARKERS);
    const shown = new Set(bestMarkers.map((one) => String(one.marker.scene.id)));
    const rest = others.filter((one) => !shown.has(String(one.id)) && facts.has(String(one.id)));
    const bestScenes = rankByFacts(rest.map((one) => ({ id: one.id, at: one.at, score: one.score, facts: factsOf(facts.get(String(one.id))) })), own)
      .slice(0, FOUND);
    return {
      markers: bestMarkers.map((one) => one.marker),
      markerLines: Object.fromEntries(bestMarkers.map((one) => [one.marker.id, sharedWords(one.shared)])),
      scenes: bestScenes.map((one) => Number(one.id)),
      sceneLines: Object.fromEntries(bestScenes.map((one) => [one.id, { at: one.at, shared: one.shared }])),
    };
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

  // Matching markers as Stash's marker cards, which show the marker's own picture and open the scene there; then the
  // matching scenes
  function SceneResults({ markers, markerLines, scenes, sceneLines }) {
    return h(MarkerLines.Provider, { value: markerLines }, h(SceneLines.Provider, { value: sceneLines },
      markers.length > 0 && h("div", null, h("h5", null, "Markers"), gridOf(api.components.SceneMarkerCardGrid, { markers })),
      scenes.length > 0 && h("div", null, h("h5", null, "Scenes"), h(SceneCards, { ids: scenes }))));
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

  // what StashNet and Stash say is like `item`; `frame`: that frame of a scene, null: the whole scene or the picture
  async function alikeTo(type, item, frame) {
    const asked = { type, id: item.id, ...(frame?.at !== undefined && { at: frame.at }) };
    const picture = frame?.image ? { image: frame.image } : type === "scene" && { average: true };
    const ask = (kind, limit) => askStashNet({ mode: "similar", item: asked, types: [kind], limit, ...picture });
    if (type !== "scene") return ask(type, FOUND);
    // StashNet ranks each kind on its own: among scenes, markers would hardly show. Twice as many markers as are
    // shown are asked for, as this scene's own are left out. Markers it doesn't index are just not shown
    const [scenes, markers] = await Promise.all([ask(type, LOOKS), ask("marker", MARKERS * 2)]);
    return scenes.problem ? scenes : mixed(item.id, scenes, markers);
  }

  function SimilarMedia({ type, item }) {
    const [wanted] = useState(() => (type === "scene"
      ? [api.loadableComponents.SceneList, api.loadableComponents.SceneMarkerList] : [api.loadableComponents.Images]));
    const loading = api.hooks.useLoadComponents(wanted);
    const [frame, setFrame] = useState(null);
    const [answer, setAnswer] = useState(null);
    useEffect(() => {
      let live = true;
      setAnswer(null);
      const show = (next) => { if (live) setAnswer(next); };
      alikeTo(type, item, frame).then(show, (error) => {
        console.error("[StashNet Tabs]", error);
        show({ problem: "failed" });
      });
      return () => { live = false; };
    }, [type, item.id, frame]);

    const nothing = () => h("div", { className: "text-muted text-center" }, `No other ${type} in your library looks like this one.`);
    let body;
    if (loading || !answer) body = h(api.components.LoadingIndicator);
    else if (answer.problem) body = h(Notice, { problem: answer.problem });
    else if (type === "scene") body = answer.markers.length || answer.scenes.length ? h(SceneResults, answer) : nothing();
    else {
      const ids = answer.results.filter((result) => String(result.id) !== String(item.id)).map((result) => Number(result.id));
      body = ids.length ? h(ImageResults, { ids }) : nothing();
    }
    const by = (on, label, pick) => h(Button, { variant: on ? "primary" : "secondary", "aria-pressed": on, onClick: pick }, label);
    return h("div", { className: "stashnet-tabs-similar" },
      type === "scene" && h(ButtonGroup, { className: "stashnet-tabs-similar-tags", "aria-label": "Compare" },
        by(!frame, "Whole scene", () => setFrame(null)), by(Boolean(frame), "Frame on screen", () => setFrame(frameOnScreen()))),
      body);
  }

