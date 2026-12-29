#!/usr/bin/env python3
"""One-pass mechanical split of executeSingleNode into src/engine/handlers/."""
import re, os, sys

ROOT = "/mnt/q/Projects/prosegraph-studio"
SRC = os.path.join(ROOT, "src/engine/dagRunner.ts")
HDIR = os.path.join(ROOT, "src/engine/handlers")
lines = open(SRC).read().split("\n")  # 0-indexed; tool line numbers are 1-indexed

# ---------- string-aware brace matcher (mode-stack; handles nested templates) ----------
def match_brace(i, j=None):
    """Index of the line holding the { opened on/after lines[i]... matching }."""
    stack = []          # entries: 'LC','BC',"'",'"','TPL','B','SUB'
    target = object()   # sentinel for the FIRST '{' we are hunting
    found = False
    prev_sig = "("      # last significant char in code context (regex-vs-division heuristic)
    while i < len(lines):
        line = lines[i]
        k = j if j is not None else 0
        j = None
        while k < len(line):
            c = line[k]; n = line[k + 1] if k + 1 < len(line) else ""
            top = stack[-1] if stack else None
            if top == "LC":
                if c == "\n":
                    stack.pop()
            elif top == "BC":
                if c == "*" and n == "/":
                    stack.pop(); k += 1
            elif top in ("'", '"'):
                if c == "\\":
                    k += 1
                elif c == top:
                    stack.pop()
            elif top == "TPL":
                if c == "\\":
                    k += 1
                elif c == "`":
                    stack.pop()
                elif c == "$" and n == "{":
                    stack.append("SUB"); k += 1
            else:  # top in (None, 'B', 'SUB') -> code context
                if c == "/" and n == "/":
                    stack.append("LC"); k += 1
                elif c == "/" and n == "*":
                    stack.append("BC"); k += 1
                elif c == "/" and prev_sig in "(,=:[!&|?{};\n" + "":
                    # regex literal: consume to its closing / (chars classes and \-escapes included)
                    kk = k + 1; incls = False
                    while kk < len(line):
                        cc = line[kk]
                        if cc == "\\": kk += 2; continue
                        if incls:
                            if cc == "]": incls = False
                        elif cc == "[": incls = True
                        elif cc == "/": break
                        kk += 1
                    k = kk + 1  # past closing slash (flags scanned normally; they are word chars)
                    prev_sig = ")"
                    continue
                elif c in ("'", '"'):
                    stack.append(c)
                elif c == "`":
                    stack.append("TPL")
                elif c == "{":
                    if not found:
                        found = True
                        stack.append(target)
                    else:
                        stack.append("B")
                elif c == "}":
                    if stack and stack[-1] == "SUB":
                        stack.pop()
                    elif stack and stack[-1] is target:
                        rest = line[k + 1:]
                        if "{" in rest:
                            # return-type object brace: `function f(x): { ... } {` - the real
                            # block opens later on this same line; re-arm the target there
                            stack.pop(); found = False
                        else:
                            return i  # the matching close of our block
                    elif stack and stack[-1] == "B":
                        stack.pop()
                if c not in " \t\r":
                    prev_sig = c
            k += 1
        if stack and stack[-1] == "LC":
            stack.pop()
        i += 1
    raise SystemExit(f"unbalanced from line {i}")

# ---------- import map ----------
head = "\n".join(lines[:43])
imports = []  # list of (statement_text, [names])
for m in re.finditer(r'import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+[\'"]([^\'"]+)[\'"];', head, re.S):
    names = [re.sub(r'^type\s+', '', n.strip()) for n in m.group(1).split(",") if n.strip()]
    imports.append((m.group(2), names, m.group(0)))
for m in re.finditer(r'import\s+(\w+)\s+from\s+[\'"]([^\'"]+)[\'"];', head):
    imports.append((m.group(2), [m.group(1)], m.group(0)))
name2mod = {}
for mod, names, _ in imports:
    for n in names:
        name2mod[n] = mod

