// Shared word lists and procedural generation utilities.
// No AI dependencies — pure deterministic + random generation.

// ──────────────────────────────────────────────
// Adjectives (~200) — quirky, esoteric, cosmic
// ──────────────────────────────────────────────
export const ADJECTIVES = [
  // Cosmic / Space
  'Quantum', 'Cosmic', 'Astral', 'Nebular', 'Lunar', 'Solar', 'Stellar', 'Orbital',
  'Galactic', 'Celestial', 'Interstellar', 'Supernal', 'Void', 'Pulsar', 'Quasar',
  // Mystical / Arcane
  'Ethereal', 'Mystic', 'Phantom', 'Spectral', 'Arcane', 'Eldritch', 'Enchanted',
  'Runic', 'Alchemical', 'Esoteric', 'Cryptic', 'Hermetic', 'Talismanic', 'Occult',
  // Nature / Elements
  'Verdant', 'Crystalline', 'Volcanic', 'Tectonic', 'Oceanic', 'Boreal', 'Pelagic',
  'Glacial', 'Fungal', 'Mossy', 'Coral', 'Thorny', 'Bramble', 'Basalt',
  // Light / Color
  'Prismatic', 'Iridescent', 'Phosphorescent', 'Chromatic', 'Opalescent', 'Luminous',
  'Radiant', 'Incandescent', 'Fluorescent', 'Neon', 'Holographic', 'Shimmering',
  // Time / Motion
  'Temporal', 'Ephemeral', 'Transient', 'Perpetual', 'Ancient', 'Primordial',
  'Flickering', 'Pulsating', 'Drifting', 'Wandering', 'Spiraling', 'Oscillating',
  // Sound / Texture
  'Resonant', 'Harmonic', 'Melodic', 'Dissonant', 'Velvet', 'Gossamer',
  'Frosted', 'Molten', 'Liquid', 'Viscous', 'Granular', 'Silken',
  // Abstract / Conceptual
  'Paradoxical', 'Hypnotic', 'Magnetic', 'Electric', 'Recursive', 'Fractal',
  'Synthetic', 'Cybernetic', 'Binary', 'Analog', 'Infinite', 'Sublime',
  // Precious / Material
  'Cerulean', 'Crimson', 'Amber', 'Obsidian', 'Jade', 'Sapphire',
  'Emerald', 'Topaz', 'Onyx', 'Platinum', 'Titanium', 'Cobalt',
  // Whimsical
  'Whispering', 'Silent', 'Forgotten', 'Hidden', 'Secret', 'Invisible',
  'Miniature', 'Colossal', 'Peculiar', 'Unlikely', 'Improbable', 'Absurd',
  // Emotional / Atmospheric
  'Melancholy', 'Euphoric', 'Serene', 'Chaotic', 'Lucid', 'Dreaming',
  'Twilight', 'Nocturnal', 'Solstice', 'Equinox', 'Zenith', 'Meridian',
  // Tech / Science
  'Algorithmic', 'Subatomic', 'Molecular', 'Photonic', 'Ionic', 'Plasma',
  'Entropic', 'Kinetic', 'Catalytic', 'Polymorphic', 'Stochastic', 'Ergodic',
  // Character / Vibe
  'Bewildered', 'Defiant', 'Nomadic', 'Feral', 'Benevolent', 'Stoic',
  'Mercurial', 'Abyssal', 'Wistful', 'Intrepid', 'Vagrant', 'Liminal',
  // Extra variety
  'Inverted', 'Parallel', 'Diagonal', 'Tangential', 'Oblique', 'Lateral',
  'Tidal', 'Seismic', 'Barometric', 'Magnetic', 'Thermal', 'Acoustic',
  'Gilded', 'Burnished', 'Patinated', 'Weathered', 'Polished', 'Raw',
  'Furtive', 'Solemn', 'Exuberant', 'Pensive', 'Sardonic', 'Quixotic',
  'Lambent', 'Crepuscular', 'Diaphanous', 'Ineffable', 'Numinous', 'Pellucid',
] as const;

