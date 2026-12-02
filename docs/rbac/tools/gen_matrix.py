#!/usr/bin/env python3
"""Generate the permission matrix artefacts from docs/rbac/permissions.yaml.

Usage (from repo root):  python3 docs/rbac/tools/gen_matrix.py

Outputs
  docs/rbac/PERMISSION_MATRIX.md                  human-readable matrix
  docs/rbac/seed/permissions.seed.json            backend seed (roles, permissions, grants, notification routing)
  apps/mobile/lib/core/auth/permissions.g.dart    Flutter permission constants
  apps/api/src/database/seed/permissions.generated.ts  API seed

Fails (exit 1) when permissions.yaml and docs/api/openapi.yaml disagree.
"""
import json
import os
import re
import sys

import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
SRC = os.path.join(ROOT, "docs/rbac/permissions.yaml")
SPEC = os.path.join(ROOT, "docs/api/openapi.yaml")
SHORT = {"O": "OWNER", "M": "MANAGER", "C": "CASHIER", "B": "BAKER", "I": "INVENTORY", "P": "PURCHASE_MANAGER", "A": "ACCOUNTANT"}
ORDER = list(SHORT.values())
HEAD = {"OWNER": "Owner", "MANAGER": "Mgr", "CASHIER": "Cashier", "BAKER": "Baker", "INVENTORY": "Inv.",
        "PURCHASE_MANAGER": "Purch.", "ACCOUNTANT": "Acct."}
MODULE_TITLES = {
    "users": "Administration", "roles": "Administration", "branches": "Administration", "settings": "Administration",
    "audit": "Administration", "dashboard": "Dashboard & reports", "reports": "Dashboard & reports", "catalog": "Catalog",
    "pos": "POS & sales", "sales": "POS & sales", "custom_orders": "POS & sales", "customers": "Customers",
    "inventory": "Inventory, expiry & wastage", "wastage": "Inventory, expiry & wastage", "purchase": "Suppliers & purchasing",
    "suppliers": "Suppliers & purchasing", "recipes": "Recipes & production", "production": "Recipes & production",
    "finance": "Finance", "ai": "AI",
}


def load():
    data = yaml.safe_load(open(SRC))
    perms = {}
    for code, v in data["permissions"].items():
        roles = [SHORT[r] for r in v["roles"].split()]
        if "OWNER" not in roles:
            sys.exit(f"{code}: OWNER must hold every permission")
        perms[code] = {"roles": roles, "desc": v["desc"]}
    return data, perms


def spec_permissions():
    spec = yaml.safe_load(open(SPEC))
    route, rule = set(), set()
    for methods in spec["paths"].values():
        for o in methods.values():
            if o.get("x-permission"):
                route.add(o["x-permission"])
            rule.update(re.findall(r"`([a-z_]+\.[a-z_]+)`", o.get("description", "")))
    rule.update(re.findall(r"(?:require|with) permissions? `?([a-z_]+\.[a-z_]+)`?", open(SPEC).read()))
    known_modules = {p.split(".")[0] for p in route}
    rule = {p for p in rule if p.split(".")[0] in known_modules and p not in route
            and not re.search(r"(max|Window|Threshold|Limit|Tolerance|Days|earn|point|footer|daily)", p, re.I)}
    return route, rule


def check(perms):
    route, rule = spec_permissions()
    in_spec = route | rule
    missing = sorted(in_spec - perms.keys())
    extra = sorted(perms.keys() - in_spec)
    if missing or extra:
        sys.exit(f"permissions.yaml out of sync with openapi.yaml\n  missing: {missing}\n  not used by API: {extra}")
    return route, rule


