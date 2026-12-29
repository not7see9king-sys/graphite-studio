#!/usr/bin/env python3
"""Split useStudioStore.ts object literal into zustand slice files. Mechanical:
entries move verbatim; only wrappers/imports are generated."""
import re, os, glob

ROOT = "/mnt/q/Projects/prosegraph-studio"
P = os.path.join(ROOT, "src/store/useStudioStore.ts")
SDIR = os.path.join(ROOT, "src/store/slices")
text = open(P).read()
lines = text.split("\n")

# ---- mode-stack scanner: find matching close of "({" from an index ----
def scan_object_open(idx):
    """return (open_line, open_col) of the ( that starts the object paren-form, given text"""
    pass

def split_top_entries(s, start, end):
    """Return list of (name, entry_text) for object-literal entries at depth 0 between char offsets."""
    depth = 0
    i = start
    entries = []
    seg_start = start
    mode = None  # None | "'" | '"' | '`' | '//' | '/*'
    while i < end:
        c = s[i]; n = s[i+1] if i+1 < len(s) else ''
        if mode == "//":
            if c == "\n": mode = None
            i += 1; continue
        if mode == "/*":
            if c == "*" and n == "/": mode = None; i += 2; continue
            i += 1; continue
        if mode in ("'", '"', '`'):
            if c == "\\": i += 2; continue
            if c == mode: mode = None
            elif c == "`" and False: pass
            i += 1; continue
        if c == "/" and n == "/": mode = "//"; i += 2; continue
        if c == "/" and n == "*": mode = "/*"; i += 2; continue
        if c in "'\"`": mode = c; i += 1; continue
        if c in "([{": depth += 1
        elif c in ")]}":
            depth -= 1
        elif c == "," and depth == 0 and seg_start is not None:
            entries.append(s[seg_start:i])
            seg_start = i + 1
        i += 1
    if seg_start is not None and s[seg_start:end].strip():
        entries.append(s[seg_start:end])
    return entries

def entry_name(e):
    m = re.match(r"\s*(?:\/\/[^\n]*\n\s*)*(\w+)\s*:", e)
    return m.group(1) if m else None

# locate the create body: `immer((set, get) => ({` ... `}))`
mo = re.search(r"immer\(\(set, get\) => \(\{", text)
assert mo
open_idx = mo.end() - 1  # the {
# walk to matching }
depth = 0; i = open_idx; mode = None
while i < len(text):
    c = text[i]; n = text[i+1] if i+1 < len(text) else ''
    if mode == "//":
        if c == "\n": mode = None
    elif mode == "/*":
        if c == "*" and n == "/": mode = None; i += 2; continue
    elif mode in ("'", '"', '`'):
        if c == "\\": i += 2; continue
        if c == mode: mode = None
    else:
        if c == "/" and n == "/": mode = "//"
        elif c == "/" and n == "*": mode = "/*"
        elif c in "'\"`": mode = c
        elif c == "{": depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0: break
    i += 1
close_idx = i
entries = split_top_entries(text, open_idx + 1, close_idx)
named = [(entry_name(e), e) for e in entries]
bad = [e for nm, e in named if nm is None and e.strip() and not e.strip().startswith("//")]
print("entries:", len(entries), "| unnamed:", len(bad))
if bad:
    for b in bad[:3]: print("  UNNAMED:", b[:80].replace("\n", " "))

