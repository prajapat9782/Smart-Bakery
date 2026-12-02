#!/usr/bin/env python3
"""Render docs/erd/schema.sql into Mermaid ER diagrams (one per domain).

Usage:  python3 docs/erd/tools/sql_to_mermaid.py docs/erd/schema.sql > docs/erd/diagrams.md

The schema file is the single source of truth; re-run this after every change.
Tables are grouped by the `-- @domain: <name>` marker that precedes each
CREATE TABLE. Tables from other domains that are referenced are drawn as stubs.
"""
import re
import sys
from collections import OrderedDict

DOMAIN_TITLES = OrderedDict([
    ("access", "1. Organisation, identity & access"),
    ("catalog", "2. Catalog: units, tax, categories, items, products"),
    ("inventory", "3. Inventory, expiry & wastage"),
    ("purchase", "4. Suppliers & purchasing"),
    ("production", "5. Recipes & production"),
    ("sales", "6. Customers, POS & sales"),
    ("finance", "7. Finance"),
    ("ai", "8. Analytics & AI"),
    ("notifications", "9. Notifications"),
])

# Columns that point at users/branches are everywhere; drawing every one of
# those edges makes diagrams unreadable, so they are listed but not drawn.
NOISY_TARGETS = {"users", "branches", "attachments"}


def parse(sql):
    tables = OrderedDict()
    for m in re.finditer(r"-- @domain: (\w+)\s*\nCREATE TABLE (\w+) \((.*?)\n\) ENGINE", sql, re.S):
        domain, name, body = m.groups()
        cols, pks, uks, fks = [], set(), set(), []
        for line in body.splitlines():
            line = line.strip().rstrip(",")
            if not line:
                continue
            pk = re.match(r"PRIMARY KEY \((.*?)\)", line)
            if pk:
                pks.update(c.strip() for c in pk.group(1).split(","))
                continue
            uk = re.match(r"UNIQUE KEY \w+ \((.*?)\)", line)
            if uk:
                parts = [c.strip() for c in uk.group(1).split(",")]
                if len(parts) == 1:
                    uks.add(parts[0])
                continue
            fk = re.match(r"CONSTRAINT \w+ FOREIGN KEY \((\w+)\) REFERENCES (\w+)\((\w+)\)", line)
            if fk:
                fks.append(fk.groups())
                continue
            if re.match(r"(KEY|FULLTEXT|CONSTRAINT|UNIQUE)\b", line):
                continue
            col = re.match(r"(\w+)\s+([A-Z]+(?:\([^)]*\))?)(.*)", line)
            if col:
                cname, ctype, rest = col.groups()
                nullable = "NOT NULL" not in rest
                cols.append((cname, ctype, nullable))
        tables[name] = dict(domain=domain, cols=cols, pks=pks, uks=uks, fks=fks)
    return tables


def mermaid_type(t):
    base = t.split("(")[0].lower()
    return {"char": "uuid" if t == "CHAR(36)" else "char", "varchar": "string", "text": "text",
            "mediumtext": "text", "decimal": "decimal", "int": "int", "bigint": "bigint",
            "smallint": "int", "tinyint": "int", "boolean": "bool", "datetime": "datetime",
            "date": "date", "time": "time", "json": "json", "enum": "enum"}.get(base, base)


def render_domain(tables, domain):
    own = [n for n, t in tables.items() if t["domain"] == domain]
    out = ["```mermaid", "erDiagram"]
    stubs = set()
    edges = []
    for n in own:
        t = tables[n]
        for col, target, _ in t["fks"]:
            if target in NOISY_TARGETS and target != n:
                continue
            col_def = next(c for c in t["cols"] if c[0] == col)
            nullable = col_def[2]
            one_to_one = col in t["uks"]
            left = "|o" if nullable else "||"
            right = "o|" if one_to_one else "o{"
            edges.append(f'    {target} {left}--{right} {n} : "{col}"')
            if tables[target]["domain"] != domain:
                stubs.add(target)
    for n in own:
        t = tables[n]
        fk_cols = {c for c, _, _ in t["fks"]}
        out.append(f"    {n} {{")
        for cname, ctype, nullable in t["cols"]:
            keys = []
            if cname in t["pks"]:
                keys.append("PK")
            if cname in fk_cols:
                keys.append("FK")
            if cname in t["uks"]:
                keys.append("UK")
            key = (" " + ",".join(keys)) if keys else ""
            note = ' "nullable"' if nullable and cname not in t["pks"] else ""
            out.append(f"        {mermaid_type(ctype)} {cname}{key}{note}")
        out.append("    }")
    for s in sorted(stubs):
        out.append(f'    {s} {{\n        uuid id PK "see {tables[s]["domain"]} domain"\n    }}')
    out.extend(sorted(set(edges)))
    out.append("```")
    return "\n".join(out)


def render_overview(tables):
    """Table-level map of the most important cross-domain relationships."""
    out = ["```mermaid", "erDiagram"]
    seen = set()
    for n, t in tables.items():
        for _, target, _ in t["fks"]:
            if target in NOISY_TARGETS or target == n:
                continue
            key = (target, n)
            if key in seen:
                continue
            seen.add(key)
            out.append(f"    {target} ||--o{{ {n} : \"\"")
    out.append("```")
    return "\n".join(out)


def main():
    sql = open(sys.argv[1]).read()
    tables = parse(sql)
    # integrity check: every FK column exists and every target table exists
    errors = []
    for n, t in tables.items():
        names = {c[0] for c in t["cols"]}
        for col, target, tcol in t["fks"]:
            if col not in names:
                errors.append(f"{n}.{col} FK column not declared")
            if target not in tables:
                errors.append(f"{n}.{col} -> unknown table {target}")
            elif tcol not in {c[0] for c in tables[target]["cols"]}:
                errors.append(f"{n}.{col} -> {target}.{tcol} unknown column")
    if errors:
        sys.stderr.write("\n".join(errors) + "\n")
        sys.exit(1)

    print("# Smart Bakery AI — ERD diagrams (generated)\n")
    print("> Generated from `schema.sql` by `tools/sql_to_mermaid.py`. Do not edit by hand.\n")
    print("Legend: `||--o{` one-to-many (required parent), `|o--o{` one-to-many (optional parent), "
          "`--o|` one-to-one. FKs to `users`, `branches` and `attachments` are omitted from the "
          "drawings for readability (they are listed in the column blocks as FK).\n")
    print(f"Total tables: **{len(tables)}**\n")
    print("## 0. Domain overview (table-level)\n")
    print(render_overview(tables) + "\n")
    for d, title in DOMAIN_TITLES.items():
        names = [n for n, t in tables.items() if t["domain"] == d]
        if not names:
            continue
        print(f"## {title}\n")
        print("Tables: " + ", ".join(f"`{n}`" for n in names) + "\n")
        print(render_domain(tables, d) + "\n")


if __name__ == "__main__":
    main()
