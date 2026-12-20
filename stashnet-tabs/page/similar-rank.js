  // A scene's Similar is a mix of how alike two scenes look (StashNet, the average of their frames) and what Stash
  // knows of both: shared tags count most, a rare tag more than a common one, then shared performers and the studio.
  // No React and no Stash, so tests run it on its own.
  const WEIGHTS = { look: 0.6, tags: 0.25, performers: 0.1, studio: 0.05 };

  // { tags: {id: how much it says}, performers: [id], studio } of a scene as Stash answers it, plus a marker's tags
  function factsOf(scene, more = []) {
    const tags = {};
    for (const tag of [...(scene?.tags || []), ...more]) tags[tag.id] = 1 / Math.log(2 + (tag.scene_count || 0));
    return { tags, performers: (scene?.performers || []).map((one) => one.id), studio: scene?.studio?.id ?? null };
  }

  // of two {id: weight}, the weight they share out of the weight either has, 0 to 1
  function overlap(a, b) {
    let both = 0, either = 0;
    for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (id in a && id in b) both += a[id];
      either += a[id] ?? b[id];
    }
    return either ? both / either : 0;
  }
  const even = (ids) => Object.fromEntries(ids.map((id) => [id, 1]));

  // `found` ([{score, facts, ...}], StashNet's scores) best first by the mix, each with what it `shared` with `own`.
  // Looks are spread over 0 to 1 across what was found, as StashNet's scores sit close together
  function rankByFacts(found, own) {
    const scores = found.map((one) => one.score);
    const low = Math.min(...scores), spread = Math.max(...scores) - low;
    return found.map((one) => {
      const shared = {
        tags: Object.keys(one.facts.tags).filter((id) => id in own.tags).length,
        performers: one.facts.performers.filter((id) => own.performers.includes(id)).length,
        studio: own.studio !== null && one.facts.studio === own.studio,
      };
      const look = spread ? (one.score - low) / spread : 1;
      const mix = WEIGHTS.look * look
        + WEIGHTS.tags * overlap(own.tags, one.facts.tags)
        + WEIGHTS.performers * overlap(even(own.performers), even(one.facts.performers))
        + WEIGHTS.studio * Number(shared.studio);
      return { ...one, shared, mix };
    }).sort((a, b) => b.mix - a.mix);
  }

  const counted = (n, noun) => (n > 1 ? `${n} shared ${noun}s` : `shared ${noun}`);
  // "3 shared tags · shared performer · same studio"
  function sharedWords({ tags, performers, studio }) {
    return [tags > 0 && counted(tags, "tag"), performers > 0 && counted(performers, "performer"), studio && "same studio"]
      .filter(Boolean).join(" · ");
  }