# ---- concerns (explicit entry names, not substring fuzz) ----
GROUPS = {
 "graph":     ["projectTitle","projectRoot","activePresetId","activeDocumentPath","nodes","edges","selectedNodeId","historyPast","historyFuture","isRunning","setProjectRoot","setProjectTitle","setActiveDocumentPath","loadPreset","tidyLayout","clearGraph","undo","redo","extractStateDelta","addNode","duplicateNode","saveAndDetachChapter","disconnectNodeWires","removeNode","updateNodeField","updateNodeData","togglePinNode","toggleLayoutPin","setNodes","setEdges","connectEdge","removeEdge","runPipeline"],
 "chat":      ["chatBusyNodeIds","sendChatMessage","relayChatToPeer"],
 "engine":    ["engineConfig","localEnv","setEngineConfig","refreshLocalEnvironment"],
 "ui":        ["mode","viewLayout","activeModal","availableUpdate","updateModalTab","activeDrawer","leftDrawerOpen","rightDrawer","pendingImport","folderReport","folderScanning","zenTargetNodeId","diffTargetNodeId","noteFullscreenNodeId","toastMessage","setMode","setAvailableUpdate","openUpdatesModal","setViewLayout","setActiveModal","setActiveDrawer","setLeftDrawerOpen","setRightDrawer","startDocumentImport","applyDocumentImport","scanProjectFolder","applyFolderLearningToCanvas","showToast","getCodexEntries"],
 "billing":   ["accountSession","setAccountSession","signOutAccount"],
 "packs":     ["enabledPacks","installedPackages","toggleWorkspacePack","installMarketplacePackage","uninstallMarketplacePackage"],
 "snapshots": ["snapshots","saveSnapshot","restoreSnapshot","deleteSnapshot"],
 "memory":    ["userMemories","hermesUserMd","savedMemoryBanks","addMemory","removeMemory","saveMemoryBankNode","loadMemoryBankIntoNode","spawnSavedMemoryBank","deleteSavedMemoryBank","absorbIntoMemoryBank","autoAbsorbMemoryBanks"],
 "theme":     ["themeState","styleState","selectTheme","tuneActiveTheme","resetThemePreset","createCustomTheme","deleteCustomTheme","importThemePreset","selectStyle","tuneActiveStyle","resetStylePreset","createCustomStyle","deleteCustomStyle","importStylePreset"],
 "calendar":  ["calendarEvents","calendarSyncMeta","addCalendarEvent","updateCalendarEvent","deleteCalendarEvent","importCalendarEvents","syncCalendarFromIcsUrl"],
}
ORDER = ["graph","chat","engine","ui","billing","packs","snapshots","memory","theme","calendar"]

ALL_G = {}
for g, ns in GROUPS.items():
    for n in ns: ALL_G[n] = g

def group_of(name):
    return ALL_G.get(name, "ui")

assign = {}
for nm, e in named:
    if nm is None: continue
    assign[nm] = group_of(nm)

# state-only fields (values not functions) default by group already; ensure core state in graph slice
print("group sizes:")
from collections import Counter
print(Counter(assign.values()))

# module helpers -> storeHelpers.ts: AUTODETECT every top-level const/function between the imports
# and the create call (interfaces/type aliases stay in the main file and are imported as types).
region_start = max(m.end() for m in re.finditer(r"^import[^;]+;", text, re.M)) + 1
region = text[region_start:text.index("export const useStudioStore")]
HELPER_NAMES = re.findall(r"^(?:const|function|let) (\w+)", region, re.M)
TYPE_NAMES = set(re.findall(r"^(?:export )?(?:interface|type) (\w+)", region, re.M))
TYPE_NAMES.add("StudioState")
print("auto helpers:", HELPER_NAMES)
print("types:", sorted(TYPE_NAMES))

# extract helper defs (line-based, brace-balanced via text scanner per def)
def extract_def(name):
    m = re.search(r"^(const|function|let) " + name + r"\b", text, re.M)
    st = m.start()
    # find body end: first line that is exactly "}" for functions, or balanced for consts
    if m.group(1) == "function":
        bi = text.index("{", st)
        d = 0; i = bi
        while True:
            cc = text[i]
            if cc == "'": i = re.match(r"'(?:\\.|[^'\\])*'", text[i:]).end() + i - 1
            elif cc == '"': i = re.match(r'"(?:\\.|[^"\\])*"', text[i:]).end() + i - 1
            elif cc == "`":
                tm = re.match(r"`(?:\\.|[^`\\])*`", text[i:])
                if tm: i = i + tm.end() - 1
            elif cc == "{": d += 1
            elif cc == "}":
                d -= 1
                if d == 0: return text[st:i+1]
            i += 1
    else:
        # const ... = ... ; ends at line whose stripped end is ';' or '];'
        j = st
        while j < len(text):
            eol = text.index("\n", j)
            if text[j:eol].rstrip().endswith((";", "];", ");", "},")):
                return text[st:eol]
            j = eol + 1
    raise SystemExit("def not found " + name)

helpers_src = {h: extract_def(h) for h in HELPER_NAMES}

# main file imports map
head = "\n".join(lines[:next(i for i, l in enumerate(lines) if "interface StudioState" in l)])
imports = {}
for m in re.finditer(r"import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+['\"]([^'\"]+)['\"]", head, re.S):
    for nm in m.group(1).split(","):
        nm = nm.strip()
        nm = re.sub(r"^type\s+", "", nm)
        nm = nm.split(" as ")[-1].strip()
        if nm: imports[nm] = m.group(2)
for m in re.finditer(r"import\s+(\w+)\s+from\s+['\"]([^'\"]+)['\"]", head):
    imports[m.group(1)] = m.group(2)
for m in re.finditer(r"import\s+type\s+\{([^}]*)\}\s+from\s+['\"]([^'\"]+)['\"]", head, re.S):
    for nm in m.group(1).split(","):
        nm = nm.strip().split(" as ")[-1].strip()
        if nm: imports[nm] = m.group(2)