// ──────────────────────────────────────────────
// Nouns with associated emojis (~200)
// ──────────────────────────────────────────────
export const NOUNS: ReadonlyArray<{ word: string; emoji: string }> = [
  // Creatures
  { word: 'Phoenix', emoji: '🔥' },
  { word: 'Dragon', emoji: '🐉' },
  { word: 'Octopus', emoji: '🐙' },
  { word: 'Butterfly', emoji: '🦋' },
  { word: 'Whale', emoji: '🐋' },
  { word: 'Owl', emoji: '🦉' },
  { word: 'Fox', emoji: '🦊' },
  { word: 'Wolf', emoji: '🐺' },
  { word: 'Raven', emoji: '🪶' },
  { word: 'Jellyfish', emoji: '🪼' },
  { word: 'Firefly', emoji: '✨' },
  { word: 'Chameleon', emoji: '🦎' },
  { word: 'Narwhal', emoji: '🦄' },
  { word: 'Kraken', emoji: '🦑' },
  { word: 'Falcon', emoji: '🦅' },
  { word: 'Serpent', emoji: '🐍' },
  { word: 'Turtle', emoji: '🐢' },
  { word: 'Penguin', emoji: '🐧' },
  { word: 'Scorpion', emoji: '🦂' },
  { word: 'Moth', emoji: '🪰' },
  { word: 'Mantis', emoji: '🦗' },
  { word: 'Heron', emoji: '🪿' },
  { word: 'Pangolin', emoji: '🦔' },
  { word: 'Axolotl', emoji: '🫧' },
  // Celestial
  { word: 'Nebula', emoji: '🌌' },
  { word: 'Comet', emoji: '☄️' },
  { word: 'Eclipse', emoji: '🌑' },
  { word: 'Constellation', emoji: '⭐' },
  { word: 'Supernova', emoji: '💫' },
  { word: 'Asteroid', emoji: '🪨' },
  { word: 'Pulsar', emoji: '💠' },
  { word: 'Aurora', emoji: '🌈' },
  { word: 'Galaxy', emoji: '🌀' },
  { word: 'Meteor', emoji: '☄️' },
  { word: 'Horizon', emoji: '🌅' },
  { word: 'Zenith', emoji: '🔆' },
  { word: 'Perihelion', emoji: '☀️' },
  { word: 'Apogee', emoji: '🌙' },
  // Nature
  { word: 'Mushroom', emoji: '🍄' },
  { word: 'Cactus', emoji: '🌵' },
  { word: 'Lotus', emoji: '🪷' },
  { word: 'Orchid', emoji: '🌺' },
  { word: 'Fern', emoji: '🌿' },
  { word: 'Willow', emoji: '🌳' },
  { word: 'Thorn', emoji: '🌹' },
  { word: 'Acorn', emoji: '🌰' },
  { word: 'Glacier', emoji: '🏔️' },
  { word: 'Volcano', emoji: '🌋' },
  { word: 'Geyser', emoji: '♨️' },
  { word: 'Tsunami', emoji: '🌊' },
  { word: 'Monsoon', emoji: '🌧️' },
  { word: 'Tempest', emoji: '⛈️' },
  { word: 'Tornado', emoji: '🌪️' },
  { word: 'Lichen', emoji: '🪨' },
  { word: 'Mangrove', emoji: '🌴' },
  { word: 'Sequoia', emoji: '🌲' },
  { word: 'Stalactite', emoji: '🕳️' },
  { word: 'Geode', emoji: '💎' },
  // Objects / Artifacts
  { word: 'Compass', emoji: '🧭' },
  { word: 'Hourglass', emoji: '⏳' },
  { word: 'Lantern', emoji: '🏮' },
  { word: 'Prism', emoji: '🔮' },
  { word: 'Mirror', emoji: '🪞' },
  { word: 'Kaleidoscope', emoji: '🎭' },
  { word: 'Pendulum', emoji: '🕰️' },
  { word: 'Telescope', emoji: '🔭' },
  { word: 'Cipher', emoji: '🔐' },
  { word: 'Labyrinth', emoji: '🌀' },
  { word: 'Obelisk', emoji: '🗿' },
  { word: 'Relic', emoji: '⚱️' },
  { word: 'Amulet', emoji: '📿' },
  { word: 'Chalice', emoji: '🏆' },
  { word: 'Scroll', emoji: '📜' },
  { word: 'Candle', emoji: '🕯️' },
  { word: 'Anchor', emoji: '⚓' },
  { word: 'Sundial', emoji: '☀️' },
  { word: 'Astrolabe', emoji: '🧭' },
  { word: 'Crucible', emoji: '⚗️' },
  { word: 'Sextant', emoji: '📐' },
  { word: 'Gyroscope', emoji: '🔄' },
  // Food / Whimsical
  { word: 'Pickle', emoji: '🥒' },
  { word: 'Teapot', emoji: '🫖' },
  { word: 'Noodle', emoji: '🍜' },
  { word: 'Biscuit', emoji: '🍪' },
  { word: 'Truffle', emoji: '🍫' },
  { word: 'Pumpkin', emoji: '🎃' },
  { word: 'Coconut', emoji: '🥥' },
  { word: 'Mango', emoji: '🥭' },
  { word: 'Pretzel', emoji: '🥨' },
  { word: 'Scone', emoji: '🧁' },
  { word: 'Dumpling', emoji: '🥟' },
  { word: 'Zucchini', emoji: '🥬' },
  // Abstract
  { word: 'Paradox', emoji: '♾️' },
  { word: 'Echo', emoji: '🔊' },
  { word: 'Whisper', emoji: '🤫' },
  { word: 'Dream', emoji: '💭' },
  { word: 'Mirage', emoji: '🏜️' },
  { word: 'Riddle', emoji: '❓' },
  { word: 'Enigma', emoji: '🎭' },
  { word: 'Vortex', emoji: '🌀' },
  { word: 'Cascade', emoji: '💧' },
  { word: 'Catalyst', emoji: '⚡' },
  { word: 'Requiem', emoji: '🎵' },
  { word: 'Fugue', emoji: '🎶' },
  { word: 'Sonata', emoji: '🎹' },
  { word: 'Cadence', emoji: '🥁' },
  // Minerals / Gems
  { word: 'Quartz', emoji: '🤍' },
  { word: 'Garnet', emoji: '❤️' },
  { word: 'Opal', emoji: '🫧' },
  { word: 'Amethyst', emoji: '💜' },
  { word: 'Pearl', emoji: '🦪' },
  { word: 'Obsidian', emoji: '🖤' },
  { word: 'Jasper', emoji: '🟤' },
  { word: 'Beryl', emoji: '💚' },
  // Mythical
  { word: 'Golem', emoji: '🗿' },
  { word: 'Chimera', emoji: '🐲' },
  { word: 'Basilisk', emoji: '🐍' },
  { word: 'Leviathan', emoji: '🐋' },
  { word: 'Djinn', emoji: '🧞' },
  { word: 'Wraith', emoji: '👻' },
  { word: 'Pegasus', emoji: '🐴' },
  { word: 'Banshee', emoji: '👻' },
  { word: 'Siren', emoji: '🧜' },
  { word: 'Sphinx', emoji: '🗿' },
  // Geography
  { word: 'Fjord', emoji: '🏔️' },
  { word: 'Grotto', emoji: '🕳️' },
  { word: 'Oasis', emoji: '🏝️' },
  { word: 'Tundra', emoji: '🥶' },
  { word: 'Canyon', emoji: '🏜️' },
  { word: 'Reef', emoji: '🪸' },
  { word: 'Atoll', emoji: '🏝️' },
  { word: 'Delta', emoji: '🔺' },
  { word: 'Caldera', emoji: '🌋' },
  { word: 'Cenote', emoji: '💧' },
  // Tech / Science
  { word: 'Algorithm', emoji: '⚙️' },
  { word: 'Photon', emoji: '💡' },
  { word: 'Neutron', emoji: '⚛️' },
  { word: 'Qubit', emoji: '🔢' },
  { word: 'Tensor', emoji: '📐' },
  { word: 'Vector', emoji: '➡️' },
  { word: 'Matrix', emoji: '🟩' },
  { word: 'Syntax', emoji: '⌨️' },
  { word: 'Glitch', emoji: '📺' },
  { word: 'Pixel', emoji: '🖥️' },
  // Extra variety
  { word: 'Pendulum', emoji: '🕰️' },
  { word: 'Abacus', emoji: '🧮' },
  { word: 'Toaster', emoji: '🍞' },
  { word: 'Umbrella', emoji: '☂️' },
  { word: 'Accordion', emoji: '🪗' },
  { word: 'Origami', emoji: '🦢' },
  { word: 'Domino', emoji: '🁡' },
  { word: 'Zeppelin', emoji: '🎈' },
  { word: 'Periscope', emoji: '🔭' },
  { word: 'Metronome', emoji: '🎵' },
];

