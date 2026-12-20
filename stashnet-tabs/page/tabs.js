  function TabLink() {
    return useReady() ? h(Nav.Item, null, h(Nav.Link, { eventKey: TAB }, "ID")) : null;
  }
  function TabPane({ scene }) {
    return useReady() ? h(Tab.Pane, { eventKey: TAB }, h(Identify, { type: "scene", item: scene })) : null;
  }
  api.patch.before("ScenePage.Tabs", function (props) {
    return [{ ...props, children: h(React.Fragment, null, props.children, h(TabLink, { key: "stashnet-tabs" })) }];
  });
  api.patch.before("ScenePage.TabContent", function (props) {
    return [{ ...props, children: h(React.Fragment, null, props.children, h(TabPane, { key: "stashnet-tabs", scene: props.scene })) }];
  });

  // Stash only lets a plugin add a tab on the scene page. The image page's tab bar is Stash's own, so the tab is
  // drawn into it from inside the Details panel: the link in the bar and the pane beside the other panes. Stash's
  // Tab.Pane hides its tab container from what's inside it, so the link asks the bar for its select function (the
  // nearest function a React context provider above the bar holds), which switches the open tab as Stash's own
  // links do. Without it (Stash changed), Identify Performer stays under the details.
  const IMAGE_TAB = "image-stashnet-id-panel";
  function tabSelect(nav) {
    const key = Object.keys(nav).find((name) => name.startsWith("__reactFiber$"));
    for (let fiber = key && nav[key]; fiber; fiber = fiber.return) {
      if (fiber.tag === 10 && typeof fiber.memoizedProps?.value === "function") return fiber.memoizedProps.value;
    }
    return null;
  }
  function ImageIdentify({ image }) {
    const on = useReady();
    const spot = React.useRef(null);
    const [bars, setBars] = React.useState(null);
    const [open, setOpen] = React.useState(false);
    React.useEffect(() => {
      const tabs = spot.current?.closest(".tab-content")?.parentElement;
      const nav = tabs?.querySelector(".nav-tabs"), content = tabs?.querySelector(".tab-content");
      const select = nav && tabSelect(nav);
      setBars(select ? { nav, content, select } : null);
      if (!select) return undefined;
      // any other tab opening closes this one
      const other = (event) => { if (!event.target.closest("[data-stashnet-tabs]")) setOpen(false); };
      nav.addEventListener("click", other);
      return () => nav.removeEventListener("click", other);
    }, [on]);
    const identify = h(Identify, { type: "image", item: image });
    const { createPortal } = api.ReactDOM;
    if (!on) return null;
    if (!bars) return h("div", { className: "mt-3", ref: spot }, h("h5", null, "Identify Performer"), identify);
    return h(React.Fragment, null, h("span", { ref: spot }),
      createPortal(h("a", {
        href: "#", role: "tab", "data-stashnet-tabs": true, className: `nav-item nav-link${open ? " active" : ""}`,
        onClick: (event) => { event.preventDefault(); setOpen(true); bars.select(IMAGE_TAB, event); },
      }, "ID"), bars.nav),
      createPortal(h("div", { role: "tabpanel", className: `fade tab-pane${open ? " active show" : ""}` }, identify), bars.content));
  }
  api.patch.after("ImageDetailPanel", function (props, ...rest) {
    return h(React.Fragment, null, rest[rest.length - 1], h(ImageIdentify, { key: "stashnet-tabs", image: props.image }));
  });
})();
