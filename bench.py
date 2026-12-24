import json, time, http.client, statistics
env={}
for line in open('/workspace/moss/.env'):
    k,v=line.strip().split('=',1); env[k]=v
tok=f"{env['MOSS_PROJECT_ID']}:{env['MOSS_PROJECT_KEY']}"
def call(conn, prompt, instructions=None, n=1):
    body={"model":"moss/fastlane-1","stream":True,"input":prompt}
    if instructions: body["instructions"]=instructions
    b=json.dumps(body).encode()
    t0=time.perf_counter()
    conn.request("POST","/v1/responses",b,{"Authorization":f"Bearer {tok}","Content-Type":"application/json"})
    r=conn.getresponse(); first=None; txt=[]
    for raw in r:
        line=raw.decode('utf-8','ignore').strip()
        if not line.startswith('data:'): continue
        d=line[5:].strip()
        if d=='[DONE]': break
        try: ev=json.loads(d)
        except: continue
        if ev.get('type')=='response.output_text.delta':
            if first is None: first=time.perf_counter()
            txt.append(ev.get('delta',''))
    return round(((first or time.perf_counter())-t0)*1000,1), "".join(txt)
conn=http.client.HTTPSConnection("inference.moss.dev", timeout=30)
conn.connect()
res=[]
for i in range(6):
    ms,out=call(conn,"Reply with one short sentence: what does sub-200ms time to first token enable?")
    res.append(ms); print(i, ms, out[:60].replace("\n"," "))
print("warm median", statistics.median(res[2:]), "min", min(res[2:]))
