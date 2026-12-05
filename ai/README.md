# 本地物品图片识别

已集成上传图片 → CLIP 推理 → 分类与标签建议 → 相近失物/拾物及发布者推荐。识别在本机进行，不上传图片给第三方接口，无须 API Key。

## 安装与启动

推荐使用独立 Python 3.10–3.13 环境：

```powershell
python -m venv .venv-ai
.venv-ai\Scripts\python -m pip install -r ai/requirements.txt
.venv-ai\Scripts\python ai/download_models.py
$env:FINDBACK_PYTHON=(Resolve-Path .venv-ai\Scripts\python.exe).Path
npm start
```

下载地址不可达时可使用 `python ai/download_models.py --base-url https://hf-mirror.com`。下载约 156 MB，每个文件会按固定版本与 SHA-256 校验。若随交付包取得模型压缩包，在项目根目录解压，使权重位于 `ai/models/Xenova/clip-vit-base-patch32/`。当前电脑已经安装模型及依赖，直接 `npm start` 即可使用。

## 识别与匹配规则

模型为 OpenAI CLIP ViT-B/32 的 Xenova ONNX 量化转换，CPU 推理；18 个候选提示中包括常见物品和不确定项。只推荐物品类型，不读取姓名或证件号码。标签允许人工改写，保存在 SQLite 中。分值为固定候选间的相对相似度，不能作为真实正确概率。

最高分低于 0.45、与次高分差低于 0.15 或首选为“其他”时，不自动填写确定标签，要求人工确认。这些是本版经验阈值，尚未用独立真实用户样本校准。

匹配取最近 500 条已审核、寻找中的反向记录，排除同一发布者。相同标签每个加 4 分，相同非“其他”分类加 2 分，同地点和同日期分别加 1 分。双方均有标签却没有交集时不推荐。返回前 6 个候选及发布者昵称、物品图、地点、日期和详情入口。匹配分是排序依据，不表示归属概率。私密核验参考、认领证据和账号邮箱不参与匹配也不返回。

模型不可用、忙碌或图片无效时明确报错，用户仍可手动分类、添加标签、匹配和发布。单次识别最多 60 秒，同一服务一次只处理一张图。没有修改已有人工核验和双方确认规则。

## 云端范围

本版 AI 依赖本机 Python 和 ONNX Runtime，不能直接在 Cloudflare Workers 中执行。现有托管站未升级为 AI 版，当前可运行交付为 Node.js + SQLite + 本地模型。`site/` 保留 α 云端适配，不能把旧站链接作为已验证的 β AI 入口。

## 来源与许可

- [原始模型与模型卡](https://huggingface.co/openai/clip-vit-base-patch32)
- [ONNX 转换、MIT 许可声明](https://huggingface.co/Xenova/clip-vit-base-patch32)
- 固定版本：`6b7c523703ae26e39be4b03774966f8571c7f523`；文件校验见 `model-manifest.json`。
- 标签、匹配、人工确认和页面接入为本项目实现，没有重新训练模型。
