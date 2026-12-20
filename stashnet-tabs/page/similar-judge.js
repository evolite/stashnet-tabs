  // Your own say on a pair: 1 they're the same type, 0 they aren't. Kept as one JSON text in the plugin's settings in
  // Stash, {"107|134": 1}, so every browser has it and the library isn't touched.
  const JUDGED = gql(`query StashNetTabsJudged { configuration { plugins(include: ["${PLUGIN}", "${OLD_PLUGIN}"]) } }`);
  const JUDGE = gql(`mutation StashNetTabsJudge($input: Map!) { configurePlugin(plugin_id: "${PLUGIN}", input: $input) }`);
  const judging = { pairs: null, listeners: new Set(), last: Promise.resolve() };

  // the same key whichever way round: the smaller id first
  const pairKey = (a, b) => [String(a), String(b)].sort((x, y) => x.length - y.length || (x < y ? -1 : 1)).join("|");

  const tellJudged = (pairs) => {
    judging.pairs = pairs;
    judging.listeners.forEach((listener) => listener(pairs));
  };
  // this plugin's settings. Until a say is saved here, the says are those made in the Same Type plugin, which this tab
  // replaces
  const readJudged = (client) => client.query({ query: JUDGED, fetchPolicy: "network-only" }).then(({ data }) => {
    const own = data.configuration.plugins?.[PLUGIN] || {};
    const old = data.configuration.plugins?.[OLD_PLUGIN]?.judged;
    return !own.judged && old ? { ...own, judged: old } : own;
  });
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

