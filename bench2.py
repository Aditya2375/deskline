import json, time, http.client, statistics, random, string
env={}
for line in open('/workspace/moss/.env'):
    k,v=line.strip().split('=',1); env[k]=v
tok=f"{env['MOSS_PROJECT_ID']}:{env['MOSS_PROJECT_KEY']}"
conn=http.client.HTTPSConnection("inference.moss.dev", timeout=30); conn.connect()
def call(prompt, instructions=None):
    body={"model":"moss/fastlane-1","stream":True,"input":prompt}
    if instructions: body["instructions"]=instructions
    b=json.dumps(body).encode(); t0=time.perf_counter()
    conn.request("POST","/v1/responses",b,{"Authorization":f"Bearer {tok}","Content-Type":"application/json"})
    r=conn.getresponse(); first=None; txt=[]; usage=None
    for raw in r:
        line=raw.decode('utf-8','ignore').strip()
        if not line.startswith('data:'): continue
        d=line[5:].strip()
        if d=='[DONE]': break
        try: ev=json.loads(d)
        except: continue
        t=ev.get('type')
        if t=='response.output_text.delta':
            if first is None: first=time.perf_counter()
            txt.append(ev.get('delta',''))
        if t and t.startswith('response.completed'):
            usage=ev.get('response',{}).get('usage')
    return round(((first or time.perf_counter())-t0)*1000,1), "".join(txt), usage
qs=["Name one benefit of on-device search for voice agents.",
    "In five words, why does retrieval latency matter in a call?",
    "Give one example of a long-horizon agent task.",
    "What is a prefix cache in one sentence?",
    "Name a downside of calling a large model on every turn.",
    "Say what a session index is in one short line."]
ms=[]
for q in qs:
    m,out,u=call(q, "You are a terse assistant. Answer in at most 12 words.")
    ms.append(m); print(m, "|", out[:70].replace("\n"," "), "| usage:", (u or {}).get('input_tokens_details'))
print("median", statistics.median(ms), "min", min(ms), "max", max(ms))
