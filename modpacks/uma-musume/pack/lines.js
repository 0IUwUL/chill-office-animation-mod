// What the trainees and their trainers say (training.js picks from these). All of it written for this office.

// At their training, by kind.
export const WORDS = {
  speed: ["one more lap!", "faster!", "phew", "last corner!", "wind's good today", "keep the pace", "legs, don't fail me", "and… sprint!"],
  power: ["heave!", "3 more!", "why so heavy…", "hnngh!", "almost there", "good tire. bad tire.", "push the ground!", "one step… two…"],
  stamina: ["waves again?", "brr, cold!", "long breaths", "to the buoy!", "salt in my ears", "one, two, breathe", "was that a fish?", "still floating"],
  guts: ["sand in my shoes", "don't stop now", "it burns!", "the dune won't win", "just… a bit… more", "so hot…", "I can do this!", "up and over!"],
  wisdom: ["hmm, page 12…", "so that's why!", "stay behind, then go", "corners, corners…", "I knew that", "wait, what?", "noted!", "who writes these?"],
  stretch: ["stretch…", "left side… right side", "ooh, that's tight", "warm legs, fast legs", "deep breath", "nearly ready"],
  cheer: ["go go go!", "you've got this!", "looking good!", "don't slow down!", "yes, like that!", "woo!"],
};
export const FULL = ["it's crowded today", "my turn soon?", "I'll warm up first", "no free lane…"];
export const THANKS = ["thanks!", "watch this!", "hehe", "on it!"];

// With her trainer. Greetings by time of day: [until this hour, lines].
export const GREET = [[11, ["morning, trainer!", "good morning!", "I'm up, I'm up!"]], [17, ["hi, trainer!", "hello! ready to go", "I'm here!"]], [24, ["evening, trainer!", "good evening!", "late shift? me too"]]];
export const HELLO = ["hi, {}!", "there you are!", "good to see you", "ready, {}?", "right on time"];
export const OFF = {
  track: ["off to the track!", "going for a run!", "track time!", "I'll do some laps"],
  beach: ["off to the beach!", "to the sea!", "beach training!", "where's my towel?"],
};
// The training plan, before she goes: she asks, her trainer reads from the clipboard (what, then how), she answers, and
// gets the plan to take along.
export const PLAN = {
  ask: ["what's today's plan?", "trainer, my plan?", "what do I train today?", "I'm ready! what's next?"],
  wait: ["still waiting for my plan", "trainer? my plan?", "hurry back, trainer"],
  give: ["here's your plan", "take this along", "it's all in here", "keep this with you"],
  speed: { what: ["today: speed!", "speed day, {}!"], how: ["5 laps, light on your feet", "kick hard after corner 4", "short steps, quick arms", "slow lap first, then fly"], yes: ["5 laps? make it 6!", "quick arms, got it!", "I'll fly!", "watch me!"] },
  power: { what: ["today: power!", "the tire today, {}"], how: ["pull low, push the ground", "10 pulls, then rest", "lean in, small steps", "back straight, eyes up"], yes: ["that tire again?!", "low and strong, ok!", "I'll show that tire", "leave it to me!"] },
  stamina: { what: ["today: stamina!", "swimming today, {}!"], how: ["to the buoy and back, twice", "long arms, calm breath", "breathe every third stroke", "easy pace, no racing"], yes: ["is the water warm?", "one, two, breathe. ok!", "twice? no problem!", "I'll get my towel"] },
  guts: { what: ["today: guts!", "sand day, {}!"], how: ["run the dunes, knees up", "keep going when it burns", "20 minutes, no stopping", "last dune at full power"], yes: ["I won't give up!", "knees up, got it!", "no stopping. ok!", "bring it on!"] },
  wisdom: { what: ["today: race theory", "book day, {}!"], how: ["chapter 3: when to attack", "learn the corners by heart", "read, then tell me why", "how to save your legs"], yes: ["no running at all?", "I'll take notes!", "will there be a quiz?", "chapter 3, got it!"] },
  off: { wisdom: ["let's read!", "book time!"] },
  luck: { wisdom: ["ask me anything", "I'm right here", "take your time"] },
};
export const LUCK = ["have fun!", "warm up first!", "good luck, {}!", "don't overdo it", "drink enough!"];
export const BACK = ["I'm back!", "back again!", "trainer, I'm back!"];
export const RESULT = {
  speed: ["new best time!", "did you see that?", "my legs are jelly", "two seconds faster!"],
  power: ["that tire hates me", "I feel stronger!", "my arms… my legs…", "moved it twice as far!"],
  stamina: ["I'm soaked", "swam past the buoy!", "I smell like the sea", "so tired…"],
  guts: ["sand everywhere", "I didn't give up!", "never again. tomorrow?", "so tired…"],
  wisdom: ["finished the chapter!", "I have a plan now", "my head is full", "quiz me!"],
  none: ["no free lane today", "just looked around"],
};
export const PRAISE = ["well done, {}!", "great work!", "nice! now rest", "that's the spirit", "proud of you", "let me write that down"];
export const HOME = ["what are you typing?", "is that my plan?", "any snacks?", "nice desk", "tail check: ok", "so many windows…", "what's next?", "la la la…"];
export const QUIET = ["no work today?", "it's quiet", "a day off?", "shall we go home?", "I could nap here"];
export const SORRY = ["sorry, my trainer needs me", "gotta go, trainer's calling", "excuse me, it's urgent!"];
export const COMING = ["coming, trainer!", "what happened?", "I'm on my way!"];
export const WORRY = ["is everything ok?", "someone should look…", "trainer, it's asking you", "um… hello?", "we're stuck, right?"];
export const RELIEF = ["phew, all good", "it moves again!", "that's better"];
export const STILL = ["you're back? me too!", "wait, I'm staying!"];

