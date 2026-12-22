export interface BeatTemplate {
  id: string;
  name: string;
  category: string;
  beats: string;
}

export const BEAT_TEMPLATES: BeatTemplate[] = [
  {
    id: 'three-act',
    name: 'Three-Act Scene Arc',
    category: 'Fiction',
    beats: '1. Goal: Character enters wanting one concrete thing.\n2. Friction: An obstacle or person blocks the direct path.\n3. Turn: New physical evidence or choice raises the cost.\n4. Cut: Scene ends on a concrete image or irreversible consequence.',
  },
  {
    id: 'save-the-cat',
    name: 'Save the Cat (Opening / Catalyst)',
    category: 'Fiction',
    beats: '1. Opening Image: Ground the ordinary world in one sensory habit.\n2. Theme Stated: Someone drops a casual remark hinting at the core flaw.\n3. Catalyst: An external event breaks routine.\n4. Debate: Character resists the cost before stepping over the threshold.',
  },
  {
    id: 'story-circle',
    name: 'Dan Harmon Story Circle',
    category: 'Fiction',
    beats: '1. Zone of Comfort -> 2. Need/Want -> 3. Unfamiliar Situation -> 4. Adapt -> 5. Find It -> 6. Pay Heavy Price -> 7. Return -> 8. Changed.',
  },
  {
    id: 'mystery-three-clue',
    name: 'Mystery Three-Clue Scene',
    category: 'Mystery / TTRPG',
    beats: '1. Crime/Anomaly: Establish the physical impossibility.\n2. Clue A (Obvious): Visible object pointing to suspect/location.\n3. Clue B (Social): Contradiction in a witness statement.\n4. Clue C (Hidden): Forensic or environmental trace confirming the truth.',
  },
  {
    id: 'kishotenketsu',
    name: 'Kishōtenketsu (4-Beat Twist)',
    category: 'Fiction',
    beats: '1. Ki (Introduction): Establish two quiet details.\n2. Shō (Development): Deepen the routine without conflict.\n3. Ten (Twist): Introduce an unrelated angle that reframes everything.\n4. Ketsu (Reconciliation): Show the quiet new equilibrium.',
  },
  {
    id: 'romance-tension',
    name: 'Romance Push-Pull Beat',
    category: 'Fiction',
    beats: '1. Forced Proximity: Shared task or tight space.\n2. Competence Spark: One notices a specific, unguarded trait in the other.\n3. Wound Collision: An old defense mechanism snaps shut.\n4. Unresolved Residue: One small physical gesture lingers after they part.',
  },
  {
    id: 'nonfiction-argument',
    name: 'Non-Fiction Thesis & Proof',
    category: 'Non-Fiction',
    beats: '1. Concrete Hook: Start with a real case, number, or failure—no throat-clearing.\n2. Conventional Wisdom: State what most people assume.\n3. Structural Reversal: Present primary evidence breaking that assumption.\n4. Actionable Takeaway: Concrete steps or decision matrix.',
  },
  {
    id: 'academic-imrad',
    name: 'Academic IMRaD Section',
    category: 'Academic',
    beats: '1. Research Gap & Hypothesis\n2. Methodology & Controls\n3. Quantitative / Empirical Findings\n4. Limitations & Implications',
  },
  {
    id: 'youtube-retention',
    name: 'Video Essay / YouTube Retention Arc',
    category: 'Scripts',
    beats: '1. 0:00 Cold Open Hook (visual contradiction + stakes)\n2. 0:30 Context Setup (fast cuts, concrete artifact)\n3. 2:00 Escalation / Investigation Loop\n4. 6:00 Payoff & Re-frame\n5. Final Line (sharp close, zero "like and subscribe" begging)',
  },
];
