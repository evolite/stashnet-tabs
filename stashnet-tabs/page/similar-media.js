  // The Similar tab of a scene or image: what StashNet's similar mode finds, in Stash's own grid of scene or image
  // cards. A picture is compared as StashNet indexed it; a scene that has been played by the frame on screen.
  const SCENE_SIMILAR = "scene-stashnet-similar-panel";
  const IMAGE_SIMILAR = "image-stashnet-similar-panel";
  const FOUND = 24;
  const MARKERS = 12;

  // { id: seconds } of the scenes that look alike at one moment, for the line on their cards; null outside the tab
  const Moments = React.createContext(null);
  const clock = (seconds) => new Date(seconds * 1000).toISOString().slice(11, 19).replace(/^00:0?/, "");
  function Moment({ id }) {
    const at = useContext(Moments)?.[id];
    return at ? h("div", { className: "stashnet-tabs-similar-why" }, h(Link, { to: `/scenes/${id}?t=${Math.floor(at)}` }, `Alike at ${clock(at)}`)) : null;
  }
  api.patch.after("SceneCard.Details", (...args) => h(React.Fragment, null, args.at(-1), h(Moment, { id: args[0].scene.id })));

  const NO_SELECTION = new Set();
  // Stash's own marker fragment, so its marker cards get what they get on the Markers page; Stash's generated query
  // can't ask by id
  const FIND_MARKERS = gql`
    query StashNetTabsMarkers($ids: [ID!]) {
      findSceneMarkers(ids: $ids, filter: { per_page: -1 }) { scene_markers { ...SceneMarkerData } }
    }
    ${api.GQL.SceneMarkerDataFragmentDoc}
  `;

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
  // matching scenes, without those already shown through a marker
  function SceneResults({ sceneIds, markerIds, self }) {
    const { data, loading } = api.libraries.Apollo.useQuery(FIND_MARKERS, { variables: { ids: markerIds }, skip: !markerIds.length });
    if (loading) return h(api.components.LoadingIndicator);
    const markers = inOrder(markerIds, data?.findSceneMarkers.scene_markers || [])
      .filter((marker) => String(marker.scene.id) !== String(self)).slice(0, MARKERS);
    const shown = new Set(markers.map((marker) => Number(marker.scene.id)));
    const scenes = sceneIds.filter((id) => !shown.has(id));
    return h(React.Fragment, null,
      markers.length > 0 && h("div", null, h("h5", null, "Markers"), gridOf(api.components.SceneMarkerCardGrid, { markers })),
      scenes.length > 0 && h("div", null, h("h5", null, "Scenes"), h(SceneCards, { ids: scenes })));
  }
  function ImageResults({ ids }) {
    const { data, previousData } = api.GQL.useFindImagesQuery({ variables: { image_ids: ids, filter: { per_page: -1 } } });
    const byId = new Map(((data || previousData)?.findImages.images || []).map((image) => [Number(image.id), image]));
    const images = ids.map((id) => byId.get(id)).filter(Boolean);
    const lightbox = api.hooks.useLightbox({ images, showNavigation: false });
    if (!images.length) return h(api.components.LoadingIndicator);
    const onPreview = (index, event) => {
      event.preventDefault();
      lightbox({ initialIndex: index });
    };
    return h(api.components.ImageCardGrid, { images, selectedIds: NO_SELECTION, zoomIndex: 0, onSelectChange: () => {}, onPreview });
  }

  // the frame to compare by: a scene's, once it has been played; otherwise StashNet's own picture of the item
  const playedFrame = (type) => {
    const frame = type === "scene" ? frameOnScreen() : {};
    return frame.at > 1 ? frame : {};
  };

  function SimilarMedia({ type, item }) {
    const [wanted] = useState(() => (type === "scene"
      ? [api.loadableComponents.SceneList, api.loadableComponents.SceneMarkerList] : [api.loadableComponents.Images]));
    const loading = api.hooks.useLoadComponents(wanted);
    const [frame, setFrame] = useState(() => playedFrame(type));
    const [answer, setAnswer] = useState(null);
    useEffect(() => {
      let live = true;
      setAnswer(null);
      const asked = { type, id: item.id, ...(frame.at !== undefined && { at: frame.at }) };
      const ask = (kind, limit) => askStashNet({ mode: "similar", item: asked, types: [kind], limit, ...(frame.image && { image: frame.image }) });
      // StashNet ranks each kind on its own: among scenes, markers would hardly show. Twice as many markers as are
      // shown are asked for, as this scene's own are left out
      Promise.all([ask(type, FOUND), type === "scene" ? ask("marker", MARKERS * 2) : null])
        .then(([main, markers]) => { if (live) setAnswer({ main, markers }); });
      return () => { live = false; };
    }, [type, item.id, frame]);

    let body;
    if (loading || !answer) body = h(api.components.LoadingIndicator);
    else if (answer.main.problem) body = h(Notice, { problem: answer.main.problem });
    else {
      const results = answer.main.results.filter((result) => String(result.id) !== String(item.id));
      const ids = results.map((result) => Number(result.id));
      // markers StashNet doesn't index are just not shown
      const markerIds = (answer.markers?.results || []).map((result) => String(result.id));
      const moments = Object.fromEntries(results.map((result) => [result.id, result.at]));
      if (!ids.length && !markerIds.length) body = h("div", { className: "text-muted text-center" }, `No other ${type} in your library looks like this one.`);
      else if (type === "image") body = h(ImageResults, { ids });
      else body = h(Moments.Provider, { value: moments }, h(SceneResults, { sceneIds: ids, markerIds, self: item.id }));
    }
    return h("div", { className: "stashnet-tabs-similar" },
      type === "scene" && h("div", null, h(Button, { variant: "secondary", onClick: () => setFrame(frameOnScreen()) }, "Compare the frame on screen")),
      body);
  }

