  const KEEP_MS = 10 * 60 * 1000;
  const KEEP_MOST = 50;
  const answers = new Map();  // the question as text -> { at, asked }

  // StashNet's answer to a question ({mode, ...}), asked once and kept a while
  function askStashNet(question) {
    const key = JSON.stringify(question);
    const kept = answers.get(key);
    if (kept && Date.now() - kept.at < KEEP_MS) return kept.asked;
    const asked = stashnet.ask(question)
      .catch((error) => stashnet.health().then((health) => {
        if (stashnet.can(health, question.mode)) throw error;
        return { problem: "too_old" };
      }, () => ({ problem: "missing" })))
      .catch((error) => { console.error("[StashNet Tabs]", error); return { problem: "failed" }; })
      .then((answer) => {
        if (!answer || answer.problem) answers.delete(key);
        return answer || { problem: "failed" };
      });
    answers.delete(key);
    answers.set(key, { at: Date.now(), asked });
    if (answers.size > KEEP_MOST) answers.delete(answers.keys().next().value);
    return asked;
  }

  // What StashNet can't tell by face it may still tell by profile: { answer, problem: why not by face }. The answer
  // before stays until the next is there, and `question` is null while it isn't known yet.
  function useSimilar(question) {
    const [found, setFound] = useState(null);
    const asked = question && JSON.stringify(question);
    useEffect(() => {
      if (!asked) return undefined;
      let live = true;
      const wanted = JSON.parse(asked);
      askStashNet({ mode: "performer", ...wanted }).then(async (answer) => {
        const byFace = wanted.traits.includes("face");
        if (!answer.problem || !byFace || STASHNET_STATES[answer.problem]) return { answer, problem: answer.problem };
        const byProfile = await askStashNet({ mode: "performer", ...wanted, traits: wanted.traits.filter((t) => t !== "face") });
        return { answer: byProfile, problem: answer.problem };
      }).then((next) => { if (live) setFound({ ...next, asked }); });
      return () => { live = false; };
    }, [asked]);
    return { ...found, waiting: found?.asked !== asked };
  }


  const stored = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(`${PLUGIN}-${key}`)) ?? fallback; } catch { return fallback; }
  };
  const store = (key, value) => {
    try { localStorage.setItem(`${PLUGIN}-${key}`, JSON.stringify(value)); } catch { }
  };

