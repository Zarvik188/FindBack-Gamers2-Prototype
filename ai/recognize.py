"""Local CLIP inference; JSON lines on stdin/stdout; no image network requests."""
import base64, io, json, sys
from pathlib import Path
import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps
from tokenizers import Tokenizer

BASE = Path(__file__).resolve().parent
MODEL = BASE / 'models/Xenova/clip-vit-base-patch32'
LABELS = json.loads((BASE / 'labels.json').read_text('utf-8'))
Image.MAX_IMAGE_PIXELS = 16000000
options = ort.SessionOptions()
options.intra_op_num_threads = 2
options.inter_op_num_threads = 1
tokenizer = Tokenizer.from_file(str(MODEL / 'tokenizer.json'))
tokenizer.enable_truncation(max_length=77)
tokenizer.enable_padding(pad_id=49407, pad_token='<|endoftext|>')
text_model = ort.InferenceSession(str(MODEL / 'onnx/text_model_quantized.onnx'), options, providers=['CPUExecutionProvider'])
tokens = tokenizer.encode_batch(['a photo of ' + x['prompt'] for x in LABELS])
text = text_model.run(None, {'input_ids': np.asarray([x.ids for x in tokens], dtype=np.int64)})[0]
text /= np.linalg.norm(text, axis=-1, keepdims=True)
vision_model = ort.InferenceSession(str(MODEL / 'onnx/vision_model_quantized.onnx'), options, providers=['CPUExecutionProvider'])

def recognize(data_url):
    content = base64.b64decode(data_url.split(',', 1)[1], validate=True)
    with Image.open(io.BytesIO(content)) as source:
        if source.width * source.height > 16000000: raise ValueError('Image too large')
        image = ImageOps.exif_transpose(source).convert('RGB')
        width, height = image.size
        factor = 224 / min(width, height)
        image = image.resize((int(width * factor), int(height * factor)), Image.Resampling.BICUBIC)
        left, top = (image.width - 224) // 2, (image.height - 224) // 2
        pixels = np.asarray(image.crop((left, top, left + 224, top + 224)), dtype=np.float32) / 255
    pixels = (pixels - np.asarray([.48145466,.4578275,.40821073],np.float32)) / np.asarray([.26862954,.26130258,.27577711],np.float32)
    vision = vision_model.run(None, {'pixel_values':pixels.transpose(2,0,1)[None].copy()})[0]
    vision /= np.linalg.norm(vision, axis=-1, keepdims=True)
    logits = (vision @ text.T)[0] * 100
    scores = np.exp(logits - logits.max()); scores /= scores.sum()
    best = np.argsort(-scores)[:3]
    candidates = [{'category':LABELS[i]['category'],'tag':LABELS[i]['tag'],'score':round(float(scores[i]),4)} for i in best]
    uncertain = candidates[0]['category']=='其他' or candidates[0]['score']<.45 or candidates[0]['score']-candidates[1]['score']<.15
    return {'model':'CLIP ViT-B/32 (ONNX q8)','category':'其他' if uncertain else candidates[0]['category'],'tags':[] if uncertain else [candidates[0]['tag']],'candidates':candidates,'needs_review':uncertain,'note':'识别不确定，请手动确认分类和标签' if uncertain else '已按图片推荐，可手动修改；分值表示候选间相对相似度'}

if __name__ == '__main__':
    for line in sys.stdin:
        try: result={'result':recognize(json.loads(line)['image'])}
        except Exception: result={'error':'图片无法识别，请选择清晰的物品图片或手动填写'}
        print(json.dumps(result,ensure_ascii=True),flush=True)