// ──────────────────────────────────────────────
// Question template system
// ──────────────────────────────────────────────

interface QuestionTemplate {
  template: string;
  slots: Record<string, readonly string[]>;
}

const CREATURES = [
  'squirrels', 'octopi', 'ravens', 'jellyfish', 'chameleons', 'pangolins',
  'axolotls', 'tardigrades', 'mantis shrimp', 'platypuses', 'cuttlefish',
  'narwhals', 'capybaras', 'red pandas', 'sea otters', 'flamingos',
  'hummingbirds', 'elephants', 'crows', 'dolphins', 'owls', 'foxes',
  'penguins', 'sloths', 'lemurs', 'wombats', 'quokkas', 'raccoons',
] as const;

const CREATURE_SINGULAR = [
  'squirrel', 'octopus', 'raven', 'jellyfish', 'chameleon', 'pangolin',
  'axolotl', 'tardigrade', 'mantis shrimp', 'platypus', 'cuttlefish',
  'narwhal', 'capybara', 'red panda', 'sea otter', 'flamingo',
  'hummingbird', 'elephant', 'crow', 'dolphin', 'owl', 'fox',
  'penguin', 'sloth', 'lemur', 'wombat', 'quokka', 'raccoon',
] as const;

const OBJECTS = [
  'teapot', 'umbrella', 'grandfather clock', 'typewriter', 'compass',
  'kaleidoscope', 'music box', 'snow globe', 'wind chime', 'sundial',
  'metronome', 'prism', 'hourglass', 'candelabra', 'weather vane',
  'periscope', 'gyroscope', 'sextant', 'abacus', 'theremin',
  'lava lamp', 'paper lantern', 'pocket watch', 'crystal ball', 'astrolabe',
] as const;

