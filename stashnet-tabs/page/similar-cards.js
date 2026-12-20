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
    return h(React.Fragment, null, args[args.length - 1], h(Ours, { id: performer.id }));
  };
  api.patch.after("PerformerCard.Details", withOurs(Why));
  api.patch.after("PerformerCard.Overlays", withOurs(SamePerson));

