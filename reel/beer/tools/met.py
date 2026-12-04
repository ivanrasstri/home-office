"""Ищет объекты Met Open Access с картинкой. usage: met.py "query" [limit]"""
import json, sys, urllib.request, urllib.parse
UA = {"User-Agent": "Mozilla/5.0"}
def get(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30) as r: return json.load(r)
q = sys.argv[1]; lim = int(sys.argv[2]) if len(sys.argv) > 2 else 12
ids = get("https://collectionapi.metmuseum.org/public/collection/v1.1/search?" + urllib.parse.urlencode({"q": q, "limit": lim, "hasImages": "true"})).get("objectIDs") or []
for i in ids[:lim]:
    try:
        o = get(f"https://collectionapi.metmuseum.org/public/collection/v1/objects/{i}")
    except Exception as e:
        print(i, "ERR", e); continue
    if not o.get("isPublicDomain") or not o.get("primaryImage"): continue
    print(i, "|", o.get("title","")[:70], "|", o.get("objectDate",""), "|", o.get("culture") or o.get("artistDisplayName",""), "|", o.get("primaryImage"))