# ---------- locate branches ----------
branch_re = re.compile(r"^  if \(type === (.*?)\) \{")
branches = []  # (condtext, start_idx)
for i, ln in enumerate(lines[380:2462], start=380):
    m = branch_re.match(ln)
    if m:
        branches.append((m.group(1), i))
print("branches found:", len(branches))
ends = [match_brace(s) for _, s in branches]
for k in range(len(branches) - 1):
    assert ends[k] < branches[k+1][1], f"branch {branches[k]} overlaps next"
    between = "\n".join(lines[ends[k]+1:branches[k+1][1]])
    assert not re.search(r"^\s*[^/\s]", between, re.M), f"non-comment code between branches at {ends[k]}: {between[:120]}"
tail_idx = branches[-1][1]
# tail: after last branch ends, function closes at first "^  return"
last_end = ends[-1]
tail_code = "\n".join(lines[last_end+1:2462])
assert "return { primary: '' };" in tail_code

# NONFICTION_FORMS const (used only by isNonfictionForm) moves with it
nf_start = next(i for i, ln in enumerate(lines) if ln.startswith("const NONFICTION_FORMS"))
nf_end = next(i for i in range(nf_start, len(lines)) if lines[i].rstrip().endswith("]);"))
NONFICTION_BLOCK = lines[nf_start:nf_end + 1]

# ---------- helper defs to move ----------
helper_names = ["collectCanvasCanonContext", "resolveContextBudget", "isNonfictionForm", "resolvePipelineForm", "stripCodeFence", "offlineScaffold"]
helper_srcs = {}
for hn in helper_names:
    for i, ln in enumerate(lines):
        if re.match(rf"^(export )?(async )?function {hn}\b", ln) or re.match(rf"^(export )?const {hn}\b", ln):
            # find end: brace match on first { after start, or single line with ;
            seg_start = i
            bl = next(j for j in range(i, len(lines)) if "{" in lines[j] or lines[j].rstrip().endswith(";"))
            if lines[bl].rstrip().endswith(";") and "{" not in lines[bl]:
                seg = lines[seg_start:bl+1]
            else:
                be = match_brace(bl)
                seg = lines[seg_start:be+1]
            helper_srcs[hn] = seg
            break
    assert hn in helper_srcs, hn

# ---------- grouping ----------
GROUPS = {
 "fictionNodes": ["worldSetting","deepCharacter","loreHistory","itemArtifact","faction","timelineState","beatSheet","dndEncounter","comicPageGuide","whatIfSplitter","memoryBank"],
 "voiceNodes": ["voiceDna","voiceRules","authorStyleProfile"],
 "auditNodes": ["antiSlopBlacklist","slopGate","hostileAuditor","surgicalRewriter","researchFileLock","importedDraft"],
 "studioNodes": ["manuscriptStudio","aiSynthesizer","bookStyleTransposer","chatArchitect"],
 "coderLane": ["codeForge","codeAudit","codeRun"],
 "mediaOps": ["assetVault","sculptOp","pageRender"],
 "opsNodes": ["googleWorkspace","emailClient","webBrowser","officeDoc","spreadsheetGrid","databaseQuery","stickyNote","calendarNode","workTracker","invoiceNode","messagingHub","universalWebhook","kanbanTaskBoard","raidRiskMatrix","meetingMinutesExtractor","sopApprovalGate"],
 "legalNodes": ["legalCrossRef","piiRedactionVault","contractPlaybookRedliner","factChronologyBuilder","citationStatuteVerifier","intakeDocumentAssembler"],
 "publishNodes": ["batchChapterRunner","vectorVaultSearch","modelArenaComparator","epubTypesetter"],
}
def group_of(cond):
    first = re.search(r"'([A-Za-z0-9_]+)'", cond).group(1)
    for g, members in GROUPS.items():
        if any(re.fullmatch(f"'{mm}'", c.strip()) for c in re.findall(r"'([A-Za-z0-9_]+)'", cond) for mm in [c.strip().strip("'") for c in [c]]) or first in members:
            return g
    return None
def gname(cond):
    return re.findall(r"'([A-Za-z0-9_]+)'", cond)[0]

