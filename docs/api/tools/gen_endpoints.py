#!/usr/bin/env python3
"""Generate docs/api/ENDPOINTS.md from openapi.yaml.
Usage: python3 docs/api/tools/gen_endpoints.py docs/api/openapi.yaml > docs/api/ENDPOINTS.md"""
import re
import sys
import yaml

d = yaml.safe_load(open(sys.argv[1]))
phases = {1: "Foundation", 2: "Core ops", 3: "Production", 4: "Finance", 5: "AI", 6: "Growth", 7: "Expansion"}
ops = []
for p, ms in d["paths"].items():
    for m, o in ms.items():
        idem = any(isinstance(x, dict) and x.get("$ref", "").endswith("IdempotencyKey") for x in o.get("parameters", []))
        ops.append((o["tags"][0], m.upper(), p, o["summary"], o.get("x-permission") or "—", o["x-phase"], idem, o.get("description", "")))

print("# Smart Bakery AI — Endpoint catalog\n")
print("> Generated from `openapi.yaml` by `tools/gen_endpoints.py`. Base URL `/api/v1`. "
      "🔁 = needs an `Idempotency-Key` header. Phase = PRD roadmap phase (§17). Full schemas: `api-reference.html`.\n")
print(f"**{len(ops)} operations** across {len(d['tags'])} modules.\n")
print("| Module | Operations |\n|---|---|")
for t in d["tags"]:
    anchor = t["name"].lower().replace(" & ", "--").replace(" ", "-")
    print(f"| [{t['name']}](#{anchor}) | {sum(1 for o in ops if o[0] == t['name'])} |")
print()
for t in d["tags"]:
    print(f"## {t['name']}\n\n{t['description']}\n")
    print("| Method | Path | Purpose | Permission | Phase |\n|---|---|---|---|---|")
    for o in ops:
        if o[0] == t["name"]:
            perm = "—" if o[4] == "—" else f"`{o[4]}`"
            print(f"| `{o[1]}` | `{o[2]}` | {o[3]}{' 🔁' if o[6] else ''} | {perm} | {o[5]} {phases[o[5]]} |")
    print()

route_perms = {o[4] for o in ops if o[4] != "—"}
rule_perms = set()
for o in ops:
    rule_perms.update(re.findall(r"`([a-z_]+\.[a-z_]+)`", o[7]))
raw = open(sys.argv[1]).read()  # schema descriptions: "requires permission x.y" / "with permission x.y"
rule_perms.update(re.findall(r"(?:require|with) permissions? `?([a-z_]+\.[a-z_]+)`?", raw))
rule_perms -= route_perms
rule_perms = {p for p in rule_perms if not p.startswith(("pos.max", "pos.cancel", "refund.", "purchase.owner", "purchase.over",
                                                          "inventory.adjustmentApproval", "wastage.approvalThreshold", "loyalty.", "expiry.", "invoice.", "ai.daily"))}
perms = sorted(route_perms | rule_perms)
print("## Permission codes\n")
print(f"{len(perms)} permission codes to seed into `permissions`: {len(route_perms)} guard whole endpoints (`x-permission`), and "
      f"{len(rule_perms)} are checked inside business rules (marked ⚙). The role-to-permission matrix is the next Phase-0 deliverable.\n")
mods = {}
for p in perms:
    mods.setdefault(p.split(".")[0], []).append(p)
for m, ps in mods.items():
    print(f"- **{m}**: " + ", ".join(f"`{x}`" + (" ⚙" if x in rule_perms else "") for x in ps))
