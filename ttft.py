import json, os, ssl, time, http.client, sys
from urllib.parse import urlparse
env={}
for line in open('/workspace/moss/.env'):
    k,v=line.strip().split('=',1); env[k]=v
tok=f"{env['MOSS_PROJECT_ID']}:{env['MOSS_PROJECT_KEY']}"
prompt = sys.argv[1] if len(sys.argv)>1 else "In one short sentence, what is low-latency inference?"
body=json.dumps({"model":"moss/fastlane-1","stream":True,"input":prompt}).encode()
conn=http.client.HTTPSConnection("inference.moss.dev", timeout=30)
t0=time.perf_counter()
conn.request("POST","/v1/responses",body,{"Authorization":f"Bearer {tok}","Content-Type":"application/json"})
r=conn.getresponse()
t_head=time.perf_counter()
first=None; text=[]
for raw in r:
    line=raw.decode('utf-8','ignore').strip()
    if not line.startswith('data:'): continue
    data=line[5:].strip()
    if data=='[DONE]': break
    try: ev=json.loads(data)
    except Exception: continue
    if ev.get('type')=='response.output_text.delta':
        if first is None: first=time.perf_counter()
        text.append(ev.get('delta',''))
t_end=time.perf_counter()
print(json.dumps({"status":r.status,"headers_ms":round((t_head-t0)*1000,1),"ttft_ms":round(((first or t_end)-t0)*1000,1),"total_ms":round((t_end-t0)*1000,1),"reply":"".join(text)[:200]}))
