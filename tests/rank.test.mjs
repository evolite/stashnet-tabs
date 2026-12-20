import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("../stashnet-tabs/page/similar-rank.js", import.meta.url), "utf8");
const { factsOf, rankByFacts, sharedWords } = new Function(`${source}; return { factsOf, rankByFacts, sharedWords };`)();
const tag = (id, scene_count = 10) => ({ id, scene_count });
const scene = (tags, performers = [], studio = null) => factsOf({ tags, performers: performers.map((id) => ({ id })), studio: studio && { id: studio } });
const order = (found, own) => rankByFacts(found, own).map((one) => one.id);

test("shared tags lift a scene that looks a little less alike, not one that looks far less", () => {
  const own = scene([tag("a"), tag("b")]);
  const found = [{ id: "looks", score: 0.9, facts: scene([]) }, { id: "tagged", score: 0.86, facts: scene([tag("a"), tag("b")]) },
    { id: "far", score: 0.6, facts: scene([tag("a"), tag("b")]) }];
  assert.deepEqual(order(found, own), ["tagged", "looks", "far"]);
});

test("a rare tag says more than a common one", () => {
  const own = scene([tag("common", 5000), tag("rare", 3)]);
  const found = [{ id: "common", score: 0.8, facts: scene([tag("common", 5000)]) }, { id: "rare", score: 0.8, facts: scene([tag("rare", 3)]) }];
  assert.deepEqual(order(found, own), ["rare", "common"]);
});

test("without any facts the looks decide", () => {
  const found = [{ id: "b", score: 0.7, facts: scene([]) }, { id: "a", score: 0.8, facts: scene([]) }];
  assert.deepEqual(order(found, scene([])), ["a", "b"]);
  assert.deepEqual(order([], scene([])), []);
});

test("what is shared, in words", () => {
  const [one] = rankByFacts([{ score: 1, facts: scene([tag("a"), tag("b")], ["1"], "s") }], scene([tag("a"), tag("b")], ["1"], "s"));
  assert.equal(sharedWords(one.shared), "2 shared tags · shared performer · same studio");
  assert.equal(sharedWords({ tags: 0, performers: 0, studio: false }), "");
});