// Between two of them who are no special pair. Lines take turns.
export const RACE = [["you're fast today", "you too!"], ["is that all?", "not even close!"], ["wait for me!", "never!"], ["nice weather", "less talk, more run"]];
export const WON = ["I win!", "first!", "yes!! again?"], LOST = ["next time…", "so close!", "rematch!"];
export const CHAT = {
  track: [["how many laps?", "I lost count", "same"], ["new shoes?", "you noticed!", "they look fast"], ["my trainer types a lot", "mine too", "what do they even do?"]],
  beach: [["the water's cold", "just jump in", "you first"], ["build a sand castle?", "after training", "deal!"], ["is that a crab?", "where?!", "gone now"]],
  office: [["how's your trainer?", "busy, busy", "mine too"], ["the coffee smells good", "you can't have any", "I know…"], ["track later?", "sure!", "loser buys snacks"]],
  lunch: [["that smells good", "want a bite?", "yes please"], ["eat slowly", "mmf?", "never mind"]],
};

// Special pairs: they meet more often, and have their own words. The first one named always begins.
// race: while running side by side; talk: anywhere; lunch: at the table.
export const PAIRS = [
  { ids: ["special", "suzuka"], like: "friends",
    race: [["your back is so far…", "then come closer", "I'm trying!"]],
    talk: [["what do you see up front?", "nothing. it's quiet", "wow…"], ["I'll catch up someday", "I'll be waiting", "promise?", "promise"], ["I ate too much again", "one more lap, then?", "two…"]] },
  { ids: ["kitasan", "satono"], like: "friends",
    race: [["on three, dia!", "I count faster", "hey!"]],
    talk: [["need help carrying that?", "you help everyone", "it's fun!"], ["remember our first race?", "you cried", "you did too!"], ["my family says hi", "mine sent you a cake", "a whole cake?!"]] },
  { ids: ["rice", "bourbon"], like: "friends",
    race: [["um… may I pass?", "permission granted", "t-thank you!"]],
    talk: [["I hope I bring no bad luck", "luck: not measurable", "is that good?", "it is good"], ["do you want half my bread?", "fuel accepted", "hehe"], ["you never get tired", "incorrect. I hide it", "oh! me too"]] },
  { ids: ["vodka", "scarlet"], like: "rivals",
    race: [["eat my dust!", "say that from the front!", "I AM the front!"], ["you're slowing down", "I'm being nice!", "liar!"]],
    talk: [["I was first today", "first to be late", "tch!"], ["my jacket's cooler", "it's 30 degrees", "worth it"]] },
  { ids: ["teio", "mcqueen"], like: "rivals",
    race: [["catch me, mcqueen!", "at the last corner, gladly", "no fair!"]],
    talk: [["again tomorrow?", "naturally", "I'll win!"], ["is that cake?", "it is… for recovery", "suuure"], ["you waited for me", "I merely stretched", "for an hour?"]] },
  { ids: ["oguri", "tamamo"], like: "rivals",
    race: [["the loser cooks", "then I can't lose!", "nor can I"]],
    talk: [["is it lunch yet?", "it's ten o'clock!", "so… soon"], ["you're small but fast", "small?! come here!", "see? fast"]],
    lunch: [["seconds?", "you had thirds!", "fourths, then"], ["are you eating that?", "yes! hands off!", "…now?"]] },
  { ids: ["grass", "elcondor"], like: "rivals",
    race: [["do not look back", "I fly forward!", "then fly faster"]],
    talk: [["you put chili in my tea", "it was a gift!", "…run"], ["my bird learned a word!", "which one?", "'grass is scary'"], ["calm before the race", "loud before the race!", "sigh"]] },
  { ids: ["goldship", "mcqueen"], like: "odd",
    race: [["I'm not even running!", "how are you passing me?!", "magic boat"]],
    talk: [["mcqueen, hold this fish", "why is there a fish?!", "now it's yours"], ["I hid your cake", "where?!", "in my tummy"], ["let's race backwards", "absolutely not", "too late, I won"]] },
  { ids: ["tachyon", "cafe"], like: "odd",
    race: [["run faster, for data!", "I'm not your data", "noted. pulse: angry"]],
    talk: [["try this. it only glows a bit", "no.", "it's strawberry"], ["just one tiny test", "you said that last time", "and you glowed!"], ["who are you talking to?", "a friend", "fascinating…"]] },
];