os.makedirs(HDIR, exist_ok=True)
all_local_names = set(helper_names) | set(re.findall(r"^(?:export )?(?:async )?function (\w+)", "\n".join(lines), re.M)) | set(re.findall(r"^(?:export )?const (\w+)\s*[:=]", "\n".join(lines), re.M))

def free_names(body):
    toks = set(re.findall(r"\b([a-zA-Z_][A-Za-z0-9_]*)\b", body))
    return toks

destr = ("  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot,"
         " upstreamVoiceMetrics, signal, onStream } = ctx;\n  const f = node.data.fields;")

files = {g: [] for g in GROUPS}
assigned = set()
for (cond, s), e in zip(branches, ends):
    g = group_of(cond)
    assert g, f"ungrouped branch: {cond}"
    body = lines[s+1:e]
    btxt = "\n".join(body)
    body_list = body
    used = free_names(btxt)
    need_engine = sorted({n for n in used if n in name2mod})
    need_helpers = sorted({n for n in used if n in helper_names})
    other_local = sorted({n for n in used if n in all_local_names and n not in name2mod and n not in helper_names})
    name = re.sub(r"[^A-Za-z0-9]", "", "".join(re.findall(r"'([A-Za-z0-9_]+)'", cond)))
    files[g].append((name, cond, body_list, need_engine, need_helpers, other_local))
    assigned.add(name)

def emit(g, items):
    mods = {}
    helper_use = set(); local_use = set()
    for _, _, _, ne, nh, ol in items:
        for n in ne: mods.setdefault(name2mod[n], set()).add(n)
        helper_use.update(nh); local_use.update(ol)
    out = [f"// AUTO-EXTRACTED from dagRunner.ts executeSingleNode ({g}). Branch bodies are byte-identical;",
           "// the split moved them, it did not rewrite them. NodeHandlers are looked up by node type.",
           "import type { NodeExecContext, NodeExecResult, NodeHandler } from './context';",
           "import { " + ", ".join(sorted(helper_use)) + " } from './context';" if helper_use else None]
    out = [l for l in out if l]
    for mod, names in sorted(mods.items()):
        out.append(f"import {{ {', '.join(sorted(names))} }} from '{mod}';")
    assert not local_use, f"unmoved local helpers in {g}: {sorted(local_use)}"
    out.append("")
    keys_seen = set()
    maplines = []
    bodylines = []
    for name, cond, btxt, _, _, _ in items:
        conds = re.findall(r"'([A-Za-z0-9_]+)'", cond)
        for cn in conds:
            assert cn not in keys_seen, f"type {cn} claimed by two branches (order would matter)"
            keys_seen.add(cn)
        fn = conds[0][0].lower() + conds[0][1:] + "Handler"
        bodylines.append(f"async function {fn}(ctx: NodeExecContext): Promise<NodeExecResult> {{")
        bodylines.append(destr)
        bodylines += [l for l in btxt]
        bodylines.append("}")
        bodylines.append("")
        for cn in conds:
            maplines.append(f"  {cn}: {fn},")
    out.append("// one entry per node type; compound conditions map every type they matched")
    out.append("export const HANDLERS: Record<string, NodeHandler> = {")
    out += maplines
    out.append("};")
    out.append("")
    out += bodylines
    open(os.path.join(HDIR, g + ".ts"), "w").write("\n".join(out) + "\n")
    for name, cond, _, _, _, ol in items:
        for o in ol:
            pass
    return local_use

all_local_deps = set()
for g, items in files.items():
    all_local_deps |= emit(g, items)

# registry
reg = ["import type { NodeHandler } from './context';"]
spread = []
for g in GROUPS:
    reg.append(f"import {{ HANDLERS as {g} }} from './{g}';")
    spread.append(f"  ...{g},")
reg += ["", "export const NODE_HANDLERS: Record<string, NodeHandler> = {"] + spread + ["};", ""]
open(os.path.join(HDIR, "registry.ts"), "w").write("\n".join(reg))

