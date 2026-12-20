import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("../stashnet-tabs/page/similar-words.js", import.meta.url), "utf8");
const { sentence, choose, question, factsLine, TAGS } = new Function(`${source}; return { sentence, choose, question, factsLine, TAGS };`)();
const ids = (people) => people.map((p) => p.id);

test("reasons are said in words, with how well they match", () => {
  assert.equal(sentence([{ trait: "face", match: 0.83 }, { trait: "height", apart: -3, match: 1 }, { trait: "age", apart: -1.2, match: 0.97 },
    { trait: "hair", value: "brunette", match: 1 }]),
    "Face matches (83%) · height matches (100%, 3 cm shorter) · age matches (97%, 1 year younger) · same hair");
  assert.equal(sentence([{ trait: "height", apart: 0.2, match: 1 }, { trait: "fake", value: "natural", match: 1 }]),
    "Height matches (100%) · natural too");
  assert.equal(sentence([{ trait: "bust", apart: 1, match: 0.87, guessed: true, pictures: 6 }, { trait: "body", apart: 0.7, match: 1 }]),
    "Cup size matches (87%, estimated from 6 pictures) · body matches (100%)");
  assert.equal(sentence([{ trait: "bust", apart: 0.5, match: 1, guessed: true, pictures: 1 }]), "Cup size matches (100%, estimated from 1 picture)");
  assert.equal(sentence([{ trait: "bust", apart: 1.5, match: 0.71 }]), "Cup size matches (71%)");
  assert.equal(sentence([{ trait: "body", apart: 3, match: 0.1 }, { trait: "bust", apart: 2, match: 0.5 }]), "Cup size matches (50%)");
  assert.equal(sentence([{ trait: "face", match: 0.45 }, { trait: "body", match: 0.3 }]), "Face matches (45%)");
});

test("a reason from a newer StashNet is left out", () => {
  assert.equal(sentence([{ trait: "voice" }, { trait: "eyes", value: "blue" }]), "Same eyes");
  assert.equal(sentence([]), "");
});

test("your own say wins: alike always shows, not alike never", () => {
  const people = [{ id: "no" }, { id: "a" }, { id: "b" }, { id: "yes" }];
  const said = { no: 0, yes: 1 };
  assert.deepEqual(ids(choose(people, said, 12)), ["a", "b", "yes"]);
  assert.deepEqual(ids(choose(people, said, 1)), ["a", "yes"]);
});

test("every tag counts until it's clicked off; gender is asked as genders, the face as a trait", () => {
  const ann = { id: "1", gender: "FEMALE" };
  const all = question(ann, [], 12);
  assert.deepEqual([all.genders, all.traits.includes("face"), all.traits.length, "by" in all], [["FEMALE"], true, TAGS.length - 1, false]);
  const some = question(ann, ["face", "gender", "hair"], 12);
  assert.deepEqual([some.genders, some.traits.includes("face"), some.traits.includes("hair")], [[], false, false]);
  assert.deepEqual(question({ id: "1", gender: null }, [], 12).genders, []);
});

test("what is known of the performer, every fact in words, sizes as US sizes", () => {
  assert.equal(factsLine({ ethnicity: "caucasian", age: 26, height: 165, bust: { cups: 4.2, us: "D", eu: "D", guessed: true, pictures: 2 },
    hair: "brunette", eyes: "blue", fake: "natural" }),
    "Caucasian · 26 years old · 165 cm · D cup, estimated from 2 pictures · brunette hair · blue eyes · natural breasts");
  assert.equal(factsLine({ height: 160, bust: { cups: 7, us: "32G", eu: "70G", guessed: false }, body: [39, 24, 35] }),
    "160 cm · 32G (EU 70G), 39-24-35");
  assert.equal(factsLine({ bust: { cups: 5.2, us: "DD", eu: "E", guessed: true, pictures: 3 } }), "DD cup (EU E), estimated from 3 pictures");
  assert.equal(factsLine({ bust: { cups: 3.4, us: "C", eu: "C", guessed: true } }), "C cup, estimated");
  assert.equal(factsLine({ body: [36, 24.4, 35] }), "36-24-35");
  assert.equal(factsLine({}), "");
  assert.equal(factsLine(undefined), "");
});
