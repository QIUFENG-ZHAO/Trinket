# LibTV 视频下载（Edge）

此版本只处理 `www.liblib.tv` 的公开作品。LibTV 播放器会请求 HLS 播放列表和 `.ts` 分片；扩展从当前页面的资源记录定位播放列表，读取页面提供的画质，交给本地 FFmpeg 合成为带声音的 MP4。不会绕过登录、会员权限或 DRM。

## 准备

1. 准备 [FFmpeg](https://ffmpeg.org/download.html)：把 `ffmpeg.exe` 和 `ffprobe.exe` 放在本目录的 `native_host/ffmpeg/bin/`，或将它们所在目录加入 PATH。Windows 可从 [Gyan 的构建页面](https://www.gyan.dev/ffmpeg/builds/)获取便携版；请核对该页面当前提供的校验值和许可证。仓库不包含 FFmpeg。
2. 在 Edge 打开 `edge://extensions`，开启“开发人员模式”，选择“加载解压缩的扩展”，选中 `edge_media_downloader` 文件夹。
3. 在扩展卡片复制扩展 ID，在本目录的 PowerShell 7 中运行：

```powershell
pwsh -File .\native_host\install.ps1 -ExtensionId <扩展ID>
```

安装脚本用 Windows 自带的 .NET Framework 编译器构建本地程序，并在当前用户的 Edge Native Messaging 注册表位置登记，无需管理员权限。编译或注册失败时脚本会报错并停止。扩展 ID 变化后需重跑脚本。
Edge 会直接从所选文件夹加载扩展，本地程序的注册路径也指向该文件夹；安装后请保留此目录。若移动目录，需在 Edge 中重新加载扩展并重跑安装脚本。

## 下载

打开 LibTV 作品页，播放几秒钟，再点击扩展图标。列表中“视频 1”通常是正在播放的作品；从页面实际提供的画质中选择并点击“下载 MP4”。保持扩展弹窗打开，完成后文件保存在用户的 `Downloads` 文件夹。若出现多个候选视频，请核对列表中的资源地址，避免选择到页面自动预载的推荐作品。

## 范围和限制

- 支持页面资源记录中可见的 LibTV HLS 播放列表和 `.ts` 分片；若资源记录已被浏览器清理，刷新作品页并播放数秒后重试。
- 下载后会用 `ffprobe` 检查音轨。若源流没有音轨，扩展会报错并保留文件供检查；无法凭空生成声音。
- 页面签名、CDN 限制或站点结构变化可能导致下载失败；失败原因会显示在扩展弹窗中。
- 扩展只在点击时读取当前 LibTV 页面资源，且只向 `libtv-res.liblib.art` 请求播放列表，不上传浏览数据。

