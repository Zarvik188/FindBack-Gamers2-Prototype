import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
let child, lines, busy = false;
export async function recognizeImage(image) {
  if (busy) throw Object.assign(new Error('图像识别正在处理，请稍后重试'), { status: 429 });
  busy = true;
  try {
    if (!child) {
      child = spawn(process.env.FINDBACK_PYTHON || 'python', ['-u', fileURLToPath(new URL('../ai/recognize.py',import.meta.url))], { windowsHide: true, stdio:['pipe','pipe','ignore'] });
      lines = createInterface({ input:child.stdout });
    }
    return await new Promise((resolve,reject) => {
      const processRef = child, lineRef = lines;
      let settled=false;
      const timer = setTimeout(()=>finish(new Error('图像识别超时，请手动选择分类')),60000);
      const finish = (error,value) => {
        if(settled)return; settled=true;
        clearTimeout(timer); lineRef.removeListener('line',message); processRef.removeListener('error',failed); processRef.removeListener('exit',failed);
        if(error) { processRef.kill(); child=null; lineRef.close(); reject(Object.assign(error,{status:503})); } else resolve(value);
      };
      const message = line => { try { const data=JSON.parse(line); data.error ? finish(new Error(data.error)) : finish(null,data.result); } catch { finish(new Error('图像模型返回异常')); } };
      const failed = () => finish(new Error('图像模型未就绪，请先完成 AI 安装步骤或手动选择分类'));
      lineRef.once('line',message); processRef.once('error',failed); processRef.once('exit',failed);
      processRef.stdin.write(JSON.stringify({image})+'\n',error=>{if(error)failed()});
    });
  } finally { busy=false; }
}
process.on('exit',()=>child?.kill());