const ABSTRACT_NOUNS = [
  'nostalgia', 'déjà vu', 'serendipity', 'melancholy', 'wanderlust',
  'euphoria', 'solitude', 'anticipation', 'regret', 'wonder',
  'silence', 'chaos', 'symmetry', 'infinity', 'entropy',
  'gravity', 'time', 'consciousness', 'irony', 'ambiguity',
  'patience', 'jealousy', 'hope', 'dread', 'curiosity',
  'boredom', 'whimsy', 'defiance', 'tranquility', 'absurdity',
] as const;

const ACTIONS = [
  'compose symphonies', 'write poetry', 'paint watercolors', 'solve riddles',
  'build furniture', 'juggle', 'do stand-up comedy', 'practice origami',
  'code in JavaScript', 'bake soufflés', 'play chess', 'conduct orchestras',
  'write memoirs', 'brew coffee', 'negotiate treaties', 'design bridges',
  'teach philosophy', 'curate museums', 'pilot submarines', 'forecast weather',
] as const;

const QUALITIES = [
  'talented', 'insufferable', 'philosophical', 'dramatic', 'meticulous',
  'chaotic', 'graceful', 'pedantic', 'whimsical', 'controversial',
  'understated', 'prolific', 'reluctant', 'enthusiastic', 'cynical',
  'optimistic', 'methodical', 'spontaneous', 'stoic', 'theatrical',
] as const;

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

const DAYS = [
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
] as const;

const INSTRUMENTS = [
  'a theremin', 'a banjo', 'a pipe organ', 'a didgeridoo', 'a harpsichord',
  'a kazoo', 'a glockenspiel', 'an accordion', 'a sitar', 'wind chimes',
  'a hurdy-gurdy', 'a jaw harp', 'a glass harmonica', 'a steel drum', 'a lute',
] as const;

const PROFESSIONS = [
  'accountant', 'librarian', 'detective', 'architect', 'diplomat',
  'cartographer', 'sommelier', 'archivist', 'meteorologist', 'locksmith',
  'paleontologist', 'choreographer', 'apothecary', 'lighthouse keeper', 'gondolier',
] as const;

const CONSTRAINTS = [
  'only verbs', 'exactly seven words', 'the vocabulary of a five-year-old',
  'only questions', 'words that start with the letter S', 'cooking metaphors',
  'nautical terminology', 'words borrowed from other languages',
  'only sounds', 'mathematical expressions', 'only textures',
  'dance moves', 'weather terminology', 'architectural terms', 'only gestures',
] as const;

