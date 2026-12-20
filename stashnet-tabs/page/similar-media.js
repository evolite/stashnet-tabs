  // The Similar tab of a scene or image: what StashNet's similar mode finds, in Stash's own grid of scene or image
  // cards. A picture is compared as StashNet indexed it; a scene that has been played by the frame on screen.
  const SCENE_SIMILAR = "scene-stashnet-similar-panel";
  const IMAGE_SIMILAR = "image-stashnet-similar-panel";
  const FOUND = 24;

  // { id: seconds } of the scenes that look alike at one moment, for the line on their cards; null outside the tab
  const Moments = React.createContext(null);
  const clock = (seconds) => new Date(seconds * 1000).toISOString().slice(11, 19).replace(/^00:0?/, "");
  function Moment({ id }) {
    const at = useContext(Moments)?.[id];
    return at ? h("div", { className: "stashnet-tabs-similar-why" }, h(Link, { to: `/scenes/${id}?t=${Math.floor(at)}` }, `Alike at ${clock(at)}`)) : null;
  }
  api.patch.after("SceneCard.Details", (...args) => h(React.Fragment, null, args.at(-1), h(Moment, { id: args[0].scene.id })));

  const NO_SELECTION = new Set();
  function SceneResults({ ids }) {
    const { data, previousData } = api.GQL.useFindScenesQuery({ variables: { scene_ids: ids, filter: { per_page: -1 } } });
    const found = (data || previousData)?.findScenes.scenes;
    if (!found) return h(api.components.LoadingIndicator);
    const byId = new Map(found.map((scene) => [Number(scene.id), scene]));
    return h(api.components.SceneCardGrid, {
      scenes: ids.map((id) => byId.get(id)).filter(Boolean), selectedIds: NO_SELECTION, zoomIndex: 0, onSelectChange: () => {},
    });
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
    const loading = api.hooks.useLoadComponents([type === "scene" ? api.loadableComponents.SceneList : api.loadableComponents.Images]);
    const [frame, setFrame] = useState(() => playedFrame(type));
    const [answer, setAnswer] = useState(null);
    useEffect(() => {
      let live = true;
      setAnswer(null);
      const asked = { type, id: item.id, ...(frame.at !== undefined && { at: frame.at }) };
      askStashNet({ mode: "similar", item: asked, types: [type], limit: FOUND, ...(frame.image && { image: frame.image }) })
        .then((next) => { if (live) setAnswer(next); });
      return () => { live = false; };
    }, [type, item.id, frame]);

    let body;
    if (loading || !answer) body = h(api.components.LoadingIndicator);
    else if (answer.problem) body = h(Notice, { problem: answer.problem });
    else {
      const results = answer.results.filter((result) => result.type === type && String(result.id) !== String(item.id));
      const ids = results.map((result) => Number(result.id));
      const moments = Object.fromEntries(results.map((result) => [result.id, result.at]));
      if (!ids.length) body = h("div", { className: "text-muted text-center" }, `No other ${type} in your library looks like this one.`);
      else body = h(Moments.Provider, { value: moments }, h(type === "scene" ? SceneResults : ImageResults, { ids }));
    }
    return h("div", { className: "stashnet-tabs-similar" },
      type === "scene" && h("div", null, h(Button, { variant: "secondary", onClick: () => setFrame(frameOnScreen()) }, "Compare the frame on screen")),
      body);
  }

