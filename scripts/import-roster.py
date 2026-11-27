#!/usr/bin/env python3
"""Tələbə siyahısı Excel-indən supabase/seed/student_roster.sql yaradır.

İstifadə:  python3 scripts/import-roster.py "Tələbələr_fənlər_Sabunçu.xlsx"
Sütunlar:  B = «Soyad Ad Ata adı», D = Qrup (bütün vərəqlər oxunur; təkrarlar birləşdirilir).
Nəticə faylı şəxsi məlumat saxlayır və .gitignore-dadır: GitHub-a göndərməyin.
Yükləmə: SQL Editor-də faylı işə salın (fayl TAM siyahıdır; siyahıda olmayan və hələ hesaba bağlanmamış qeydlər silinir, bağlanmışlar qalır).
"""
import re
import sys
from collections import Counter
from pathlib import Path

import openpyxl

if len(sys.argv) != 2:
    sys.exit(__doc__)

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


wb = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True)
rows: dict[tuple[str, str], tuple[str, str]] = {}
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
        rows.setdefault(key, (name, group))

q = lambda s: "'" + s.replace("'", "''") + "'"
sorted_rows = sorted(rows.values(), key=lambda x: (x[1], x[0]))
vals = ",\n".join(f"({q(n)}, {q(g)})" for n, g in sorted_rows)
lines = [
    "-- AVTOMATİK YARADILIB (scripts/import-roster.py). Şəxsi məlumat: git-ə göndərməyin.",
    "begin;",
    "create temporary table _roster_new (full_name text, group_code text) on commit drop;",
    "insert into _roster_new (full_name, group_code) values",
    vals + ";",
    "insert into public.student_roster (full_name, full_key, group_code, group_key)",
    "select n.full_name, public._ck_fold(n.full_name), n.group_code, public._ck_group_key(n.group_code) from _roster_new n",
    "on conflict (group_key, full_key) do update set full_name = excluded.full_name, group_code = excluded.group_code;",
    "delete from public.student_roster r where r.claimed_by is null and not exists (",
    "  select 1 from _roster_new n where public._ck_fold(n.full_name) = r.full_key and public._ck_group_key(n.group_code) = r.group_key",
    ");",
    "commit;",
]
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
c = Counter(g for _, g in rows.values())
print(f"{len(rows)} tələbə, {len(c)} qrup, atlanan sətir: {skipped} → {OUT}")
