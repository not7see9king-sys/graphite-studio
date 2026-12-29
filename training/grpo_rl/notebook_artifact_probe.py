import json

nb = json.load(open('/mnt/q/Projects/prosegraph-studio/training/grpo_rl/Graphite_GRPO_SlopGate_RL_Colab.ipynb'))
cell = next(''.join(c['source']) for c in nb['cells'] if 'def structure_gate_reward' in ''.join(c['source']))

ns = {'__name__': '__probe__'}
setup = (
    "import json\n"
    "def extract_text(c):\n"
    "    return c if isinstance(c, str) else str(c)\n"
)
exec(compile(setup, '<setup>', 'exec'), ns)
exec(compile(cell, '<artifact-cell>', 'exec'), ns)

good = "The harbour wall held the salt and the quiet for a hundred winters. " * 130
short = "Salt crusted the wheel. Mara turned it once."
r = ns['structure_gate_reward']([good, short])
print("rewards:", r)
s_rep = ns['_artifact_structure'](good, 'novel-chapter')
print("gate:", s_rep and (s_rep['verdict'], s_rep['words'], s_rep['rules_version']))
v_rep = ns['_artifact_voice'](good)
print("prose:", v_rep and (v_rep['rhythm_profile'], v_rep['rules_version']))
assert r[1] < 0, "far-below-form completion must score negative"
assert abs(r[0] - 0.8) < 1e-9, "passing prose must earn the +0.8 structure term"
print("COLOB-PARITY PROBE OK")
