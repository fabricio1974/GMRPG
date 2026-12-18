#!/usr/bin/env python3
"""Mestre: grava docs no banco do site GMRPG (Supabase, tabela gmrpg_docs) via RPC gmrpg_mestre.
A chave do Mestre NÃO fica no repositório: lida de $GMRPG_KEY ou ~/.gm/secret (ou /home/claude/.gm/secret).
Uso:
  mestre.py set   scene/now '{"title":"...","images":[...]}'
  mestre.py merge state/now '{"hp":25}'
  mestre.py delete inbox/abc
  mestre.py ops arquivo.json         # lista [{op,path,data}]
  mestre.py get  state/now           # leitura pública
"""
import json, os, sys, urllib.request
URL = "https://bfommmrznwqhxnkpfjla.supabase.co"
ANON = "sb_publishable_U3KwXKnyb92OQyEjYwSBHA_qs9nfImW"
def key():
    if os.environ.get("GMRPG_KEY"): return os.environ["GMRPG_KEY"].strip()
    for p in (os.path.expanduser("~/.gm/secret"), "/home/claude/.gm/secret"):
        if os.path.exists(p): return open(p).read().strip()
    sys.exit("sem chave do Mestre")
def call(path, body=None, method="POST"):
    req = urllib.request.Request(URL + path, method=method, data=None if body is None else json.dumps(body).encode(),
        headers={"apikey": ANON, "Authorization": "Bearer " + ANON, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r: return json.loads(r.read() or "null")
def put(ops): return call("/rest/v1/rpc/gmrpg_mestre", {"chave": key(), "ops": ops})
if __name__ == "__main__":
    a = sys.argv[1:]
    if not a: sys.exit(__doc__)
    if a[0] == "get":
        print(json.dumps(call(f"/rest/v1/gmrpg_docs?path=eq.{a[1]}&select=data,version,updated_at", method="GET"), ensure_ascii=False, indent=1))
    elif a[0] == "ops":
        print(put(json.load(open(a[1]))))
    elif a[0] == "delete":
        print(put([{"op": "delete", "path": a[1]}]))
    else:
        data = json.loads(open(a[2][1:]).read()) if a[2].startswith("@") else json.loads(a[2])
        print(put([{"op": a[0], "path": a[1], "data": data}]))
