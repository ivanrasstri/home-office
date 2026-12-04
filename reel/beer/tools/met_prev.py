import json, sys, urllib.request, os
UA = {"User-Agent": "Mozilla/5.0"}
out = sys.argv[1]
for i in sys.argv[2:]:
    o = json.load(urllib.request.urlopen(urllib.request.Request(f"https://collectionapi.metmuseum.org/public/collection/v1/objects/{i}", headers=UA), timeout=30))
    u = (o.get("primaryImageSmall") or o.get("primaryImage")).replace(" ", "%20")
    data = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
    open(os.path.join(out, f"met{i}.jpg"), "wb").write(data)
    print(i, len(data) // 1024, "KB", o["title"][:60], "| extra:", len(o.get("additionalImages") or []))
