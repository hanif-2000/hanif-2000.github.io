#!/usr/bin/env python3
"""Submit every URL in the live sitemap to IndexNow (Bing, Yandex, Seznam, Naver).

Run by hand after a change has gone live:  python3 -I scripts/indexnow.py
The key is public by design: it is served at /<key>.txt to prove the site sent the request.
"""
import json
import re
import sys
import urllib.request

SITE = "https://hanif-2000.github.io"
KEY = "5f349eeca4daf0ce4e1f52f11ad0a242"

xml = urllib.request.urlopen(f"{SITE}/sitemap.xml", timeout=20).read().decode("utf-8")
urls = sorted(set(re.findall(r"<loc>([^<]+)</loc>", xml)))
if not urls:
    sys.exit("No URLs found in the sitemap")
body = json.dumps({"host": "hanif-2000.github.io", "key": KEY, "keyLocation": f"{SITE}/{KEY}.txt", "urlList": urls}).encode("utf-8")
req = urllib.request.Request("https://api.indexnow.org/indexnow", data=body, headers={"Content-Type": "application/json; charset=utf-8"})
try:
    with urllib.request.urlopen(req, timeout=20) as res:
        print(f"{len(urls)} URLs submitted, IndexNow answered {res.status}")
except urllib.error.HTTPError as e:
    sys.exit(f"IndexNow answered {e.code} {e.reason}")
