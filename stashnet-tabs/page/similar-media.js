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

