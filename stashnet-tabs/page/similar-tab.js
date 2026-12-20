  const MOST = 12;
  const STASHNET_STATES = {
    missing: ["Similar needs StashNet, which compares the performers. Install it from Settings → Plugins.", STASHNET_DOCS],
    too_old: ["Similar needs a newer StashNet. Update it in Settings → Plugins.", null],
    failed: ["StashNet couldn't compare performers just now. Stash's log says why.", null],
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

  // the tags clicked off in the Same Type plugin, until some are here
  function oldOff() {
    try { return JSON.parse(localStorage.getItem(`${OLD_PLUGIN}-off`)) || []; } catch { return []; }
  }

  function Similar({ performer }) {
    const { LoadingIndicator } = api.components;
    const [off, setOff] = useState(() => stored("off", oldOff()));  // the tags that don't count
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