const SEASONS = [
  'spring', 'summer', 'autumn', 'winter',
  'the rainy season', 'the harvest moon', 'the summer solstice', 'the vernal equinox',
] as const;

const FOODS = [
  'a hotdog', 'a taco', 'cereal', 'a dumpling', 'a croissant',
  'soup', 'a burrito', 'a crepe', 'sushi', 'a calzone',
  'a pop-tart', 'a wrap', 'a quesadilla', 'pho', 'a sandwich',
] as const;

export const QUESTION_TEMPLATES: readonly QuestionTemplate[] = [
  // ── Animal hypotheticals ──
  {
    template: 'If {creatures} could {action}, which species would be the most {quality}?',
    slots: { creatures: CREATURES, action: ACTIONS, quality: QUALITIES },
  },
  {
    template: 'What do you think {creatures} call their dreams when no one is listening?',
    slots: { creatures: CREATURES },
  },
  {
    template: 'If a {creature} could be any {profession}, what would its first day on the job look like?',
    slots: { creature: CREATURE_SINGULAR, profession: PROFESSIONS },
  },
  {
    template: 'Do {creatures} experience {abstract}, or is that purely a human delusion?',
    slots: { creatures: CREATURES, abstract: ABSTRACT_NOUNS },
  },
  {
    template: 'If you had to explain {abstract} to a {creature}, how would you begin?',
    slots: { abstract: ABSTRACT_NOUNS, creature: CREATURE_SINGULAR },
  },
  {
    template: 'If {creatures} held elections, what would their single-issue platform be?',
    slots: { creatures: CREATURES },
  },
  {
    template: 'What {profession} would a {creature} secretly excel at, and why?',
    slots: { profession: PROFESSIONS, creature: CREATURE_SINGULAR },
  },
  {
    template: 'If a {creature} wrote a self-help book, what would the title be?',
    slots: { creature: CREATURE_SINGULAR },
  },
  // ── Object philosophy ──
  {
    template: 'Is a {object} capable of {abstract}, or does it merely exist through time?',
    slots: { object: OBJECTS, abstract: ABSTRACT_NOUNS },
  },
  {
    template: 'If you could interview a {object}, what would be the first question you asked?',
    slots: { object: OBJECTS },
  },
  {
    template: 'What would a {object} dream about if it could sleep?',
    slots: { object: OBJECTS },
  },
  {
    template: 'If every {object} in the world became sentient at midnight, what would happen by morning?',
    slots: { object: OBJECTS },
  },
  {
    template: 'Does a {object} know it is a {object}, or is self-awareness overrated?',
    slots: { object: OBJECTS },
  },
  {
    template: 'If a {object} and a {creature} had a conversation, who would talk more?',
    slots: { object: OBJECTS, creature: CREATURE_SINGULAR },
  },
  // ── Cosmic / scale ──
  {
    template: 'What percentage of the world\'s {creatures} are feeling {quality} during the month of {month}?',
    slots: { creatures: CREATURES, quality: QUALITIES, month: MONTHS },
  },
  {
    template: 'If the moon could send one postcard to Earth, what would it say?',
    slots: {},
  },
  {
    template: 'What temperature is the exact midpoint between {abstract_a} and {abstract_b}, in Kelvin?',
    slots: { abstract_a: ABSTRACT_NOUNS, abstract_b: ABSTRACT_NOUNS },
  },
  {
    template: 'If you could measure {abstract} in teaspoons, how many would fit in a typical {day}?',
    slots: { abstract: ABSTRACT_NOUNS, day: DAYS },
  },
  {
    template: 'If gravity took a personal day, what would be the most unexpected consequence?',
    slots: {},
  },
  {
    template: 'Is the universe more like a {object} or a {creature}, and why?',
    slots: { object: OBJECTS, creature: CREATURE_SINGULAR },
  },
  // ── Sensory metaphors ──
  {
    template: 'Describe the color of {abstract} without using the names of any colors.',
    slots: { abstract: ABSTRACT_NOUNS },
  },
  {
    template: 'If {abstract} had a sound, what instrument would play it?',
    slots: { abstract: ABSTRACT_NOUNS },
  },
  {
    template: 'What does {abstract} taste like on a {day} afternoon?',
    slots: { abstract: ABSTRACT_NOUNS, day: DAYS },
  },
  {
    template: 'If you could bottle the feeling of {abstract}, what would the label say?',
    slots: { abstract: ABSTRACT_NOUNS },
  },
  {
    template: 'What texture would {abstract} have if you could run your fingers through it?',
    slots: { abstract: ABSTRACT_NOUNS },
  },
  {
    template: 'Describe the smell of {abstract} using {constraint}.',
    slots: { abstract: ABSTRACT_NOUNS, constraint: CONSTRAINTS },
  },
  // ── Tech / science absurd ──
  {
    template: 'If algorithms had personalities, what kind of person would a sorting algorithm be at a dinner party?',
    slots: {},
  },
  {
    template: 'What error message would the universe display if {abstract} suddenly stopped working?',
    slots: { abstract: ABSTRACT_NOUNS },
  },
  {
    template: 'If you had to debug {abstract}, where would you set the first breakpoint?',
    slots: { abstract: ABSTRACT_NOUNS },
  },
  {
    template: 'What programming language would a {creature} prefer, and what would its first program do?',
    slots: { creature: CREATURE_SINGULAR },
  },
  {
    template: 'If you could write a function that returns the meaning of {abstract}, what would the input parameters be?',
    slots: { abstract: ABSTRACT_NOUNS },
  },
  {
    template: 'What would the stack trace look like if {abstract} threw an exception?',
    slots: { abstract: ABSTRACT_NOUNS },
  },
  // ── Hypothetical scenarios ──
  {
    template: 'If you could teach a {creature} to play {instrument}, what would the first concert sound like?',
    slots: { creature: CREATURE_SINGULAR, instrument: INSTRUMENTS },
  },
  {
    template: 'You discover that {food} has been sentient all along. What is your first reaction?',
    slots: { food: FOODS },
  },
  {
    template: 'If {season} were a person, what would their biggest personality flaw be?',
    slots: { season: SEASONS },
  },
  {
    template: 'If you could replace one law of physics with a polite suggestion, which would cause the most interesting chaos?',
    slots: {},
  },
  {
    template: 'You are given a {object} that answers one question truthfully. What do you ask it?',
    slots: { object: OBJECTS },
  },
  {
    template: 'If every {creature} on Earth simultaneously decided to {action}, what would change first?',
    slots: { creature: CREATURE_SINGULAR, action: ACTIONS },
  },
  {
    template: 'If ancient Romans had access to a {object}, what would they have invented?',
    slots: { object: OBJECTS },
  },
  {
    template: 'If you woke up tomorrow and {abstract} no longer existed, how would you notice?',
    slots: { abstract: ABSTRACT_NOUNS },
  },
  // ── Opinion / debate ──
  {
    template: 'Is {food} a sandwich? Defend your position.',
    slots: { food: FOODS },
  },
  {
    template: 'What is the optimal number of {object}s to own, and defend your answer rigorously?',
    slots: { object: OBJECTS },
  },
  {
    template: 'Rank these in order of trustworthiness: a {creature}, a {object}, and a gentle breeze.',
    slots: { creature: CREATURE_SINGULAR, object: OBJECTS },
  },
  {
    template: 'At what exact point does a pile of sand become a heap? Be as precise as possible.',
    slots: {},
  },
  {
    template: 'Is it more important for a {object} to be {quality_a} or {quality_b}?',
    slots: { object: OBJECTS, quality_a: QUALITIES, quality_b: QUALITIES },
  },
  {
    template: 'If you had to eliminate one {month} from the calendar forever, which would cause the least chaos?',
    slots: { month: MONTHS },
  },
  // ── Describe / create ──
  {
    template: 'Describe {abstract} using {constraint}.',
    slots: { abstract: ABSTRACT_NOUNS, constraint: CONSTRAINTS },
  },
  {
    template: 'Write a haiku about what a {creature} thinks about during {season}.',
    slots: { creature: CREATURE_SINGULAR, season: SEASONS },
  },
  {
    template: 'Invent a word for the feeling you get when a {object} does something unexpected, and define it.',
    slots: { object: OBJECTS },
  },
  {
    template: 'If {abstract} were a type of weather, what would the forecast say?',
    slots: { abstract: ABSTRACT_NOUNS },
  },
  {
    template: 'Compose a one-sentence eulogy for a retired {object}.',
    slots: { object: OBJECTS },
  },
  {
    template: 'If you could assign a {instrument} to represent every {day}, which pairings would you choose for {day_specific}?',
    slots: { instrument: INSTRUMENTS, day: DAYS, day_specific: DAYS },
  },
];

