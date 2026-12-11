# Luma Studio · 数字人对话

在首页选择 Luma 或鲸鱼娘，输入文字后，角色会结合本轮对话的上下文，用中文回答并朗读回复。文字通过 SSE 逐步显示，自动朗读在首句或较早的自然停顿处开始合成语音，同时预取下一段。React 负责对话界面，Three.js 绘制可拖动旋转的卡通角色。待机、思考和播放语音各有动作，嘴型随播放状态变化。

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

访问首页默认进入 Luma 的对话，`/?character=whale` 可直接进入鲸鱼娘的 3D 对话。[Luma](http://127.0.0.1:5173/) · [鲸鱼娘](http://127.0.0.1:5173/?character=whale)

输入文字后按 Enter 发送，Shift + Enter 换行。取消回复会同时停止生成和本轮的自动朗读，已收到的文字留在界面上，可点击「重试」。页面向模型服务发送当前角色最近 12 轮已完成问答和本次提问。刷新页面会清空会话。

## DSH 桌宠

从首页的「DSH 桌宠」可以打开独立宠物页。蓝色大肥鱼有 115 段原版动作，可分类点播、点按回应、拖动、入睡和叫醒。页面按需读取项目自带的素材。点击标题旁的「和鲸鱼娘对话」会在当前标签页进入她的 3D 对话。[打开桌宠](http://127.0.0.1:5173/dsh-pet/)

动画取自 PC2005-cloud 的 dsh-pet `403ace1`。原型「溟月」由上善无形创作，女仆鲸鱼娘由 ZipZipPipe 设计。项目将动画转码为含透明度遮罩的 MP4，并从中提取预览图。对话页的鲸鱼娘 3D 造型参照该设计与动画改编。形象与衍生素材按 CC BY-NC-SA 4.0 署名、非商业使用并以相同方式共享。[上游仓库与授权说明](https://github.com/PC2005-cloud/dsh-pet/tree/403ace1c6c0ccede536a9212ac925288940c5839#许可) · [原型作者](https://space.bilibili.com/4456176) · [形象设计](https://space.bilibili.com/4168597) · [形象许可](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans)

需要重新导入时，准备 FFmpeg（含 libvpx 和 libx264）、Python 3 和 Pillow，在本项目运行 `python3 scripts/import-dsh-pet.py /path/to/dsh-pet`，参数指向上述版本的上游仓库根目录。

## 角色互动

鲸鱼娘的全身模型由 `src/avatar/whale-girl.js` 用 Three.js 组装，头颈、手臂、长发和鲸尾分别运动。拖动视窗可以绕看一整圈，按 Home 回到初始视角。

在 3D 角色下方的「互动动作」中可以让 Luma 和鲸鱼娘挥手打招呼、点头、摇头、举手欢呼或眨眼。点击同一动作会重新播放，点击其他动作会立即切换。发消息说「你好，Luma！」「鲸鱼娘，请摇摇头。」或「请点点头」也会触发对应动作，并照常获得对话回复。启用系统的「减少动态效果」后，角色会短暂展示动作的代表姿势。

每个动作在 `src/avatar/actions.js` 中定义按钮名称、图标、触发短语、时长（秒）和 `pose(progress)`。`progress` 从 0 递增到 1，函数返回该动作需要控制的关节角度（弧度）、手型、眨眼量或身体位移。手臂关节接受单个 Z 轴角度或 `{ x, y, z }` 局部角度，例如 `WristRight.y` 控制转腕。`openPalmLeft` 和 `openPalmRight` 分别控制画面左、右两侧的手型，0 为放松，1 为完全张开。向 `avatarActions` 添加定义后，按钮和聊天触发词都会自动接入。

## 口型同步

点击角色旁的「口型试听」可在面部近景播放项目自带的样音。

- 鲸鱼娘使用晓伊的「你好呀，我是鲸鱼娘。陪我看看海里的泡泡吧！」，随音频播放进度和内置的词时间驱动口型，无需在线合成。
- Luma 使用 Piper 华妍的「爸爸买葡萄。妈妈泡茶。」。Luma 根据音频播放进度驱动闭唇、圆唇、嘴角拉伸和下颌等 9 个形变，发音时点由 Piper 合成模型估计。

在线合成的晓伊和云夏语音使用同段音频的词时间和普通话读音推算口型，并根据实际发声位置校正停顿。取得词时间时，语音面板会显示「词级对齐」。

在 `.env.local` 设置 `TTS_PROVIDER=piper` 和 `PIPER_URL=http://127.0.0.1:5000`，并重启网页服务。然后在单独终端运行以下命令，Luma 的对话和「试听声音」会自动使用音素同步。首次启动会在 `.voice/venv` 安装 `onnx`。正在同步时，语音面板会显示「音素同步」。

```sh
npm run voice -- --aligned
```

服务默认监听 `127.0.0.1:5000`。使用其他端口时，在 `.env.local` 更新 `PIPER_URL` 并重启网页服务。只有音频可用时，页面根据响度驱动嘴部张合并显示「节奏同步」。系统启用「减少动态效果」时，面部在朗读期间保持静止。

## 中文语音

Node 服务端通过 Edge TTS 在线合成中文 MP3，使用项目自带的 Node 依赖即可。Edge 语音合成无需另配 API Key。打开「自动朗读回复」会逐段播放，关闭后仍可点击回复下方的「朗读」。点击角色旁的「试听声音」可以单独听到自我介绍。

- 鲸鱼娘的自动朗读、手动朗读和「试听声音」固定使用 `zh-CN-XiaoyiNeural` 晓伊女声。晓伊合成失败时，页面会显示提示，文字回复仍可阅读，稍后点击「朗读」即可再次请求晓伊。
- Luma 默认使用 `zh-CN-YunxiaNeural` 云夏男声。服务端语音暂时不可用时，Luma 会尝试浏览器或操作系统提供的中文语音，可用声线随设备而异。

浏览器限制自动播放时可以点击「朗读」。Edge TTS 使用在线朗读接口，适合本地开发和演示。需要稳定的商用 SLA 时，请替换为官方语音服务。

### 为 Luma 切换到 Piper

Piper 在本机 CPU 上合成中文 WAV。首次使用需要 Bash、curl、Python（本机已验证 3.11）以及可访问 PyPI 和 Hugging Face 的网络。在一个单独的终端运行以下命令，使用期间保持运行。

```sh
npm run voice
```

脚本创建 `.voice/venv`，安装 `piper-tts[http]` 1.4.2，下载并缓存中文声线 `zh_CN-huayan-medium`（模型约 63 MB）。在 `.env.local` 设置 `TTS_PROVIDER=piper` 和 `PIPER_URL=http://127.0.0.1:5000`，然后重启网页服务。如 5000 端口已被占用，可用 `PIPER_PORT=5001 npm run voice` 并相应调整 `PIPER_URL`。

Piper 引擎使用 GPL-3.0 许可证。Huayan 模型卡将训练数据的许可标为 Unknown。模型下载在本机完成。[Piper 项目](https://github.com/OHF-Voice/piper1-gpl) · [HTTP 接口](https://github.com/OHF-Voice/piper1-gpl/blob/v1.4.2/docs/API_HTTP.md) · [Huayan 模型卡](https://huggingface.co/rhasspy/piper-voices/blob/main/zh/zh_CN/huayan/medium/MODEL_CARD)

## 服务端配置

配置优先级从高到低为 `.env.local`、进程环境变量、`.env`。修改配置后重启服务。浏览器通过同源 `/api` 调用服务端。凭据仅由 Node 读取，本地 `.env*` 和 `.voice/` 已加入 Git 忽略规则，仓库提供可复制的 `.env.example`。

| 变量 | 用途 |
| --- | --- |
| `OPENAI_BASE_URL` | OpenAI 兼容服务的 API 根地址 |
| `OPENAI_API_KEY` | 服务端发送的 Bearer 凭据 |
| `OPENAI_MODEL` | 服务商提供的模型 ID，必填 |
| `OPENAI_EXTRA_HEADERS` | 可选，自定义网关请求头，使用字符串键值对组成的 JSON 对象 |
| `OPENAI_SYSTEM_PROMPT` | 可选，自定义 Luma 的系统提示。鲸鱼娘使用内置的海洋女仆角色设定 |
| `OPENAI_TIMEOUT_MS` | 模型请求超时，默认 60000 毫秒 |
| `TTS_PROVIDER` | Luma 的语音服务，默认 `edge`，也可设置为 `piper`。鲸鱼娘始终使用 Edge TTS 晓伊 |
| `PIPER_URL` | 服务端访问的 Piper HTTP 地址。音素对齐默认使用 `http://127.0.0.1:5000` |
| `PORT` | 构建预览和生产服务端口，默认 4173 |

## 构建与验证

```sh
npm run build
npm start
```

构建后的服务默认监听 `127.0.0.1:4173`。[打开对话](http://127.0.0.1:4173)

生产服务、`npm run preview` 和开发服务器都提供以下接口。两个 POST 接口的 JSON 请求体均接受可选的 `characterId`，支持 `"whale"`（鲸鱼娘）和 `"luma"`（Luma，默认）。其他值返回 HTTP 400。

| 接口 | 输入与输出 |
| --- | --- |
| `GET /api/health` | 返回模型名、凭据是否已配置以及 Luma 当前配置的语音引擎 `tts` |
| `POST /api/chat` | 例如 `{ "characterId": "whale", "messages": [{ "role": "user", "content": "你好" }] }`，服务端以鲸鱼娘的设定请求模型，默认返回 `{ "content": "…" }`。加入 `"stream": true` 后返回 `text/event-stream`，每个事件为 `{ "delta": "…" }`，结束事件为 `{ "done": true }`，错误事件带有 `error` 字段。 |
| `POST /api/tts` | 例如 `{ "characterId": "whale", "text": "你好，我是鲸鱼娘。" }`，返回晓伊的 `audio/mpeg`。Luma 使用 Piper 时返回 `audio/wav`。请求加入 `"preciseFace": true` 且有口型信息时返回 JSON。Edge 返回 Base64 MP3 `mp3` 和 `words`，每个词包含起止秒数 `start`、`end` 以及由拼音推算的 `[音素, 时长权重]` 序列 `phones`。Piper 返回 Base64 WAV `wav` 和 `[结束秒数, 音素, 可选的爆破音释放秒数]` 序列 `phonemes`。 |
