"""Integration smoke checks using existing course example images, not an accuracy benchmark."""
import base64, json, time
from pathlib import Path
from recognize import recognize
root=Path(__file__).resolve().parent.parent
expected={'bag':'背包','headphones':'耳机','keys':'钥匙','book':'书本','cup':'水杯'}
results=[]
for name in [*expected,'umbrella']:
    image=root/'frontend/images'/f'{name}.jpg'
    start=time.perf_counter()
    result=recognize('data:image/jpeg;base64,'+base64.b64encode(image.read_bytes()).decode())
    if name in expected:
        assert result['tags']==[expected[name]],(name,result)
    else:
        assert result['needs_review'] or result['tags']==['雨伞'],result
    results.append({'image':name,'elapsed_ms':round((time.perf_counter()-start)*1000),**result})
try:
    recognize('data:image/png;base64,AAAA')
except Exception:
    pass
else:
    raise AssertionError('Invalid image unexpectedly recognized')
out=root/'beta/evidence/2026-12-05/image-recognition.json'
out.write_text(json.dumps(results,ensure_ascii=False,indent=2),'utf-8')
print('Six course example images and corrupt-image rejection passed; not an independent accuracy estimate.')