def write_md(data, perms, route, rule):
    out = []
    w = out.append
    w("# Smart Bakery AI — Role × Permission Matrix\n")
    w("> Generated from [`permissions.yaml`](./permissions.yaml) by `tools/gen_matrix.py`. Do not edit by hand.\n")
    w("These are the **default grants for the seven system roles** (PRD §3). The owner can create custom roles. "
      "Every grant is **per branch** (`user_roles.branch_id`). The backend enforces every cell with guards; the web "
      "and mobile apps only use the same data to hide menus and buttons.\n")
    w(f"**{len(perms)} permissions**: {len(route)} guard whole endpoints (`x-permission` in the API spec) and "
      f"{len(rule)} are checked inside business rules (marked ⚙).\n")
    w("## Summary by role\n")
    w("| Role | Scope | Permissions | Can do (headline) |\n|---|---|---|---|")
    headline = {
        "OWNER": "Everything: settings, users, pricing, recipe approval, finance, AI administration",
        "MANAGER": "Runs daily operations: approvals (purchase, production, refunds, adjustments), stock, reports. No pricing, users or P&L by default",
        "CASHIER": "POS: bills, held bills, customers, custom orders, refund requests, own sales only. Records display wastage",
        "BAKER": "Recipes (drafts), production planning and execution, ingredient requisitions, wastage, quarantine",
        "INVENTORY": "Goods receiving, batches, adjustments, stock counts, expiry and disposal, requisitions",
        "PURCHASE_MANAGER": "Suppliers, price lists, requisitions, POs, receiving, returns, payables view",
        "ACCOUNTANT": "Expenses, supplier payments, receivables, P&L, cash flow, GST summary, audit log, day close",
    }
    for r in ORDER:
        n = sum(1 for p in perms.values() if r in p["roles"])
        w(f"| **{data['roles'][r]['name']}** (`{r}`) | {data['roles'][r]['scope']} | {n} | {headline[r]} |")
    w("")
    w("## Matrix\n")
    w("✅ granted · blank = not granted · ⚙ = checked inside a business rule rather than guarding a whole endpoint\n")
    groups = {}
    for code, p in perms.items():
        groups.setdefault(MODULE_TITLES[code.split(".")[0]], []).append((code, p))
    for title, items in groups.items():
        w(f"### {title}\n")
        w("| Permission | " + " | ".join(HEAD[r] for r in ORDER) + " | Allows |")
        w("|---|" + "|".join(":-:" for _ in ORDER) + "|---|")
        for code, p in items:
            mark = " ⚙" if code in rule else ""
            cells = " | ".join("✅" if r in p["roles"] else "" for r in ORDER)
            desc = p["desc"].removeprefix("Rule: ")
            desc = desc[0].upper() + desc[1:]
            w(f"| `{code}`{mark} | {cells} | {desc} |")
        w("")
    w("## Segregation of duties & scoping rules\n")
    w("| ID | Rule |\n|---|---|")
    for rr in data["rules"]:
        w(f"| {rr['id']} | {rr['text']} |")
    w("")
    w("## Default notification routing\n")
    w("Seeds `notification_rules.recipient_role_ids`. The owner can change it in Settings → Notifications.\n")
    w("| Event | " + " | ".join(HEAD[r] for r in ORDER) + " |")
    w("|---|" + "|".join(":-:" for _ in ORDER) + "|")
    for ev, roles in data["notifications"].items():
        rs = {SHORT[x] for x in roles}
        w(f"| `{ev}` | " + " | ".join("🔔" if r in rs else "" for r in ORDER) + " |")
    w("")
    w("## Endpoints open to every signed-in user\n")
    w("No permission is needed for `/auth/*`, `/branches` (the list is filtered to the user's own branches), "
      "`/units`, `/unit-conversions`, `/tax-categories`, `/categories` (read), `/attachments`, `/notifications/*` "
      "(own only) and `/health`.\n")
    open(os.path.join(ROOT, "docs/rbac/PERMISSION_MATRIX.md"), "w").write("\n".join(out))


def write_seed(data, perms):
    seed = {
        "roles": [{"code": r, "name": data["roles"][r]["name"], "isSystem": True} for r in ORDER],
        "permissions": [{"code": c, "module": c.split(".")[0], "action": c.split(".")[1], "description": p["desc"].removeprefix("Rule: ")}
                        for c, p in perms.items()],
        "grants": {r: sorted(c for c, p in perms.items() if r in p["roles"]) for r in ORDER},
        "notificationRouting": {ev: [SHORT[x] for x in roles] for ev, roles in data["notifications"].items()},
    }
    os.makedirs(os.path.join(ROOT, "docs/rbac/seed"), exist_ok=True)
    json.dump(seed, open(os.path.join(ROOT, "docs/rbac/seed/permissions.seed.json"), "w"), indent=2)


def write_api_seed(data, perms):
    target_dir = os.path.join(ROOT, "apps/api/src/database/seed")
    if not os.path.isdir(target_dir):
        return
    seed = {
        "roles": [{"code": r, "name": data["roles"][r]["name"]} for r in ORDER],
        "permissions": [{"code": c, "module": c.split(".")[0], "action": c.split(".")[1],
                         "description": p["desc"].removeprefix("Rule: ")} for c, p in perms.items()],
        "grants": {r: sorted(c for c, p in perms.items() if r in p["roles"]) for r in ORDER},
        "notificationRouting": {ev: [SHORT[x] for x in roles] for ev, roles in data["notifications"].items()},
    }
    body = json.dumps(seed, indent=2, ensure_ascii=False)
    open(os.path.join(target_dir, "permissions.generated.ts"), "w").write(
        "// GENERATED by docs/rbac/tools/gen_matrix.py from docs/rbac/permissions.yaml. Do not edit.\n"
        f"export const PERMISSION_SEED = {body} as const;\n")


def write_dart(perms):
    target_dir = os.path.join(ROOT, "apps/mobile/lib/core/auth")
    if not os.path.isdir(target_dir):
        return
    lines = ["// GENERATED by docs/rbac/tools/gen_matrix.py from docs/rbac/permissions.yaml. Do not edit.",
             "// The server is the authority; these constants only drive what the app shows.", "",
             "abstract final class Perm {"]
    for c, p in perms.items():
        ident = re.sub(r"[._](\w)", lambda m: m.group(1).upper(), c)
        lines.append(f"  /// {p['desc'].removeprefix('Rule: ')}")
        lines.append(f"  static const {ident} = '{c}';")
    lines.append("}")
    lines.append("")
    lines.append("/// Default grants per system role (used only for offline demo / mock mode).")
    lines.append("const Map<String, List<String>> kDefaultRoleGrants = {")
    for r in ORDER:
        lines.append(f"  '{r}': [")
        for c, p in perms.items():
            if r in p["roles"]:
                lines.append(f"    '{c}',")
        lines.append("  ],")
    lines.append("};")
    open(os.path.join(target_dir, "permissions.g.dart"), "w").write("\n".join(lines) + "\n")


def main():
    data, perms = load()
    route, rule = check(perms)
    write_md(data, perms, route, rule)
    write_seed(data, perms)
    write_dart(perms)
    write_api_seed(data, perms)
    print(f"ok: {len(perms)} permissions ({len(route)} route, {len(rule)} rule) x {len(ORDER)} roles")


if __name__ == "__main__":
    main()
