#!/usr/bin/env python3
"""Tələbə siyahısı Excel-indən supabase/seed/student_roster.sql yaradır.

İstifadə:  python3 scripts/import-roster.py "Tələbələr_fənlər_Sabunçu.xlsx" [--email-col E]
Sütunlar:  B = «Soyad Ad Ata adı», D = Qrup, istəyə görə --email-col ilə rəsmi e-poçt (bütün vərəqlər oxunur; təkrarlar birləşdirilir).
Nəticə faylı şəxsi məlumat saxlayır və .gitignore-dadır: GitHub-a göndərməyin.
Yükləmə: SQL Editor-də faylı işə salın (fayl TAM siyahıdır; qrupu dəyişən tələbələr hesabı ilə yeni qrupa keçirilir, siyahıda olmayan bağlanmamış qeydlər silinir, siyahıdan çıxanlar «məzun» kimi qalır).
"""
import re
import sys
from collections import Counter
from pathlib import Path

import openpyxl

args = sys.argv[1:]
email_col = None
if "--email-col" in args:
    i = args.index("--email-col")
    if i + 1 >= len(args) or not re.fullmatch(r"[A-Za-z]", args[i + 1]):
        sys.exit(__doc__)
    email_col = ord(args[i + 1].upper()) - ord("A")
    del args[i:i + 2]
if len(args) != 1:
    sys.exit(__doc__)
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

OUT = Path(__file__).resolve().parent.parent / "supabase" / "seed" / "student_roster.sql"
DATE = re.compile(r"\b\d{1,2}\.\d{1,2}\.\d{2,4}\b")
NOTE = re.compile(r"\b(bərpa|berpa)\b", re.I)


def clean_name(raw: str) -> str:
    s = str(raw).replace("\u00a0", " ")
    s = s.split("/")[0]            # «… Nurlan/Rəng22/01SB» → «… Nurlan»
    s = DATE.sub(" ", s)           # «… Bakir 13.10.2026»
    s = NOTE.sub(" ", s)           # «… Şəmşir bərpa»
    return " ".join(s.split())


def clean_group(raw: str) -> str:
    g = "".join(str(raw).split())
    return g[:-1] if re.search(r"SBr$", g) else g   # «DM25-03SBr» yazı səhvi


wb = openpyxl.load_workbook(args[0], read_only=True, data_only=True)
rows: dict[tuple[str, str], tuple[str, str, str | None]] = {}
skipped = 0
fold = str.maketrans("İIıŞşÇçĞğÖöÜüƏə", "iiissccggoouuee")
for ws in wb:
    for i, r in enumerate(ws.iter_rows(values_only=True)):
        if i == 0:
            continue
        name, group = (r[1] if len(r) > 1 else None), (r[3] if len(r) > 3 else None)
        if not name or not group:
            skipped += 1
            continue
        name, group = clean_name(name), clean_group(group)
        if len(name.split()) < 2:
            skipped += 1
            continue
        key = (group.translate(fold).lower().replace("-", "/"), " ".join(name.translate(fold).lower().split()))
        mail = None
        if email_col is not None and len(r) > email_col and r[email_col]:
            cand = str(r[email_col]).strip().lower()
            mail = cand if EMAIL.match(cand) else None
        rows.setdefault(key, (name, group, mail))

q = lambda s: "'" + s.replace("'", "''") + "'"
sorted_rows = sorted(rows.values(), key=lambda x: (x[1], x[0]))
qm = lambda m: q(m) if m else "null"
vals = ",\n".join(f"({q(n)}, {q(g)}, {qm(m)})" for n, g, m in sorted_rows)
lines = [
    "-- AVTOMATİK YARADILIB (scripts/import-roster.py). Şəxsi məlumat: git-ə göndərməyin.",
    "begin;",
    "create temporary table _roster_new (full_name text, group_code text, email text) on commit drop;",
    "insert into _roster_new (full_name, group_code, email) values",
    vals + ";",
    "update public.student_roster set listed = false;",
    "insert into public.student_roster (full_name, full_key, group_code, group_key, email, listed)",
    "select n.full_name, public._ck_fold(n.full_name), n.group_code, public._ck_group_key(n.group_code), n.email, true from _roster_new n",
    "on conflict (group_key, full_key) do update set full_name = excluded.full_name, group_code = excluded.group_code, email = coalesce(excluded.email, public.student_roster.email), listed = true;",
    "select * from public.student_roster_carry_over();",
    "commit;",
]
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
c = Counter(g for _, g, _ in rows.values())
print(f"{len(rows)} tələbə, {len(c)} qrup, atlanan sətir: {skipped} → {OUT}")
