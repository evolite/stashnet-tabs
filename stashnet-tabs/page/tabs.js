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