// ──────────────────────────────────────────────
// Security questions pool (40)
// ──────────────────────────────────────────────
export const SECURITY_QUESTIONS = [
  'What was the name of your first pet?',
  'In what city were you born?',
  "What is your mother's maiden name?",
  'What was the make of your first car?',
  'What is your favorite book?',
  'What street did you grow up on?',
  'What was your childhood nickname?',
  "What is your oldest sibling's middle name?",
  'In what city did your parents meet?',
  'What was the name of your first school?',
  'What was your favorite food as a child?',
  'What was the first concert you attended?',
  'What is the name of your favorite childhood friend?',
  'What was the first film you saw in a theater?',
  'What is your favorite sports team?',
  'What was the make of your first computer?',
  'What is the middle name of your youngest child?',
  'Where were you when you had your first kiss?',
  'What was the name of the street you lived on in third grade?',
  'What was the name of your first employer?',
  'What is the name of the town where your nearest grandparent was born?',
  "What was your maternal grandmother's maiden name?",
  'What is the name of the first beach you visited?',
  'What was the first album you purchased?',
  'What was the name of your first stuffed animal?',
  'What is your favorite meal to cook?',
  'What was the license plate number of your first car?',
  'What was the name of your elementary school mascot?',
  'In what city did you get your first job?',
  'What is the name of the hospital where you were born?',
  'What was the destination of your first airplane flight?',
  'What is the title of your favorite childhood TV show?',
  'What was the color of your first bicycle?',
  'What is the name of the first person you danced with?',
  'What is the last name of your favorite teacher?',
  'What was the first thing you learned to cook?',
  'In what city did you spend your honeymoon?',
  'What was the name of the road you lived on when you were ten?',
  'What was the name of your first pet fish?',
  'What was the first video game you ever played?',
] as const;

