"""Build extension/data/jmdict.tsv from the jamdict SQLite copy of JMdict.
usage: python3 tools/build-dict.py jamdict.db extension/data/jmdict.tsv
Row: kanji forms | kana forms | common? | usually-kana? | senses ("/" between senses, ";" between glosses)
"""
import sqlite3, sys, re
from collections import defaultdict
c = sqlite3.connect(sys.argv[1])
def many(sql):
    d = defaultdict(list)
    for k, v in c.execute(sql): d[k].append(v)
    return d
kanji = many("select idseq,text from Kanji order by ID")
kana = many("select idseq,text from Kana order by ID")
pri = {r[0] for r in c.execute("select idseq from Kanji join KJP on kid=ID union select idseq from Kana join KNP on kid=ID")}
uk = {r[0] for r in c.execute("select idseq from Sense join misc on sid=ID where misc.text like '%usually written using kana%'")}
senses = many("select idseq,ID from Sense order by ID")
gloss = many("select sid,text from SenseGloss where lang is null or lang in ('','eng') order by rowid")
clean = lambda s: re.sub(r"[\t\n/;]", ",", s).strip()
n = 0
with open(sys.argv[2], "w", encoding="utf-8") as f:
    for (i,) in c.execute("select idseq from Entry order by idseq").fetchall():
        ss = [";".join(clean(g) for g in gloss[s][:6]) for s in senses[i][:8] if gloss[s]]
        if not ss: continue
        f.write("\t".join(["|".join(kanji[i]), "|".join(kana[i]), "1" if i in pri else "", "1" if i in uk else "", "/".join(ss)]) + "\n"); n += 1
print(n, "entries")
