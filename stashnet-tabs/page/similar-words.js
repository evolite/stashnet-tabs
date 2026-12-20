  // What counts, as the tags name it: all on, until someone clicks one off
  const TAGS = [["face", "Face"], ["gender", "Gender"], ["ethnicity", "Ethnicity"], ["height", "Height"], ["age", "Age"],
    ["bust", "Breast size"], ["body", "Body"], ["hair", "Hair"], ["eyes", "Eyes"], ["fake", "Fake/natural"]];
  const FACTS = ["gender", "ethnicity", "height", "age", "bust"];  // have to match; the others rank who does

  // the question for StashNet with the tags in `off` not counting: gender is asked as genders, the rest are traits
  function question({ id, gender }, off, limit) {
    const on = TAGS.map(([key]) => key).filter((key) => !off.includes(key));
    return { item: { type: "performer", id }, limit, genders: gender && on.includes("gender") ? [gender] : [],
      traits: on.filter((key) => key !== "gender") };
  }

  const percent = (match) => `${Math.round(match * 100)}%`;
  const estimated = (pictures) => {
    if (!pictures) return "estimated";
    const noun = pictures === 1 ? "picture" : "pictures";
    return `estimated from ${pictures} ${noun}`;
  };

  function apartWords(apart, unit, more, less) {
    const n = Math.round(Math.abs(apart));
    if (!n) return "";
    const way = apart > 0 ? more : less;
    return `${n} ${unit(n)} ${way}`;
  }

  // "height matches (94%, 5 cm taller)": how well, then what else there is to say
  const matches = (what, match, ...more) => `${what} (${[percent(match), ...more.filter(Boolean)].join(", ")})`;

  // one reason of StashNet's answer, in words; a trait that has to be the same is just the same
  const REASONS = {
    face: ({ match }) => matches("face matches", match),
    ethnicity: () => "same ethnicity",
    height: ({ apart, match }) => matches("height matches", match, apartWords(apart, () => "cm", "taller", "shorter")),
    age: ({ apart, match }) => matches("age matches", match, apartWords(apart, (n) => (n === 1 ? "year" : "years"), "older", "younger")),
    bust: ({ match, guessed, pictures }) => matches("cup size matches", match, guessed && estimated(pictures)),
    body: ({ match }) => matches("body matches", match),
    hair: () => "same hair",
    eyes: () => "same eyes",
    fake: ({ value }) => `${value} too`,
  };

  const LEAST = 0.5;  // a trait matched less well than this isn't worth naming; the face always is: it's why they're here

  // a newer StashNet's reason that isn't known here is left out, and so is one that hardly matches
  function sentence(why) {
    const text = why.filter((reason) => reason.trait === "face" || (reason.match ?? LEAST) >= LEAST)
      .flatMap((reason) => REASONS[reason.trait]?.(reason) ?? []).join(" · ");
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

  // breast size, US then international: "34DD (EU 75E), 36-24-35" from measurements,
  // "DD cup (EU E), estimated from 2 pictures" from a guess; the EU size only where it reads differently
  function bustWords(bust, body) {
    const eu = bust.eu && bust.eu !== bust.us ? ` (EU ${bust.eu})` : "";
    if (bust.guessed) return `${bust.us} cup${eu}, ${estimated(bust.pictures)}`;
    const sizes = body ? `, ${body.map(Math.round).join("-")}` : "";
    return `${bust.us}${eu}${sizes}`;
  }

  // StashNet's facts of the performer asked about, in words, every one it knows:
  // "Caucasian · 26 years old · 165 cm · D cup, estimated from 2 pictures · brunette hair · blue eyes · natural breasts"
  function factsLine({ ethnicity, age, height, bust, body, hair, eyes, fake } = {}) {
    return [ethnicity && capital(ethnicity), age && `${age} years old`, height && `${height} cm`,
      bust ? bustWords(bust, body) : body && `${body.map(Math.round).join("-")}`,
      hair && `${hair} hair`, eyes && `${eyes} eyes`, fake && `${fake} breasts`]
      .filter(Boolean).join(" · ");
  }

  // who to show of StashNet's answer, in its order: never those you said aren't the same type (0); those you said are
  // (1) even past the first `most`, when StashNet answers them
  function choose(people, said, most) {
    return people.filter((p) => said[p.id] !== 0).filter((p, i) => i < most || said[p.id] === 1);
  }