# context.ts: types + helpers (helpers' own deps computed)
helper_block = []
hmods = {}
for hn in helper_names:
    seg = helper_srcs[hn]
    stxt = "\n".join(seg)
    for n in free_names(stxt):
        if n in name2mod and n != hn:
            hmods.setdefault(name2mod[n], set()).add(n)
ctx = ["// Shared types for the node handlers, plus the four context helpers that moved out of",
       "// dagRunner.ts with them (dagRunner re-exports them; nothing else imports them cross-file).",
       "import type { PlatformAdapter } from '@/adapters/types';",
       "import type { ArtifactForm, StudioEdge, StudioMode, StudioNode, VoiceDnaMetrics } from '../types';",
       "import { isArtifactForm } from '../writingStandards';",
       "import type { resolveModelConfig } from '../modelRouter';",
       ""]
for mod, names in sorted(hmods.items()):
    ctx.append(f"import {{ {', '.join(sorted(names))} }} from '{mod}';")
ctx += ["",
"export interface NodeExecContext {",
"  node: StudioNode;",
"  edges: StudioEdge[];",
"  nodeMap: Map<string, StudioNode>;",
"  incoming: Record<string, string[]>;",
"  mode: StudioMode;",
"  modelCfg: ReturnType<typeof resolveModelConfig>;",
"  adapter: PlatformAdapter;",
"  projectRoot?: string | null;",
"  upstreamVoiceMetrics: VoiceDnaMetrics | null;",
"  signal?: AbortSignal;",
"  onStream: (accumulated: string) => void;",
"}",
"",
"export interface NodeExecResult {",
"  primary: string;",
"  secondary?: string;",
"  byHandle?: Record<string, string>;",
"  metrics?: Record<string, string | number | boolean>;",
"  voiceMetrics?: VoiceDnaMetrics;",
"  blocked?: boolean;",
"}",
"",
"export type NodeHandler = (ctx: NodeExecContext) => Promise<NodeExecResult>;",
""]
for hn in helper_names:
    ctx += helper_srcs[hn] + [""]
ctx += NONFICTION_BLOCK + [""]
open(os.path.join(HDIR, "context.ts"), "w").write("\n".join(ctx))

# ---------- rewrite dagRunner ----------
# delete helper defs
delete_ranges = []
for hn in helper_names:
    seg = helper_srcs[hn]
    st = "\n".join(seg)
    full = "\n".join(lines)
    idx = full.index(st)
    delete_ranges.append((idx, idx + len(st)))
# delete branch zone 394..last branch end (1-indexed lines[branches[0][1]] .. lines[ends[-1]])
zone_start = branches[0][1]; zone_end = ends[-1]
new = lines[:zone_start] + [
  "  // Every node type dispatches through the handler registry (src/engine/handlers/). Adding a",
  "  // vertical adds a handler file, never an `if (type ===` here.",
  "  const handler = NODE_HANDLERS[type];",
  "  if (handler) return handler(ctx);",
  "",
] + lines[zone_end+1:]
src_txt = "\n".join(new)
for st, en in sorted(delete_ranges, key=lambda r: -r[0]):
    src_txt = src_txt[:st] + src_txt[en:]
src_txt = src_txt.replace("import { runSlopGate } from './slopGate';",
    "import { NODE_HANDLERS } from './handlers/registry';\nimport { runSlopGate } from './slopGate';")
# delete the NONFICTION_FORMS const (moved into context.ts)
full_txt = "\n".join(src_txt.split("\n"))
nf_txt = "\n".join(NONFICTION_BLOCK)
if nf_txt in full_txt:
    full_txt = full_txt.replace(nf_txt + "\n", "", 1)
    src_txt = full_txt
# re-export moved helpers for API stability
src_txt = src_txt.rstrip() + "\n\n" + "\n".join([
"// Moved into the handlers module with the dispatch split; re-exported so anything that",
"// imported them from the engine entry point keeps working.",
f"export {{ {', '.join(helper_names)} }} from './handlers/context';", ""])
open(SRC, "w").write(src_txt)

print("branches:", len(branches), "| groups:", {g: len(v) for g, v in files.items()})
print("cross-file local deps (must be empty or fixed):", sorted(all_local_deps))
print("done")