TYPE_DEPS = set(imports.keys())
LOCAL_NAMES = set(HELPER_NAMES) | {"StudioState"}

os.makedirs(SDIR, exist_ok=True)

SETTER = """type Set = (recipe: (draft: StudioState) => void) => void;
type Get = () => StudioState;
"""

for g in ORDER:
    members = [(nm, e) for nm, e in named if nm and assign[nm] == g]
    if not members: continue
    def reind(e):
        ls = e.strip().rstrip(",").split("\n")
        outl = [ls[0]]
        for l2 in ls[1:]:
            outl.append(l2[2:] if l2.startswith("  ") else l2)
        return "\n".join(outl)
    body = "\n".join("  " + reind(e) + "," for _, e in members)
    used = set(re.findall(r"\b([A-Za-z_]\w*)\b", "\n".join(e for _, e in members)))
    need = sorted({n for n in used if n in imports and (imports[n].startswith('@/') or imports[n].startswith('.'))})
    imp_lines = []
    mods = {}
    for n in need:
        mods.setdefault(imports[n], []).append(n)
    for mod, ns in sorted(mods.items()):
        imp_lines.append(f"import {{ {', '.join(sorted(set(ns)))} }} from '{mod}';")
    need_helpers = sorted({n for n in used if n in HELPER_NAMES})
    if need_helpers:
        imp_lines.append(f"import {{ {', '.join(need_helpers)} }} from '../storeHelpers';")
    need_types = sorted({n for n in used if n in TYPE_NAMES})
    if need_types:
        imp_lines.append(f"import type {{ {', '.join(need_types)} }} from '../useStudioStore';")
    out = [f"// Slice: {g}. Entries moved verbatim from useStudioStore.ts by scripts/split-store.py;",
           "// the store composes these; behaviour and storage keys are unchanged.",
           "import type { StudioState } from '../useStudioStore';",
           *imp_lines, "",
           SETTER, "",
           f"export const create{g[0].upper() + g[1:]}Slice = (set: Set, get: Get): Partial<StudioState> => ({{",
           body,
           "});", ""]
    open(os.path.join(SDIR, g + "Slice.ts"), "w").write("\n".join(out))
    print("wrote", g, len(members), "entries")

# storeHelpers.ts
all_used = set(re.findall(r"\b([A-Za-z_]\w*)\b", "\n".join(helpers_src.values())))
mods = {}
for n in sorted(all_used & set(imports.keys())):
    mods.setdefault(imports[n], []).append(n)
hh = ["// Module-scope helpers shared between slices and the store root.",
      "// Moved verbatim by scripts/split-store.py."]
for mod, ns in sorted(mods.items()):
    hh.append(f"import {{ {', '.join(sorted(set(ns)))} }} from '{mod}';")
hh += [""]
for h in HELPER_NAMES:
    src_def = helpers_src[h]
    if not src_def.startswith("export"):
        src_def = "export " + src_def
    hh.append(src_def)
    hh.append("")
open(os.path.join(ROOT, "src/store/storeHelpers.ts"), "w").write("\n".join(hh))
print("wrote storeHelpers")

# ---------- rewrite the store root ----------
new = text
# 1) export the state interface for slice typing
new = new.replace("interface StudioState {", "export interface StudioState {", 1)
# 2) cut helper defs out (moved verbatim into storeHelpers.ts)
for h in HELPER_NAMES:
    d = helpers_src[h]
    if d in new:
        new = new.replace(d + "\n", "", 1)
# 3) replace the create body with slice composition
create_m = re.search(r"export const useStudioStore = create<StudioState>\(\)\(", new)
assert create_m
# the object literal spans open_idx..close_idx in ORIGINAL text; recompute on `new`
mo2 = re.search(r"immer\(\(set, get\) => \(\{", new)
o2 = mo2.end() - 1
depth = 0; i = o2
while True:
    cc = new[i]
    if cc == '{': depth += 1
    elif cc == '}':
        depth -= 1
        if depth == 0: break
    i += 1
spreads = "".join(f"      ...create{g[0].upper()+g[1:]}Slice(set, get),\n"
                  for g in ORDER if os.path.exists(os.path.join(SDIR, g + "Slice.ts")))
new = new[:o2 + 1] + "\n" + spreads + "    " + new[i:]
# 4) slice imports
imp = "".join(f"import {{ create{g[0].upper()+g[1:]}Slice }} from './slices/{g}Slice';\n"
              for g in ORDER if os.path.exists(os.path.join(SDIR, g + "Slice.ts")))
anchor = "export const useStudioStore"
new = new[:new.index(anchor)] + imp + new[new.index(anchor):]
open(P, "w").write(new)
print("store root rewritten")