// What their trainer calls them, and a few lines only they would say, by kind of training (or home).
export const OWN = {
  special: { nick: "spe", speed: ["best in the country!"], home: ["did someone say lunch?"] },
  suzuka: { nick: "suzuka", speed: ["it's so quiet up front"], home: ["may I run a little?"] },
  teio: { nick: "teio", speed: ["light steps!"], stretch: ["look how far I bend!"] },
  mcqueen: { nick: "mcqueen", stamina: ["with grace… and salt"], home: ["no sweets. …one sweet"] },
  goldship: { nick: "goldship", stamina: ["I am the boat"], power: ["this tire is my friend"], home: ["your chair spins, mine now"] },
  vodka: { nick: "vodka", speed: ["full throttle!"], power: ["cool girls pull tires"] },
  scarlet: { nick: "scarlet", speed: ["first or nothing!"], home: ["am I number one?"] },
  rice: { nick: "rice", guts: ["rice won't give up!"], home: ["I brought you a flower"] },
  bourbon: { nick: "bourbon", power: ["load: 112 percent"], home: ["awaiting orders"] },
  grass: { nick: "grass", guts: ["calm. calm. GO."], wisdom: ["patience wins"] },
  elcondor: { nick: "el", speed: ["wings out!"], home: ["my mask is on straight?"] },
  oguri: { nick: "oguri", guts: ["for dinner!"], home: ["I'm hungry"] },
  tamamo: { nick: "tama", guts: ["like lightning!"], home: ["who's short?!"] },
  rudolf: { nick: "rudolf", wisdom: ["a leader reads ahead"], home: ["I thought of a pun…"] },
  urara: { nick: "urara", speed: ["running is fun!"], home: ["let's play, trainer!"] },
  nature: { nick: "nature", speed: ["third is fine… or first?"], home: ["don't expect too much"] },
  cafe: { nick: "cafe", speed: ["she's still ahead of me…"], home: ["black coffee, please"] },
  tachyon: { nick: "tachyon", wisdom: ["a bold hypothesis!"], home: ["drink this, trainer"] },
  maruzen: { nick: "maruzen", speed: ["vroom vroom!"], home: ["groovy office!"] },
  kitasan: { nick: "kita", power: ["heave-ho, heave-ho!"], home: ["need a hand?"] },
  satono: { nick: "dia", wisdom: ["I'll break that jinx"], home: ["what does this button do?"] },
  turbo: { nick: "turbo", speed: ["TURBO ON!"], guts: ["out of fuel… nope!"] },
  bakushin: { nick: "bakushin", speed: ["straight ahead, always!"], home: ["class rep reporting!"] },
  opera: { nick: "opera", speed: ["the stage is mine!"], home: ["admire me, trainer"] },
};