// ──────────────────────────────────────────────
// Helper functions
// ──────────────────────────────────────────────

/**
 * Uniform random integer in [0, n), from crypto.getRandomValues with rejection sampling so there is
 * no modulo bias. Names and colors aren't secret, but there's no reason to use a weak RNG anywhere.
 */
export function randomInt(n: number): number {
  if (!Number.isInteger(n) || n < 1 || n > 2 ** 32) throw new RangeError('randomInt needs 1 <= n <= 2^32');
  const limit = 2 ** 32 - (2 ** 32 % n);
  const buf = new Uint32Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0]! < limit) return buf[0]! % n;
  }
}

/** Pick one random element from an array. */
export function pick<T>(arr: readonly T[]): T {
  if (arr.length === 0) throw new RangeError('cannot pick from an empty array');
  return arr[randomInt(arr.length)]!;
}

/** Pick n unique random elements from an array (Fisher–Yates, unbiased). */
export function pickN<T>(arr: readonly T[], n: number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a.slice(0, n);
}

/** Deterministic pick based on a string seed (simple djb2 hash). */
export function seededPick<T>(arr: readonly T[], seed: string): T {
  let hash = 5381;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) + hash + seed.charCodeAt(i)) | 0;
  }
  return arr[Math.abs(hash) % arr.length]!;
}

/** Generate a random "Adjective Noun" name. */
export function generateName(): { name: string; emoji: string } {
  const adj = pick(ADJECTIVES);
  const noun = pick(NOUNS);
  return { name: `${adj} ${noun.word}`, emoji: noun.emoji };
}

/** Generate a random hex color. */
export function generateHexColor(): string {
  return '#' + randomInt(0x1000000).toString(16).padStart(6, '0').toUpperCase();
}

/** Generate a question from a random template, filling in slots. */
export function generateQuestion(exclude: string[] = []): string {
  const maxAttempts = 20;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const tmpl = pick(QUESTION_TEMPLATES);
    let q = tmpl.template;
    for (const [slot, words] of Object.entries(tmpl.slots)) {
      q = q.replace(`{${slot}}`, pick(words));
    }
    if (!exclude.includes(q)) return q;
  }
  // If we somehow can't avoid duplicates, just return the last generated one
  const tmpl = pick(QUESTION_TEMPLATES);
  let q = tmpl.template;
  for (const [slot, words] of Object.entries(tmpl.slots)) {
    q = q.replace(`{${slot}}`, pick(words));
  }
  return q;
}
