# Luma Studio · 数字人对话

在网页里输入文字，Luma 会记住本轮对话的上下文，用中文回答并朗读回复。文字通过 SSE 逐步显示，自动朗读在首句或较早的自然停顿处开始合成语音，同时预取下一段。React 负责对话界面，Three.js 绘制可拖动旋转的卡通角色。待机、思考和播放语音各有动作，嘴型随播放状态变化。

## 本地运行

使用 Node.js 22.12 或更高版本。首次检出仓库时安装前端依赖，并创建本地配置。

```sh
npm ci
cp -n .env.example .env.local
```

在 `.env.local` 中设置 `OPENAI_BASE_URL`、`OPENAI_API_KEY` 和 `OPENAI_MODEL`。填写服务商提供的 API 根地址（含版本路径）和模型 ID。服务端会在根地址后追加 `/chat/completions`。

```sh
npm run dev
```

打开 [http://127.0.0.1:5173](http://127.0.0.1:5173)。输入文字后按 Enter 发送，Shift + Enter 换行。取消回复会同时停止生成和本轮的自动朗读，已收到的文字留在界面上，可点击「重试」。页面保留当前会话，向模型服务发送最近 12 轮已完成问答和本次提问。刷新页面会清空会话。

## DSH 桌宠

从首页的「DSH 桌宠」可以打开独立宠物页，也可以直接访问 [/dsh-pet/](http://127.0.0.1:5173/dsh-pet/)。蓝色大肥鱼有 115 段原版动作，可分类点播、点按回应、拖动、入睡和叫醒。页面按需读取项目自带的素材。

动画取自 PC2005-cloud 的 dsh-pet `403ace1`。原型「溟月」由上善无形创作，女仆鲸鱼娘由 ZipZipPipe 设计。项目将动画转码为含透明度遮罩的 MP4，并从中提取预览图。形象与衍生素材按 CC BY-NC-SA 4.0 署名、非商业使用并以相同方式共享。[上游仓库与授权说明](https://github.com/PC2005-cloud/dsh-pet/tree/403ace1c6c0ccede536a9212ac925288940c5839#许可) · [原型作者](https://space.bilibili.com/4456176) · [形象设计](https://space.bilibili.com/4168597) · [形象许可](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans)

需要重新导入时，准备 FFmpeg（含 libvpx 和 libx264）、Python 3 和 Pillow，在本项目运行 `python3 scripts/import-dsh-pet.py /path/to/dsh-pet`，参数指向上述版本的上游仓库根目录。

## 角色互动

在 Luma 下方的「互动动作」中可以让角色挥手打招呼、点头、摇头、举手欢呼或眨眼。点击同一动作会重新播放，点击其他动作会立即切换。发消息说「你好，Luma！」或「请点点头」也会触发对应动作，并照常获得对话回复。启用系统的「减少动态效果」后，Luma 会短暂展示动作的代表姿势。

每个动作在 `src/avatar/actions.js` 中定义按钮名称、图标、触发短语、时长（秒）和 `pose(progress)`。`progress` 从 0 递增到 1，函数返回该动作需要控制的关节角度（弧度）、手型、眨眼量或身体位移。手臂关节接受单个 Z 轴角度或 `{ x, y, z }` 局部角度，例如 `WristRight.y` 控制转腕。`openPalmLeft` 和 `openPalmRight` 分别控制画面左、右两侧的手型，0 为放松，1 为完全张开。向 `avatarActions` 添加定义后，按钮和聊天触发词都会自动接入。

## 口型同步

点击 Luma 旁的「口型试听」，可以在面部近景观看内置的 Piper 华妍样片「爸爸买葡萄。妈妈泡茶。」。Luma 根据音频播放进度驱动闭唇、圆唇、嘴角拉伸和下颌等 9 个形变，发音时点由 Piper 合成模型估计。

默认的云夏声线使用同段音频的词时间和普通话读音推算口型，并根据实际发声位置校正停顿。自动朗读和「试听声音」会显示「词级对齐」。

在 `.env.local` 设置 `TTS_PROVIDER=piper` 和 `PIPER_URL=http://127.0.0.1:5000`，并重启网页服务。然后在单独终端运行以下命令，对话和「试听声音」会自动使用音素同步。首次启动会在 `.voice/venv` 安装 `onnx`。正在同步时，语音面板会显示「音素同步」。

```sh
npm run voice -- --aligned
```

服务默认监听 `127.0.0.1:5000`。使用其他端口时，在 `.env.local` 更新 `PIPER_URL` 并重启网页服务。只有音频可用时，页面根据响度驱动嘴部张合并显示「节奏同步」。系统启用「减少动态效果」时，面部在朗读期间保持静止。

## 中文语音

服务端默认通过 Edge TTS 合成中文 MP3，使用 `zh-CN-YunxiaNeural` 云夏男声，不需要 API Key。语音请求由 Node 服务端发出，浏览器只接收音频。

如果 Edge TTS 暂时不可用，页面会回退到浏览器系统语音。Edge TTS 使用在线朗读接口，适合本地开发和演示。需要稳定的商用 SLA 时，请替换为官方语音服务。

### 切换到 Piper

Piper 在本机 CPU 上合成中文 WAV。首次使用需要 Bash、curl、Python（本机已验证 3.11）以及可访问 PyPI 和 Hugging Face 的网络。在一个单独的终端运行以下命令，使用期间保持运行。

```sh
npm run voice
```

脚本创建 `.voice/venv`，安装 `piper-tts[http]` 1.4.2，下载并缓存中文声线 `zh_CN-huayan-medium`（模型约 63 MB）。在 `.env.local` 设置 `TTS_PROVIDER=piper` 和 `PIPER_URL=http://127.0.0.1:5000`，然后重启网页服务。点击角色旁的「试听声音」即可单独测试语音，关闭「自动朗读回复」后仍可手动朗读。

Edge TTS 连接失败时，页面会尝试浏览器及操作系统提供的中文语音。可用声线随设备而异，浏览器限制自动播放时可点击「朗读」。如 5000 端口已被占用，可用 `PIPER_PORT=5001 npm run voice` 并相应调整 `PIPER_URL`。

Piper 引擎使用 GPL-3.0 许可证。Huayan 模型卡将训练数据的许可标为 Unknown。模型下载在本机完成。[Piper 项目](https://github.com/OHF-Voice/piper1-gpl) · [HTTP 接口](https://github.com/OHF-Voice/piper1-gpl/blob/v1.4.2/docs/API_HTTP.md) · [Huayan 模型卡](https://huggingface.co/rhasspy/piper-voices/blob/main/zh/zh_CN/huayan/medium/MODEL_CARD)

## 服务端配置

配置优先级从高到低为 `.env.local`、进程环境变量、`.env`。修改配置后重启服务。浏览器通过同源 `/api` 调用服务端。凭据仅由 Node 读取，本地 `.env*` 和 `.voice/` 已加入 Git 忽略规则，仓库提供可复制的 `.env.example`。

| 变量 | 用途 |
| --- | --- |
| `OPENAI_BASE_URL` | OpenAI 兼容服务的 API 根地址 |
| `OPENAI_API_KEY` | 服务端发送的 Bearer 凭据 |
| `OPENAI_MODEL` | 服务商提供的模型 ID，必填 |
| `OPENAI_EXTRA_HEADERS` | 可选，自定义网关请求头，使用字符串键值对组成的 JSON 对象 |
| `OPENAI_SYSTEM_PROMPT` | 可选，自定义角色的系统提示 |
| `OPENAI_TIMEOUT_MS` | 模型请求超时，默认 60000 毫秒 |
| `TTS_PROVIDER` | 语音服务，默认 `edge`，也可设置为 `piper` |
| `PIPER_URL` | 服务端访问的 Piper HTTP 地址。音素对齐默认使用 `http://127.0.0.1:5000` |
| `PORT` | 构建预览和生产服务端口，默认 4173 |

## 构建与验证

```sh
npm run build
npm start
```

打开 [http://127.0.0.1:4173](http://127.0.0.1:4173)。生产服务、`npm run preview` 和开发服务器都提供以下接口。

| 接口 | 输入与输出 |
| --- | --- |
| `GET /api/health` | 返回模型名、凭据是否已配置以及所选语音引擎 |
| `POST /api/chat` | 接收 `{ "messages": [{ "role": "user", "content": "你好" }] }`，默认返回 `{ "content": "…" }`。加入 `"stream": true` 后返回 `text/event-stream`，每个事件为 `{ "delta": "…" }`，结束事件为 `{ "done": true }`，错误事件带有 `error` 字段。 |
| `POST /api/tts` | 接收 `{ "text": "你好，我是 Luma。" }`，返回 `audio/mpeg` 或 `audio/wav`。请求加入 `"preciseFace": true` 且有口型信息时返回 JSON。Edge 返回 Base64 MP3 `mp3` 和 `words`，每个词包含起止秒数 `start`、`end` 以及由拼音推算的 `[音素, 时长权重]` 序列 `phones`。Piper 返回 Base64 WAV `wav` 和 `[结束秒数, 音素, 可选的爆破音释放秒数]` 序列 `phonemes`。 |
